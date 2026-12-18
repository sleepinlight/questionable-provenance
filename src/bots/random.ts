// The random bot and the fuzz (SPEC.md section 10): random legal play with
// every invariant in invariants.ts checked after every step.

import { DIRS, add, check, decodeReplay, encodeReplay, inBounds, legalActions, newState, passable, same, step, walk } from '../sim/index.ts';
import type { Action, Dir, Museum, Point, State, ThiefKind } from '../sim/index.ts';
import { checkOffered, checkStep, stateHash, type Violation } from './invariants.ts';
import { replayState } from './replay.ts';

/** A seeded generator for the bots (mulberry32), so bots never use Math.random. */
export function makeRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Drags the core does not offer yet: muscle.ts's drag.options returns [], so
 * legalActions() never lists one. The bot builds every drag path up to two
 * steps and keeps those check() accepts, so the fuzz still covers dragging.
 */
function dragCandidates(state: State): Action[] {
  const out: Action[] = [];
  for (const thief of state.crew) {
    for (const g of state.guards) {
      if (!g.subdued) continue;
      for (const a of DIRS) {
        for (const path of [[a], ...DIRS.map((b) => [a, b])] as Dir[][]) {
          const action: Action = { kind: 'drag', thief: thief.kind, at: { ...g.pos }, path };
          if (check(state, action) === null) out.push(action);
        }
      }
    }
  }
  return out;
}

/** Every action the random bot may pick: legalActions() plus the drags it misses. */
export function randomCandidates(state: State): Action[] {
  const legal = legalActions(state);
  const have = new Set(legal.map((a) => JSON.stringify(a)));
  return [...legal, ...dragCandidates(state).filter((a) => !have.has(JSON.stringify(a)))];
}

/** Chance the random bot ends the turn, and chance it knocks, while it has other actions. */
const END_CHANCE = 0.15;
const KNOCK_CHANCE = 0.05;
/** Chance a random move is the one ending nearest the target, or the van once the target is held. */
const DRIFT_CHANCE = 0.5;

/** Walking distance from every tile to the nearest goal, treating locked doors as open. */
function distances(state: State, goals: Point[]): Map<string, number> {
  const dist = new Map(goals.map((g) => [`${g.x},${g.y}`, 0]));
  const mover = { type: 'thief', kind: state.crew[0]!.kind } as const;
  let frontier = goals;
  for (let d = 1; frontier.length > 0; d++) {
    const next: Point[] = [];
    for (const p of frontier) {
      for (const dir of DIRS) {
        const q = add(p, dir);
        const k = `${q.x},${q.y}`;
        if (dist.has(k) || !inBounds(state.map, q)) continue;
        const lockedDoor = state.fixtures.some((f) => f.kind === 'door' && same(f.pos, q));
        if (!lockedDoor && !passable(state, q, mover)) continue;
        dist.set(k, d);
        next.push(q);
      }
    }
    frontier = next;
  }
  return dist;
}

/**
 * Pick a random action. Uniform picking spends most turns knocking and ending
 * by the van and never reaches the target, so the bot ends the turn or knocks
 * only now and then, picks an action kind before an action (so take, crack
 * and subdue come up as often as moves), and half its moves drift toward the
 * target, then back to the van.
 */
export function pickRandom(state: State, options: Action[], random: () => number): Action {
  const others = options.filter((a) => a.kind !== 'end');
  if (others.length === 0 || random() < END_CHANCE) return { kind: 'end' };
  const knocks = others.filter((a) => a.kind === 'knock');
  const rest = others.filter((a) => a.kind !== 'knock');
  if (rest.length === 0 || random() < KNOCK_CHANCE) return knocks[Math.floor(random() * knocks.length)] ?? { kind: 'end' };
  const kinds = [...new Set(rest.map((a) => a.kind))];
  const kind = kinds[Math.floor(random() * kinds.length)];
  const ofKind = rest.filter((a) => a.kind === kind);
  if (kind === 'move' && random() < DRIFT_CHANCE) {
    const goals = state.target.at
      ? [state.target.at]
      : state.map.terrain.flatMap((t, i) => (t === 'van' ? [{ x: i % state.map.width, y: Math.floor(i / state.map.width) }] : []));
    const dist = distances(state, goals);
    const d = (a: Action) => {
      const end = walk(state.crew.find((t) => t.kind === a.thief)!.pos, a.path ?? []).at(-1)!;
      return dist.get(`${end.x},${end.y}`) ?? Infinity;
    };
    return ofKind.reduce((best, a) => (d(a) < d(best) ? a : best));
  }
  return ofKind[Math.floor(random() * ofKind.length)]!;
}

export interface FuzzOptions {
  museum: Museum;
  /** Crews to rotate through, one per heist. */
  crews: ThiefKind[][];
  heists: number;
  /** Turn cap standing in for the night clock (issue #6). */
  maxTurns: number;
  /** First heist's seed; heist i uses seed + i. */
  seed?: number;
}

export interface FuzzFailure {
  heist: number;
  violations: Violation[];
  /** Replay up to and including the step that broke the rule. */
  replay: string;
}

export interface FuzzReport {
  heists: number;
  steps: number;
  outcomes: { won: number; lost: number; capped: number };
  /** How often each action kind was played. */
  actions: Record<string, number>;
  failures: FuzzFailure[];
  ms: number;
}

/** One random heist with every invariant checked after every step. */
export function fuzzHeist(museum: Museum, crew: ThiefKind[], seed: number, maxTurns: number) {
  const random = makeRandom(seed);
  const id = museum.map.id;
  let state = newState(museum, crew, id);
  const fullAP = state.crew[0]!.ap;
  const actions: Action[] = [];
  const replay = () => encodeReplay({ seed: id, crew, actions });
  while (state.status === 'playing' && state.turn <= maxTurns) {
    const action = pickRandom(state, randomCandidates(state), random);
    actions.push(action);
    const offered = checkOffered(state, action);
    if (offered.length > 0) return { state, actions, violations: offered, replay: replay() };
    const before = JSON.stringify(state);
    let result;
    try {
      result = step(state, action);
    } catch (e) {
      return { state, actions, violations: [{ rule: 'legal', detail: `step threw: ${(e as Error).message}` } as Violation], replay: replay() };
    }
    const violations = checkStep(state, before, action, result.state, result.events, fullAP);
    state = result.state;
    if (violations.length > 0) return { state, actions, violations, replay: replay() };
  }
  const violations: Violation[] = [];
  if (state.status === 'playing' && state.turn <= maxTurns) violations.push({ rule: 'ends', detail: 'stopped with no actions left' });
  if (state.status !== 'playing' && legalActions(state).length > 0) violations.push({ rule: 'outcome', detail: 'a finished heist still offers actions' });
  if (stateHash(replayState(museum, decodeReplay(replay()))) !== stateHash(state)) {
    violations.push({ rule: 'determinism', detail: 'replaying gave a different final state' });
  }
  return { state, actions, violations, replay: replay() };
}

export function fuzz(options: FuzzOptions): FuzzReport {
  const t0 = performance.now();
  const report: FuzzReport = { heists: 0, steps: 0, outcomes: { won: 0, lost: 0, capped: 0 }, actions: {}, failures: [], ms: 0 };
  for (let i = 0; i < options.heists; i++) {
    const crew = options.crews[i % options.crews.length]!;
    const r = fuzzHeist(options.museum, crew, (options.seed ?? 1) + i, options.maxTurns);
    report.heists += 1;
    report.steps += r.actions.length;
    for (const a of r.actions) report.actions[a.kind] = (report.actions[a.kind] ?? 0) + 1;
    if (r.state.status === 'playing') report.outcomes.capped += 1;
    else report.outcomes[r.state.status] += 1;
    if (r.violations.length > 0) report.failures.push({ heist: i, violations: r.violations, replay: r.replay });
  }
  report.ms = performance.now() - t0;
  return report;
}

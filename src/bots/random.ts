// The random bot and the fuzz (SPEC.md section 10): random legal play with
// every invariant in invariants.ts checked after every step. It also plays,
// now and then, the moves a player is offered on what the crew knows, so the
// fuzz reaches moves stopped by something unseen (#141).

import { DIRS, add, challengeFor, decodeReplay, encodeReplay, inBounds, legalActions, moveOptions, newState, nightClock, passable, policeCountdown, same, step, walk } from '../sim/index.ts';
import type { Action, Museum, Point, State, ThiefKind } from '../sim/index.ts';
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

/** Chance the random bot ends the turn, and chance it knocks, while it has other actions. */
const END_CHANCE = 0.15;
const KNOCK_CHANCE = 0.05;
/** Chance a random move is the one ending nearest the target, or the van once the target is held. */
const DRIFT_CHANCE = 0.5;
/** Chance a step plays a move the player is offered on what the crew knows but the full truth refuses, when there is one. */
const FOG_CHANCE = 0.3;

/** Moves the player is offered (moveOptions, on what the crew knows) that the full truth does not offer. */
function foggedMoves(state: State, legal: Action[]): Action[] {
  const have = new Set(legal.map((a) => JSON.stringify(a)));
  return state.crew
    .filter((t) => t.ap > 0)
    .flatMap((t) => moveOptions(state, t.kind).map((o): Action => ({ kind: 'move', thief: t.kind, path: o.path })))
    .filter((a) => !have.has(JSON.stringify(a)));
}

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
  // In the getaway (3.6) ending the turn is not offered: only the runs are.
  if (others.length === 0 || (others.length < options.length && random() < END_CHANCE)) return { kind: 'end' };
  const knocks = others.filter((a) => a.kind === 'knock');
  const rest = others.filter((a) => a.kind !== 'knock');
  if (rest.length === 0 || (knocks.length > 0 && random() < KNOCK_CHANCE)) return knocks[Math.floor(random() * knocks.length)] ?? { kind: 'end' };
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
  /** Turn cap. The night clock and police end every heist sooner; a cap past them catches a heist that does not end. */
  maxTurns: number;
  /** First heist's seed; heist i uses seed + i. */
  seed?: number;
  /** Play with the getaway chase on (3.6): in every heist, or in every other one so both police endings are fuzzed. Absent: off. */
  chase?: 'all' | 'half';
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
  /** Heists the police ended or, with the chase on, sent into the getaway. */
  police: number;
  /** Heists played with the chase on that reached the getaway, and how those ended. */
  getaways: { won: number; lost: number };
  /** How often each action kind was played. */
  actions: Record<string, number>;
  failures: FuzzFailure[];
  ms: number;
}

/** Chance the random bot fumbles an action's mini-game (3.11) at least once. */
const FUMBLE_CHANCE = 0.5;

/**
 * Random hands for a mini-game (3.11): half the time no fumble, otherwise
 * 1 to one past what the fixture forgives, so wired trips come up too.
 */
export function fumble(state: State, action: Action, random: () => number): Action {
  const c = challengeFor(state, action);
  if (!c || random() >= FUMBLE_CHANCE) return action;
  return { ...action, fumbles: 1 + Math.floor(random() * (c.forgiven + 1)) };
}

/** True until the heist is won or lost: playing, or in the getaway (3.6). */
const going = (state: State): boolean => state.status === 'playing' || state.status === 'getaway';

/** One random heist with every invariant checked after every step. chase turns the getaway chase on (3.6). */
export function fuzzHeist(museum: Museum, crew: ThiefKind[], seed: number, maxTurns: number, chase = false) {
  const random = makeRandom(seed);
  const id = museum.map.id;
  let state = newState(museum, crew, id, { chase });
  const fullAP = state.crew[0]!.ap;
  const actions: Action[] = [];
  const replay = () => encodeReplay({ seed: id, crew, chase, actions });
  while (going(state) && state.turn <= maxTurns) {
    const legal = legalActions(state);
    const fogged = state.status === 'playing' && random() < FOG_CHANCE ? foggedMoves(state, legal) : [];
    const action = fogged.length > 0 ? fogged[Math.floor(random() * fogged.length)]! : fumble(state, pickRandom(state, legal, random), random);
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
  if (going(state) && state.turn <= maxTurns) violations.push({ rule: 'ends', detail: `stopped ${state.status} with no actions left` });
  const limit = nightClock(museum.map) + policeCountdown(museum.map);
  if (going(state) && state.turn > limit) violations.push({ rule: 'ends', detail: `still ${state.status} on turn ${state.turn}, past the night clock and police (${limit})` });
  if (!going(state) && legalActions(state).length > 0) violations.push({ rule: 'outcome', detail: 'a finished heist still offers actions' });
  if (stateHash(replayState(museum, decodeReplay(replay()))) !== stateHash(state)) {
    violations.push({ rule: 'determinism', detail: 'replaying gave a different final state' });
  }
  return { state, actions, violations, replay: replay() };
}

export function fuzz(options: FuzzOptions): FuzzReport {
  const t0 = performance.now();
  const report: FuzzReport = { heists: 0, steps: 0, outcomes: { won: 0, lost: 0, capped: 0 }, police: 0, getaways: { won: 0, lost: 0 }, actions: {}, failures: [], ms: 0 };
  for (let i = 0; i < options.heists; i++) {
    const crew = options.crews[i % options.crews.length]!;
    const chase = options.chase === 'all' || (options.chase === 'half' && i % 2 === 1);
    const r = fuzzHeist(options.museum, crew, (options.seed ?? 1) + i, options.maxTurns, chase);
    report.heists += 1;
    report.steps += r.actions.length;
    for (const a of r.actions) report.actions[a.kind] = (report.actions[a.kind] ?? 0) + 1;
    if (r.state.alarm && r.state.alarm.police <= 0) report.police += 1;
    if (r.state.status === 'won' || r.state.status === 'lost') {
      report.outcomes[r.state.status] += 1;
      if (r.actions.some((a) => a.kind === 'run')) report.getaways[r.state.status] += 1;
    } else report.outcomes.capped += 1;
    if (r.violations.length > 0) report.failures.push({ heist: i, violations: r.violations, replay: r.replay });
  }
  report.ms = performance.now() - t0;
  return report;
}

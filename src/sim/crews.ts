// Which thieves a museum needs, worked out from the registry, so a thief added
// by a mechanic file counts here with no edit (Andy, #11: "The blueprint
// before the level should give indications to the user about which crew
// members will be most important for a heist. But if there's literally an
// unwinnable scenario, we should block that somehow").
//
// planAnswers: for each obstacle on the crew's floor plan, the thieves with a
// clean answer to it (SPEC.md section 5): their own quiet action that changes
// it and leaves no evidence, a fixture that stops others but lets them
// through, or a watcher that ignores them. Reads only what the crew knows (3.10).
//
// canWin: whether a crew can win at all, fallbacks included. It runs the real
// rules on the full truth with guards and night staff set aside: every guard
// has a fallback (a knock draws them off, section 5) and staff walk on (wait
// for them to pass). Ending the turn is one of the moves it tries, so
// fixtures on a cycle open in time; the night clock only
// raises the alarm. A crew fails only when no sequence of its actions opens a
// way to the target and back to the van.

import { add, DIRS, manhattan } from './grid.ts';
import { crewSize, newState, type Museum } from './museum.ts';
import { allActions, allMechanics, allThieves, fixtureDef, type Mover } from './registry.ts';
import { check, step } from './step.ts';
import { AP_PER_TURN, CAN_WIN_SEARCH_LIMIT } from './tuning.ts';
import type { Fixture, Point, State, ThiefKind } from './types.ts';
import { allWatches, evidenceAt, inBounds, inVan, passable, tileIndex } from './world.ts';

/** One obstacle on the plan and the thieves with a clean answer to it. */
export interface PlanAnswer {
  /** The fixture's id, or null for the target itself (heavy loot, 3.8). */
  fixture: string | null;
  at: Point;
  /** Each thief with a clean answer and what it is, such as "Pick lock". */
  answers: { thief: ThiefKind; label: string }[];
}

/** Clean answers to the obstacles the crew knows about at this state, in fixture order. Obstacles nobody answers cleanly are left out. */
export function planAnswers(state: State): PlanAnswer[] {
  const known = new Set(state.known);
  // Only what is on the plan: guards and staff are never on it (3.10), fixtures left off it stay unknown.
  const plan: State = { ...state, guards: [], npcs: [], fixtures: state.fixtures.filter((f) => known.has(f.id)) };
  const worked = cleanWorks(plan);
  const out: PlanAnswer[] = [];
  for (const f of plan.fixtures) {
    if (fixtureDef(f.kind).terrain) continue;
    const answers = allThieves().flatMap((t) => {
      const passive = passiveAnswer(plan, f, t.kind);
      if (passive) return [{ thief: t.kind, label: passive }];
      // Prefer working the fixture from on or next to it, then from anywhere else, such as a terminal.
      const ways = worked.filter((w) => w.fixture === f.id && w.thief === t.kind);
      const way = ways.find((w) => manhattan(w.from, f.pos) <= 1) ?? ways[0];
      return way ? [{ thief: t.kind, label: way.label }] : [];
    });
    if (answers.length) out.push({ fixture: f.id, at: { ...f.pos }, answers });
  }
  if (state.map.target.weight === 'heavy') {
    const answers = allThieves()
      .filter((t) => t.heavy === 'full')
      .map((t) => ({ thief: t.kind, label: 'Carries it at full speed' }));
    if (answers.length) out.push({ fixture: null, at: { ...state.map.targetAt }, answers });
  }
  return out;
}

/** This thief's clean answer to fixture f that needs no action, as a label, or null. */
function passiveAnswer(plan: State, f: Fixture, kind: ThiefKind): string | null {
  const me: Mover = { type: 'thief', kind };
  // A fixture that stops some thieves but lets this one through.
  const blocks = fixtureDef(f.kind).blocksMove;
  if (blocks && !blocks(plan, f, me) && allThieves().some((t) => blocks(plan, f, { type: 'thief', kind: t.kind }))) return 'Gets past';
  // A watcher that ignores this thief, as cameras ignore a disguised Grifter.
  const alone: State = { ...plan, crew: [{ kind, pos: { ...f.pos }, ap: AP_PER_TURN }] };
  if (allWatches(alone).some((w) => w.by === f.id) && allMechanics().some((m) => m.concealed?.(alone, alone.crew[0]!, f.id))) return 'Unseen';
  return null;
}

/** A fixture a thief changes with their own quiet action that leaves no evidence, and where they stand to do it. */
export interface CleanWork {
  fixture: string;
  thief: ThiefKind;
  /** The action's label, such as "Pick lock". */
  label: string;
  from: Point;
}

/**
 * Every fixture each thief changes with their own quiet action that leaves no
 * evidence (section 5's clean answers), standing on or next to any fixture
 * in this state: the lock they pick, or the camera wired to the terminal
 * they sit at. Guards and staff play no part. In probe order.
 */
export function cleanWorks(plan: State): CleanWork[] {
  const out: CleanWork[] = [];
  const tiles = new Map<number, Point>();
  for (const f of plan.fixtures) {
    if (fixtureDef(f.kind).terrain) continue;
    for (const p of [f.pos, ...DIRS.map((d) => add(f.pos, d))]) if (inBounds(plan.map, p)) tiles.set(tileIndex(plan.map, p), p);
  }
  const before = new Map(plan.fixtures.map((f) => [f.id, JSON.stringify(f)]));
  for (const t of allThieves()) {
    const me: Mover = { type: 'thief', kind: t.kind };
    const own = allActions().filter((a) => a.thieves?.includes(t.kind) && a.noise === undefined);
    for (const p of tiles.values()) {
      if (!passable(plan, p, me)) continue;
      const probe: State = { ...plan, crew: [{ kind: t.kind, pos: { ...p }, ap: AP_PER_TURN }] };
      const evidence = evidenceAt(probe).length;
      for (const def of own) {
        for (const action of def.options(probe, probe.crew[0]!)) {
          if (action.path || check(probe, action) !== null) continue;
          const next = step(probe, action).state;
          if (evidenceAt(next).length > evidence) continue;
          for (const f of next.fixtures) {
            if (JSON.stringify(f) !== before.get(f.id)) out.push({ fixture: f.id, thief: t.kind, label: def.label, from: { ...p } });
          }
        }
      }
    }
  }
  return out;
}

/**
 * True if this crew can win this museum at all, by any route and with
 * fallbacks (section 5), from the full truth. See the top of this file.
 */
export function canWin(museum: Museum, crew: readonly ThiefKind[]): boolean {
  const start: State = { ...newState(museum, crew, museum.map.id), guards: [], npcs: [] };
  // Where a thief must stand to act on something: on or next to a fixture or the target.
  const spots = new Set<number>();
  for (const p of [museum.targetAt, ...museum.fixtures.map((f) => f.pos)]) {
    for (const q of [p, ...DIRS.map((d) => add(p, d))]) if (inBounds(museum.map, q)) spots.add(tileIndex(museum.map, q));
  }
  const queue: State[] = [start];
  const seen = new Set([key(start)]);
  while (queue.length > 0) {
    if (seen.size > CAN_WIN_SEARCH_LIMIT) return true;
    const s = queue.shift()!;
    const reach = new Map(s.crew.map((t) => [t.kind, reachable(s, t.kind)]));
    const holder = s.target.holder;
    if (holder && [...reach.get(holder)!].some((i) => inVan(s, pointOf(s, i)))) return true;
    // Time passing is a move too: a fixture on a cycle opens later (time the cycle, section 5).
    const ended = step(s, { kind: 'end' }).state;
    if (ended.status === 'playing' && !seen.has(key(ended))) {
      seen.add(key(ended));
      queue.push(ended);
    }
    // The same action from another tile in the same area does the same thing, so each is tried once.
    const tried = new Set<string>();
    for (const t of s.crew) {
      for (const i of reach.get(t.kind)!) {
        if (!spots.has(i) && !(holder && nextToOther(s, reach, t.kind, i))) continue;
        const probe = placed(s, reach, t.kind, i);
        const me = probe.crew.find((c) => c.kind === t.kind)!;
        for (const def of allActions()) {
          if (def.thieves && !def.thieves.includes(t.kind)) continue;
          for (const action of def.options(probe, me)) {
            // Walking is covered by reachable(); a path action here would only repeat it.
            if (action.path) continue;
            const id = JSON.stringify(action);
            if (tried.has(id) || check(probe, action) !== null) continue;
            tried.add(id);
            const next = step(probe, action).state;
            if (next.status === 'won') return true;
            if (next.status !== 'playing') continue;
            const k = key(next);
            if (seen.has(k)) continue;
            seen.add(k);
            queue.push(next);
          }
        }
      }
    }
  }
  return false;
}

/** Every crew of the museum's crew size, from the registered thieves, that can win it (canWin). */
export function winningCrews(museum: Museum): ThiefKind[][] {
  return crews(museum).filter((crew) => canWin(museum, crew));
}

/** How many crews of the museum's crew size the registered thieves make: every crew there is to pick. */
export function crewCount(museum: Museum): number {
  return crews(museum).length;
}

/** What the crew screens tell the player about one crew on one museum. */
export interface CrewReport {
  /** Whether this crew can win the museum at all (canWin). */
  canWin: boolean;
  /** When it cannot: the winning crew that keeps the most of its thieves, or null if no crew wins. */
  suggestion: ThiefKind[] | null;
  /** How many other crews can win it. */
  others: number;
  /** How many crews there are to pick. */
  crews: number;
}

/** A crew as a set: the same thieves in any seating give the same key, such as "forger+muscle+safecracker". Saved best scores are keyed by it. */
export const crewKey = (crew: readonly ThiefKind[]): string => [...crew].sort().join('+');

// Winning crews per museum object, so a player trying crew after crew on one
// museum pays for the search once. Keyed by object, not id: test museums share ids.
// Relies on a museum never changing after it is parsed.
const winnersOf = new WeakMap<Museum, ThiefKind[][]>();

/** The player's question about a full crew: can it win here, and if not, which crew to try instead. */
export function crewReport(museum: Museum, crew: readonly ThiefKind[]): CrewReport {
  let winners = winnersOf.get(museum);
  if (!winners) winnersOf.set(museum, (winners = winningCrews(museum)));
  const mine = (c: readonly ThiefKind[]) => crewKey(c) === crewKey(crew);
  const won = winners.some(mine);
  const kept = (c: ThiefKind[]) => c.filter((k) => crew.includes(k)).length;
  return {
    canWin: won,
    suggestion: won ? null : ([...winners].sort((a, b) => kept(b) - kept(a))[0] ?? null),
    others: winners.filter((c) => !mine(c)).length,
    crews: crewCount(museum),
  };
}

function crews(museum: Museum): ThiefKind[][] {
  return crewsOf(allThieves().map((t) => t.kind), crewSize(museum));
}

function crewsOf(kinds: readonly ThiefKind[], size: number): ThiefKind[][] {
  if (size === 0) return [[]];
  return kinds.flatMap((k, i) => crewsOf(kinds.slice(i + 1), size - 1).map((rest) => [k, ...rest]));
}

/** Tile indices this thief can walk to from where it stands, by terrain and fixtures. */
function reachable(state: State, kind: ThiefKind): Set<number> {
  const me: Mover = { type: 'thief', kind };
  const from = state.crew.find((t) => t.kind === kind)!.pos;
  const out = new Set([tileIndex(state.map, from)]);
  const frontier: Point[] = [from];
  while (frontier.length > 0) {
    const p = frontier.pop()!;
    for (const d of DIRS) {
      const q = add(p, d);
      const i = tileIndex(state.map, q);
      if (!inBounds(state.map, q) || out.has(i) || !passable(state, q, me)) continue;
      out.add(i);
      frontier.push(q);
    }
  }
  return out;
}

const pointOf = (state: State, i: number): Point => ({ x: i % state.map.width, y: Math.floor(i / state.map.width) });

/** True if another thief can stand next to tile i, so the two can hand the target over. */
function nextToOther(state: State, reach: Map<ThiefKind, Set<number>>, kind: ThiefKind, i: number): boolean {
  const p = pointOf(state, i);
  return state.crew.some((o) => o.kind !== kind && DIRS.some((d) => reach.get(o.kind)!.has(tileIndex(state.map, add(p, d)))));
}

/** The state with this thief at tile i and everyone at full AP; each other thief stands next to it if they can get there, so actions between thieves are tried. */
function placed(state: State, reach: Map<ThiefKind, Set<number>>, kind: ThiefKind, i: number): State {
  const p = pointOf(state, i);
  const taken = new Set([i]);
  const crew = state.crew.map((t) => {
    if (t.kind === kind) return { ...t, pos: p, ap: AP_PER_TURN };
    const near = DIRS.map((d) => add(p, d)).find((q) => {
      const j = tileIndex(state.map, q);
      return reach.get(t.kind)!.has(j) && (!taken.has(j) || inVan(state, q));
    });
    const pos = near ?? t.pos;
    taken.add(tileIndex(state.map, pos));
    return { ...t, pos: { ...pos }, ap: AP_PER_TURN };
  });
  return { ...state, crew };
}

/** What tells two search states apart: fixtures, the target, and which area each thief can walk in. */
function key(state: State): string {
  const areas = state.crew.map((t) => `${t.kind}:${Math.min(...reachable(state, t.kind))}`);
  return JSON.stringify([state.fixtures, state.target, areas]);
}

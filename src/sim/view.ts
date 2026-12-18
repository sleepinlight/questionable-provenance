// The player's view of a state (SPEC.md 3.10). Every renderer, preview and
// interface reads this instead of the full state: rooms the crew has seen
// into, fixtures on the plan or seen, guards and night staff only while a thief can see them,
// a marker where each guard was last seen, and footstep ripples.

import { crewSees, eyes, guardInView } from './sight.ts';
import { forecast } from './step.ts';
import type { Alarm, Dir, Fixture, Guard, MuseumMap, NpcKind, Point, State, Thief, ThiefKind } from './types.ts';
import { fixtureDef } from './registry.ts';
import { allWatches, evidenceAt, sightMap, tileIndex } from './world.ts';

/** A guard as the crew sees it: where it is and what it does, never its route. */
export type GuardSighting = Pick<Guard, 'id' | 'pos' | 'facing' | 'mode' | 'investigate' | 'subdued' | 'doubted'>;

/** Night staff as the crew sees them: who, where and which way they face. */
export interface NpcSighting {
  id: string;
  kind: NpcKind;
  pos: Point;
  facing: Dir;
}

/** A tile that only cover hides from a guard or camera the crew can see (3.3), and why, for marks and margin notes. */
export interface CoveredTile {
  at: Point;
  /** The watcher it is hidden from. */
  by: string;
  /** Id of the fixture giving cover. */
  fixture: string;
  note: string;
}

export interface PlayerView {
  map: MuseumMap;
  turn: number;
  status: State['status'];
  crew: Thief[];
  /** Where the target lies, or who holds it. */
  target: { at: Point | null; holder: ThiefKind | null };
  /** Fixtures the crew knows about: on the plan or seen. */
  fixtures: Fixture[];
  /** Ids of rooms a thief has seen into. Unsurveyed rooms are only drawn on the sheet. */
  surveyed: number[];
  /** Guards the crew can see now, up or subdued. investigate is where one is heading off its route. */
  guards: GuardSighting[];
  /** Night staff the crew can see now, shown like guards (3.10) and never with their route. */
  npcs: NpcSighting[];
  /** Where guards that left sight were last seen. */
  lastSeen: { guard: string; pos: Point }[];
  /** Footstep ripples from guards the crew heard but cannot see. */
  footsteps: Point[];
  /** Tiles watched now by guards and cameras the crew can see. */
  watched: Point[];
  /** Tiles hidden by cover from those watchers and watched by none of them. */
  covered: CoveredTile[];
  /** Turns left on the night clock (3.2). */
  clock: number;
  /** Null until the alarm starts; then the police countdown (3.6). */
  alarm: Alarm | null;
  /** Thieves arrested, off the board. */
  arrested: ThiefKind[];
  /** Evidence the crew can see (3.5): tiles a guard or camera must not see. */
  evidence: Point[];
}

/**
 * The state as the crew knows it (3.10): only the guards and night staff a
 * thief can see now, and only fixtures on the plan or seen. Thieves, terrain
 * and the target are always known. playerView is built from it, and the move
 * rule judges a player's move on it, so both agree on what the crew knows.
 */
export function knownState(state: State, grid = sightMap(state), from = eyes(state)): State {
  const known = new Set(state.known);
  return {
    ...state,
    guards: state.guards.filter((g) => guardInView(state, grid, g, from)),
    npcs: state.npcs.filter((n) => guardInView(state, grid, n, from)),
    fixtures: state.fixtures.filter((f) => known.has(f.id)),
  };
}

export function playerView(state: State): PlayerView {
  const grid = sightMap(state);
  const from = eyes(state);
  const seen = knownState(state, grid, from);
  const guards = seen.guards
    .map(({ id, pos, facing, mode, investigate, subdued, doubted }) => ({
      id,
      pos: { ...pos },
      facing,
      mode,
      investigate: investigate && { ...investigate },
      subdued,
      doubted,
    }));
  const shown = new Set(guards.map((g) => g.id));
  return {
    map: state.map,
    turn: state.turn,
    status: state.status,
    crew: structuredClone(state.crew),
    target: structuredClone(state.target),
    fixtures: structuredClone(seen.fixtures),
    surveyed: [...state.surveyed],
    guards,
    npcs: seen.npcs.map(({ id, kind, pos, facing }) => ({ id, kind, pos: { ...pos }, facing })),
    lastSeen: state.lastSeen.filter((l) => !shown.has(l.guard)).map((l) => ({ guard: l.guard, pos: { ...l.pos } })),
    footsteps: state.footsteps.map((p) => ({ ...p })),
    watched: visibleWatched(state),
    covered: visibleCovered(state),
    clock: state.clock,
    alarm: state.alarm && { ...state.alarm },
    arrested: [...state.arrested],
    evidence: evidenceAt(state).filter((p) => from.some((e) => crewSees(state, grid, e, p))),
  };
}

/** Ids of the guards and cameras the crew can see now: guards in view, and watchers that are known fixtures. */
export function visibleWatchers(state: State): Set<string> {
  const grid = sightMap(state);
  const from = eyes(state);
  const out = new Set(state.known);
  for (const g of state.guards) if (!g.subdued && guardInView(state, grid, g, from)) out.add(g.id);
  return out;
}

/** PlayerView.watched without building the whole view, for move previews. */
export function visibleWatched(state: State): Point[] {
  const visible = visibleWatchers(state);
  return unique(state, allWatches(state).filter((w) => visible.has(w.by)).flatMap((w) => w.tiles));
}

/** PlayerView.covered: one entry per tile, only behind fixtures the crew knows of. */
function visibleCovered(state: State): CoveredTile[] {
  const visible = visibleWatchers(state);
  const known = new Set(state.known);
  const watches = allWatches(state).filter((w) => visible.has(w.by));
  const seen = new Set(watches.flatMap((w) => w.tiles.map((p) => tileIndex(state.map, p))));
  const out = new Map<number, CoveredTile>();
  for (const w of watches) {
    for (const c of w.covered ?? []) {
      const i = tileIndex(state.map, c.at);
      const f = state.fixtures.find((x) => x.id === c.fixture);
      if (seen.has(i) || out.has(i) || !f || !known.has(f.id)) continue;
      const note = fixtureDef(f.kind).coverNote?.(f) ?? 'hidden by cover';
      out.set(i, { at: { ...c.at }, by: w.by, fixture: f.id, note });
    }
  }
  return [...out.values()];
}

export interface NextTurn {
  /** Every tile watched at any point in the next security phase (the next-turn toggle, 3.3). */
  watched: Point[];
  /** The tiles each visible guard will walk from where it stands (from), start excluded, in order. */
  guardPaths: { guard: string; from: Point; path: Point[] }[];
  /** The tiles each visible night staff member will walk from where they stand (from), start excluded, in order. */
  npcPaths: { npc: string; from: Point; path: Point[] }[];
}

/** What the next security phase will do if the turn ends now, for watchers and staff the crew can see. */
export function nextTurn(state: State): NextTurn {
  const visible = visibleWatchers(state);
  const grid = sightMap(state);
  const eye = eyes(state);
  const staff = new Set(state.npcs.filter((n) => guardInView(state, grid, n, eye)).map((n) => n.id));
  const all = forecast(state);
  const from = (id: string): Point => ({ ...[...state.guards, ...state.npcs].find((p) => p.id === id)!.pos });
  const f = all.filter((w) => visible.has(w.by));
  return {
    watched: unique(state, f.flatMap((w) => w.tiles)),
    guardPaths: f.filter((w) => w.path.length > 0).map((w) => ({ guard: w.by, from: from(w.by), path: w.path })),
    npcPaths: all.filter((w) => staff.has(w.by) && w.path.length > 0).map((w) => ({ npc: w.by, from: from(w.by), path: w.path })),
  };
}

function unique(state: State, tiles: Point[]): Point[] {
  const out = new Map<number, Point>();
  for (const p of tiles) out.set(tileIndex(state.map, p), { ...p });
  return [...out.values()];
}

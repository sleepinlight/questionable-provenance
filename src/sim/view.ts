// The player's view of a state (SPEC.md 3.10). Every renderer, preview and
// interface reads this instead of the full state: rooms the crew has seen
// into, fixtures on the plan or seen, guards and night staff only while a thief can see them
// or they are in a room the crew has scoped out, a marker where each guard was
// last seen, and footstep ripples.

import { same } from './grid.ts';
import { crewSees, eyes, guardInView, scoped } from './sight.ts';
import { forecast } from './step.ts';
import type { Alarm, Dir, Fixture, Guard, MuseumMap, NpcKind, Point, State, Thief, ThiefKind } from './types.ts';
import { fixtureDef, fixtureName } from './registry.ts';
import { allWatches, evidenceAt, heldFacing, sightMap, tileIndex } from './world.ts';

/** A guard as the crew sees it: where it is and what it does, never its route. held: a mechanic keeps it in place this security phase, such as the Grifter's chat. */
export type GuardSighting = Pick<Guard, 'id' | 'pos' | 'facing' | 'mode' | 'investigate' | 'subdued' | 'doubted'> & { held: boolean };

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
  /** Guards the crew can see now or that stand in a room it has scoped out, up or subdued. investigate is where one is heading off its route. */
  guards: GuardSighting[];
  /** Night staff shown like guards (3.10) and never with their route. */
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
  /** During the getaway, the thieves still to run for the van, in order; else empty (3.6). */
  runners: ThiefKind[];
  /** Thieves arrested, off the board. */
  arrested: ThiefKind[];
  /** Evidence the crew can see or that lies where it has scoped out (3.5): tiles a guard or camera must not see. */
  evidence: Point[];
}

/**
 * The state as the crew knows it (3.10): only the guards and night staff a
 * thief can see now or in a room the crew has scoped out, and only fixtures
 * on the plan or seen. Thieves, terrain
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

/**
 * What the crew knows stands on a tile, by name: a guard or night staff in
 * sight, or a fixture on the plan or seen. Null when they know of nothing
 * there. The hover hint and a blocked move both name things this way.
 */
export function knownAt(view: PlayerView, tile: Point): string | null {
  const guard = view.guards.find((g) => same(g.pos, tile));
  if (guard) return `guard ${guard.id}${guard.subdued ? ', subdued' : ''}`;
  const npc = view.npcs.find((n) => same(n.pos, tile));
  if (npc) return `night staff ${npc.id}`;
  const fixture = view.fixtures.find((f) => same(f.pos, tile));
  return fixture ? fixtureName(fixture) : null;
}

export function playerView(state: State): PlayerView {
  const grid = sightMap(state);
  const from = eyes(state);
  const seen = knownState(state, grid, from);
  const guards = seen.guards
    .map((g) => ({
      id: g.id,
      pos: { ...g.pos },
      facing: g.facing,
      mode: g.mode,
      investigate: g.investigate && { ...g.investigate },
      subdued: g.subdued,
      doubted: g.doubted,
      held: !g.subdued && heldFacing(state, g) !== null,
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
    runners: [...(state.runners ?? [])],
    arrested: [...state.arrested],
    evidence: evidenceAt(state).filter((p) => scoped(state, p) || from.some((e) => crewSees(state, grid, e, p))),
  };
}

/**
 * PlayerView.watched without building the whole view, for move previews:
 * the cones of watchers the crew can see, as far as the crew knows the
 * museum, so a cone never stops at a wall or feature they have not seen.
 */
export function visibleWatched(state: State): Point[] {
  return unique(state, allWatches(knownState(state)).flatMap((w) => w.tiles));
}

/** PlayerView.covered: one entry per tile, only behind fixtures the crew knows of, in cones as the crew knows them. */
function visibleCovered(state: State): CoveredTile[] {
  const known = new Set(state.known);
  const watches = allWatches(knownState(state));
  const seen = new Set(watches.flatMap((w) => w.tiles.map((p) => tileIndex(state.map, p))));
  const out = new Map<number, CoveredTile>();
  for (const w of watches) {
    for (const c of w.covered ?? []) {
      const i = tileIndex(state.map, c.at);
      const f = state.fixtures.find((x) => x.id === c.fixture);
      if (seen.has(i) || out.has(i) || !f || !known.has(f.id)) continue;
      const note = fixtureDef(f.kind).coverNote?.(f) ?? `hidden by the ${fixtureName(f)}`;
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

/**
 * What the next security phase will do if the turn ends now, for watchers and
 * staff the crew can see, played out on the museum as the crew knows it: a
 * guard or feature they have not seen shapes no path and stops no cone.
 */
export function nextTurn(state: State): NextTurn {
  const known = knownState(state);
  const staff = new Set(known.npcs.map((n) => n.id));
  const all = forecast(known);
  const from = (id: string): Point => ({ ...[...known.guards, ...known.npcs].find((p) => p.id === id)!.pos });
  const watchers = all.filter((w) => !staff.has(w.by));
  return {
    watched: unique(state, watchers.flatMap((w) => w.tiles)),
    guardPaths: watchers.filter((w) => w.path.length > 0).map((w) => ({ guard: w.by, from: from(w.by), path: w.path })),
    npcPaths: all.filter((w) => staff.has(w.by) && w.path.length > 0).map((w) => ({ npc: w.by, from: from(w.by), path: w.path })),
  };
}

function unique(state: State, tiles: Point[]): Point[] {
  const out = new Map<number, Point>();
  for (const p of tiles) out.set(tileIndex(state.map, p), { ...p });
  return [...out.values()];
}

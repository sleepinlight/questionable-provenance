// The player's view of a state (SPEC.md 3.10). Every renderer, preview and
// interface reads this instead of the full state. Issue #2 has no fog of war
// yet, so this returns the whole truth in the player's shape; issue #6 narrows
// what it reveals without changing the shape.

import { forecast } from './step.ts';
import type { Fixture, Guard, MuseumMap, Point, State, Thief, ThiefKind } from './types.ts';
import { allWatches, tileIndex } from './world.ts';

/** A guard as the crew sees it: where it is and what it does, never its route. */
export type GuardSighting = Pick<Guard, 'id' | 'pos' | 'facing' | 'mode' | 'investigate' | 'subdued'>;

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
  /** Guards the crew can see now. */
  guards: GuardSighting[];
  /** Where guards that left sight were last seen. */
  lastSeen: { guard: string; pos: Point }[];
  /** Footstep ripples from guards the crew heard but cannot see. */
  footsteps: Point[];
  /** Tiles watched now by guards and cameras the crew can see. */
  watched: Point[];
}

export function playerView(state: State): PlayerView {
  const guards = state.guards.map(({ id, pos, facing, mode, investigate, subdued }) => ({
    id,
    pos: { ...pos },
    facing,
    mode,
    investigate: investigate && { ...investigate },
    subdued,
  }));
  return {
    map: state.map,
    turn: state.turn,
    status: state.status,
    crew: structuredClone(state.crew),
    target: structuredClone(state.target),
    fixtures: structuredClone(state.fixtures),
    surveyed: state.map.rooms.map((r) => r.id),
    guards,
    lastSeen: [],
    footsteps: [],
    watched: visibleWatched(state),
  };
}

/** Ids of the guards and cameras the crew can see now. Issue #2 has no fog yet: every one that is up. */
export function visibleWatchers(state: State): Set<string> {
  return new Set(state.guards.filter((g) => !g.subdued).map((g) => g.id));
}

/** PlayerView.watched without building the whole view, for move previews. */
export function visibleWatched(state: State): Point[] {
  const visible = visibleWatchers(state);
  return unique(state, allWatches(state).filter((w) => visible.has(w.by)).flatMap((w) => w.tiles));
}

export interface NextTurn {
  /** Every tile watched at any point in the next security phase (the next-turn toggle, 3.3). */
  watched: Point[];
  /** The tiles each visible guard will walk, start excluded, in order. */
  guardPaths: { guard: string; path: Point[] }[];
}

/** What the next security phase will do if the turn ends now, for watchers the crew can see. */
export function nextTurn(state: State): NextTurn {
  const visible = visibleWatchers(state);
  const f = forecast(state).filter((w) => visible.has(w.by));
  return {
    watched: unique(state, f.flatMap((w) => w.tiles)),
    guardPaths: f.filter((w) => w.path.length > 0).map((w) => ({ guard: w.by, path: w.path })),
  };
}

function unique(state: State, tiles: Point[]): Point[] {
  const out = new Map<number, Point>();
  for (const p of tiles) out.set(tileIndex(state.map, p), { ...p });
  return [...out.values()];
}

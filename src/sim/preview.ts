// Move previews: where a thief can end one move, by the safest path. Paths
// avoid tiles watched by watchers the crew can see (3.3); a path that cannot
// avoid them reports how many watched tiles it crosses, for the amber warning.
// reachOptions widens this to every tile the thief can end on this turn with
// the AP left, and how many moves each takes.
//
// The move rule owns the search: previews ask its options, on the state as the
// crew knows it (knownState, 3.10), so a guard, night staff or fixture the crew
// has not seen never shapes the outline.

import { add, same } from './grid.ts';
import { actionDef } from './registry.ts';
import type { Dir, Point, State, Thief, ThiefKind } from './types.ts';
import { knownState, visibleWatched } from './view.ts';
import { crewMember, tileIndex } from './world.ts';

export interface MoveOption {
  to: Point;
  path: Dir[];
  /** Watched tiles the path walks through. Zero is a safe move. */
  exposed: number;
}

/** A tile the thief can end on this turn. */
export interface ReachOption {
  to: Point;
  /** Moves it takes, fewest first: 1 is one move from where the thief stands. */
  moves: number;
  /** The first of those moves, a legal move path from where the thief stands. */
  first: Dir[];
  /** Watched tiles the safest way there walks through, over all its moves. */
  exposed: number;
}

/** Every move the rule offers this thief from where it stands, as the crew knows the museum, with the watched tiles it crosses. */
function movesFrom(known: State, thief: Thief, watched: Set<number>): MoveOption[] {
  return actionDef('move')!.options(known, thief).map((a) => {
    const path = a.path ?? [];
    let to = thief.pos;
    let exposed = 0;
    for (const d of path) {
      to = add(to, d);
      if (watched.has(tileIndex(known.map, to))) exposed++;
    }
    return { to, path, exposed };
  });
}

const watchedNow = (state: State) => new Set(visibleWatched(state).map((p) => tileIndex(state.map, p)));

/** One option per tile the thief can end a move on, as the crew knows the museum. */
export function moveOptions(state: State, kind: ThiefKind): MoveOption[] {
  const thief = crewMember(state, kind);
  if (!thief) return [];
  const known = knownState(state);
  return movesFrom(known, thief, watchedNow(known));
}

/**
 * Every tile the thief can end on this turn by moving, with as many moves as
 * its AP pays for: one entry per tile, with the fewest moves it takes and,
 * among those, the fewest watched tiles crossed. Each move after the first
 * starts where an earlier move may end, by the same move rule, as the crew
 * knows the museum.
 */
export function reachOptions(state: State, kind: ThiefKind): ReachOption[] {
  const thief = crewMember(state, kind);
  if (!thief) return [];
  const known = knownState(state);
  const watched = watchedNow(known);
  // Reach assumes a move costs the same everywhere: move has no costOf.
  const cost = actionDef('move')!.cost;
  const best = new Map<number, ReachOption>();
  let starts: ReachOption[] = [{ to: thief.pos, moves: 0, first: [], exposed: 0 }];
  for (let moves = 1; moves * cost <= thief.ap && starts.length > 0; moves++) {
    const found = new Map<number, ReachOption>();
    for (const start of starts) {
      for (const o of movesFrom(known, { ...thief, pos: start.to }, watched)) {
        const i = tileIndex(state.map, o.to);
        if (best.has(i) || same(o.to, thief.pos)) continue;
        const exposed = start.exposed + o.exposed;
        const have = found.get(i);
        if (!have || exposed < have.exposed) found.set(i, { to: o.to, moves, first: moves === 1 ? o.path : start.first, exposed });
      }
    }
    for (const [i, o] of found) best.set(i, o);
    starts = [...found.values()];
  }
  return [...best.values()];
}

// Move previews: where a thief can end one move, by the safest path. Paths
// avoid tiles watched by watchers the crew can see (3.3); a path that cannot
// avoid them reports how many watched tiles it crosses, for the amber warning.

import { add, DIRS, same } from './grid.ts';
import type { Dir, Point, State, ThiefKind } from './types.ts';
import { visibleWatched } from './view.ts';
import { canEnter, crewMember, moveRange, sharesTile, tileIndex } from './world.ts';

export interface MoveOption {
  to: Point;
  path: Dir[];
  /** Watched tiles the path walks through. Zero is a safe move. */
  exposed: number;
}

/**
 * One option per tile the thief can end a move on, choosing for each the path
 * that crosses the fewest watched tiles, then the shortest, then the first in
 * N, E, S, W order.
 */
export function moveOptions(state: State, kind: ThiefKind): MoveOption[] {
  const thief = crewMember(state, kind);
  if (!thief) return [];
  const watched = new Set(visibleWatched(state).map((p) => tileIndex(state.map, p)));
  const mover = { type: 'thief', kind } as const;
  const best = new Map<number, MoveOption>();
  let layer: MoveOption[] = [{ to: thief.pos, path: [], exposed: 0 }];
  for (let depth = 1; depth <= moveRange(state, thief); depth++) {
    const next = new Map<number, MoveOption>();
    for (const o of layer) {
      for (const d of DIRS) {
        const to = add(o.to, d);
        if (!canEnter(state, to, mover)) continue;
        const i = tileIndex(state.map, to);
        const cand = { to, path: [...o.path, d], exposed: o.exposed + (watched.has(i) ? 1 : 0) };
        const have = next.get(i);
        if (!have || cand.exposed < have.exposed) next.set(i, cand);
      }
    }
    layer = [...next.values()];
    for (const [i, o] of next) {
      const have = best.get(i);
      if (!have || o.exposed < have.exposed) best.set(i, o);
    }
  }
  return [...best.values()].filter(
    (o) => !same(o.to, thief.pos) && (sharesTile(state, o.to) || !state.crew.some((t) => t !== thief && same(t.pos, o.to))),
  );
}

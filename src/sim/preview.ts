// Move previews: where a thief can end one move, by the safest path. Paths
// avoid tiles watched by watchers the crew can see (3.3); a path that cannot
// avoid them reports how many watched tiles it crosses, for the amber warning.
// reachOptions widens this to every tile the thief can end on this turn with
// the AP left, and how many moves each takes.
//
// Previews judge tiles from what the crew knows (3.10), read from playerView:
// a guard or night staff out of sight, or a fixture not on the plan and not
// seen, blocks no preview, so the outline never shows where one is. The move
// itself is still checked by step() against the full truth. legalMoves is the
// same search on the full truth: the move rule's options, for bots and canWin.

import { add, DIRS, same } from './grid.ts';
import { actionDef } from './registry.ts';
import type { Dir, Point, State, Thief, ThiefKind } from './types.ts';
import { playerView, visibleWatched, type PlayerView } from './view.ts';
import { canEnter, crewMember, moveRange, tileIndex, tileTaken } from './world.ts';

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

/**
 * Every tile one move from `from` reaches, keyed by tile index, choosing for
 * each the path that crosses the fewest watched tiles, then the shortest,
 * then the first in N, E, S, W order. Includes tiles the move may not end on.
 */
function oneMove(state: State, thief: Thief, from: Point, watched: Set<number>): Map<number, MoveOption> {
  const mover = { type: 'thief', kind: thief.kind } as const;
  const best = new Map<number, MoveOption>();
  let layer: MoveOption[] = [{ to: from, path: [], exposed: 0 }];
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
  return best;
}

const indices = (state: State, tiles: Point[]) => new Set(tiles.map((p) => tileIndex(state.map, p)));

/**
 * The state as the crew knows it (3.10), for previews only: just the guards,
 * night staff and fixtures in the player's view. Thieves, terrain and the
 * target are always known.
 */
function asKnown(state: State, view: PlayerView): State {
  const guards = new Set(view.guards.map((g) => g.id));
  const npcs = new Set(view.npcs.map((n) => n.id));
  return {
    ...state,
    guards: state.guards.filter((g) => guards.has(g.id)),
    npcs: state.npcs.filter((n) => npcs.has(n.id)),
    fixtures: view.fixtures,
  };
}

/** True if a move by this thief may end on p. */
const endsOn = (state: State, thief: Thief, p: Point) => !same(p, thief.pos) && !tileTaken(state, p, thief.kind);

function oneMoveOptions(state: State, thief: Thief, watched: Set<number>): MoveOption[] {
  return [...oneMove(state, thief, thief.pos, watched).values()].filter((o) => endsOn(state, thief, o.to));
}

/** One option per tile the thief can end a move on, by the path oneMove chooses, as the crew knows the museum. */
export function moveOptions(state: State, kind: ThiefKind): MoveOption[] {
  const thief = crewMember(state, kind);
  if (!thief) return [];
  const view = playerView(state);
  return oneMoveOptions(asKnown(state, view), thief, indices(state, view.watched));
}

/** moveOptions on the full truth: every tile a legal move can end on. The move rule's options. */
export function legalMoves(state: State, thief: Thief): MoveOption[] {
  return oneMoveOptions(state, thief, indices(state, visibleWatched(state)));
}

/**
 * Every tile the thief can end on this turn by moving, with as many moves as
 * its AP pays for: one entry per tile, with the fewest moves it takes and,
 * among those, the fewest watched tiles crossed. Each move after the first
 * starts where an earlier move may end, so it follows the same rules as
 * moveOptions: doors, room features and what each thief may step over,
 * as the crew knows the museum.
 */
export function reachOptions(truth: State, kind: ThiefKind): ReachOption[] {
  const thief = crewMember(truth, kind);
  if (!thief) return [];
  const view = playerView(truth);
  const state = asKnown(truth, view);
  const cost = actionDef('move')!.cost;
  const watched = indices(state, view.watched);
  const best = new Map<number, ReachOption>();
  let starts: ReachOption[] = [{ to: thief.pos, moves: 0, first: [], exposed: 0 }];
  for (let moves = 1; moves * cost <= thief.ap && starts.length > 0; moves++) {
    const found = new Map<number, ReachOption>();
    for (const start of starts) {
      for (const [i, o] of oneMove(state, thief, start.to, watched)) {
        if (best.has(i) || !endsOn(state, thief, o.to)) continue;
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

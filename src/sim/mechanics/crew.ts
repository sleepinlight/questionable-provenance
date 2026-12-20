// What every thief can do (section 4): move, knock, take the target and
// hand it to an adjacent thief (3.8).
// Opening an unlocked door is part of moving (see door.ts); smashing a case
// lives with the case (display-case.ts).
//
// A move is judged on what the crew knows (3.10): a path that is clear as far
// as they know is a legal order, and a guard, night staff or fixture they had
// not seen stops the thief on the last free tile before it. The move still
// costs its AP, so running into the unknown is a discovery, never a free probe.

import { add, DIRS, manhattan, same } from '../grid.ts';
import { register, thiefDef } from '../registry.ts';
import { ACTION_AP, HAND_AP, HEAVY_LIFT_LEVELS, NOISE } from '../tuning.ts';
import type { Dir, Point, State, Thief, ThiefKind } from '../types.ts';
import { knownAt, knownState, playerView, visibleWatched } from '../view.ts';
import { canEnter, fixtureOf, inVan, moveRange, targetNextTo, tileIndex, tileTaken } from '../world.ts';
import { challengeOn } from './wiring.ts';

declare module '../types.ts' {
  interface EventKinds {
    handedOff: { from: ThiefKind; to: ThiefKind; at: Point };
    /** Something the crew had not seen stopped a move; the thief stands at `at`. by names it once the crew can see it, else null. */
    moveBlocked: { thief: ThiefKind; at: Point; by: string | null };
  }
}

/**
 * Every tile one move from where the thief stands reaches, keyed by tile
 * index, choosing for each the path that crosses the fewest tiles watched by
 * watchers the crew can see (3.3), then the shortest, then the first in N, E,
 * S, W order. Includes tiles the move may not end on.
 */
function oneMove(state: State, thief: Thief): Map<number, { to: Point; path: Dir[]; exposed: number }> {
  const watched = new Set(visibleWatched(state).map((p) => tileIndex(state.map, p)));
  const mover = { type: 'thief', kind: thief.kind } as const;
  const best = new Map<number, { to: Point; path: Dir[]; exposed: number }>();
  let layer = [{ to: thief.pos, path: [] as Dir[], exposed: 0 }];
  for (let depth = 1; depth <= moveRange(state, thief); depth++) {
    const next = new Map<number, { to: Point; path: Dir[]; exposed: number }>();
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

/** Why this path is not a move in this state, or null. */
function pathWrong(state: State, thief: Thief, path: Dir[]): string | null {
  let p = thief.pos;
  for (const d of path) {
    p = add(p, d);
    if (!canEnter(state, p, { type: 'thief', kind: thief.kind })) return `cannot enter ${p.x},${p.y}`;
  }
  if (same(p, thief.pos)) return 'a move must end on another tile';
  if (tileTaken(state, p, thief.kind)) return 'a move cannot end on another thief';
  return null;
}

/**
 * The part of the path the thief can walk now: up to what blocks it, and short
 * of a teammate's tile outside the van. blocked is the tile that stopped it, or null.
 */
function walkable(state: State, thief: Thief, path: Dir[]): { walk: Dir[]; blocked: Point | null } {
  const out: Dir[] = [];
  let p = thief.pos;
  let blocked: Point | null = null;
  for (const d of path) {
    p = add(p, d);
    if (!canEnter(state, p, { type: 'thief', kind: thief.kind })) {
      blocked = p;
      break;
    }
    out.push(d);
  }
  const end = () => out.reduce((q, d) => add(q, d), thief.pos);
  while (out.length > 0 && tileTaken(state, end(), thief.kind)) out.pop();
  return { walk: out, blocked };
}

register({
  id: 'crew',
  actions: [
    {
      kind: 'move',
      label: 'Move',
      note: 'Walk up to your move range. Routes avoid watched tiles where they can.',
      needs: 'every tile in reach is taken.',
      cost: ACTION_AP,
      skill: false,
      check(state, action, thief) {
        const path = action.path ?? [];
        if (path.length === 0) return 'a move needs a path';
        const range = moveRange(state, thief);
        if (path.length > range) return `${thiefDef(thief.kind).name} moves at most ${range}`;
        // The full truth first: the only answer bots and replays of legal moves need.
        if (pathWrong(state, thief, path) === null) return null;
        return pathWrong(knownState(state), thief, path);
      },
      apply(ctx, action, thief) {
        const path = action.path ?? [];
        const { walk, blocked } = walkable(ctx.state, thief, path);
        ctx.walk({ type: 'thief', kind: thief.kind }, walk);
        if (walk.length < path.length && !ctx.over()) {
          // The walk has updated what the crew sees, so the blocker is named only if they can see it now.
          const by = blocked && knownAt(playerView(ctx.state), blocked);
          ctx.emit({ type: 'moveBlocked', thief: thief.kind, at: { ...thief.pos }, by: by ? `${by.charAt(0).toUpperCase()}${by.slice(1)}` : null });
        }
      },
      // Every tile the thief can end a move on, by the path oneMove chooses.
      options(state, thief) {
        return [...oneMove(state, thief).values()]
          .filter((o) => !same(o.to, thief.pos) && !tileTaken(state, o.to, thief.kind))
          .map((o) => ({ kind: 'move', thief: thief.kind, path: o.path }));
      },
    },
    {
      kind: 'knock',
      label: 'Knock',
      note: `Make a noise here. Guards within ${NOISE.knock} tiles come to look.`,
      noise: NOISE.knock,
      cost: ACTION_AP,
      skill: false,
      check: () => null,
      apply(ctx, _action, thief) {
        ctx.emit({ type: 'knocked', thief: thief.kind, at: { ...thief.pos } });
        ctx.noise({ at: { ...thief.pos }, radius: NOISE.knock, cause: 'knock' });
      },
      options: (_state, thief) => [{ kind: 'knock', thief: thief.kind }],
    },
    {
      kind: 'take',
      label: 'Take',
      note: 'Pick up the target from next to it.',
      needs: 'stand next to the target, out of its case.',
      cost: ACTION_AP,
      skill: false,
      check(state, _action, thief) {
        const blocked = targetNextTo(state, thief.pos);
        if (blocked) return blocked;
        if (state.map.target.weight === 'heavy' && thiefDef(thief.kind).heavy === 'none') {
          return `${thiefDef(thief.kind).name} cannot carry heavy loot`;
        }
        return null;
      },
      apply(ctx, _action, thief) {
        const at = ctx.state.target.at!;
        ctx.state.target = { at: null, holder: thief.kind };
        ctx.emit({ type: 'targetTaken', thief: thief.kind, at: { ...at } });
      },
      options: (_state, thief) => [{ kind: 'take', thief: thief.kind }],
      // Lifting the piece from its case; wired when the case is (3.11). A heavy
      // piece is easier for a thief who carries it at full speed and harder
      // for anyone else, so the Muscle gets wide marks and others narrow ones.
      challenge(state, _action, thief) {
        const c = fixtureOf(state, state.target.at!, 'case');
        if (!c) return null;
        const lift = challengeOn(state, 'lift', c);
        if (state.map.target.weight !== 'heavy') return lift;
        return { ...lift, level: lift.level + (thiefDef(thief.kind).heavy === 'full' ? -HEAVY_LIFT_LEVELS : HEAVY_LIFT_LEVELS) };
      },
    },
    {
      // Hand the target to the thief at `at`, next to the holder (3.8). Not a
      // skill, so it is allowed while carrying. Handed to a thief in the van,
      // the target has reached the van and the heist is won (3.7).
      kind: 'hand',
      label: 'Hand off',
      note: 'Pass the target to a thief next to you.',
      needs: 'hold the target, next to another thief.',
      cost: HAND_AP,
      skill: false,
      check(state, action, thief) {
        if (state.target.holder !== thief.kind) return 'not holding the target';
        const to = action.at && state.crew.find((t) => t !== thief && same(t.pos, action.at!));
        if (!to) return 'no thief there';
        if (manhattan(to.pos, thief.pos) !== 1) return 'not next to that thief';
        if (state.map.target.weight === 'heavy' && thiefDef(to.kind).heavy === 'none') return `${thiefDef(to.kind).name} cannot carry heavy loot`;
        return null;
      },
      apply(ctx, action, thief) {
        const to = ctx.state.crew.find((t) => t !== thief && same(t.pos, action.at!))!;
        ctx.state.target.holder = to.kind;
        ctx.emit({ type: 'handedOff', from: thief.kind, to: to.kind, at: { ...to.pos } });
        if (inVan(ctx.state, to.pos)) {
          ctx.state.status = 'won';
          ctx.emit({ type: 'won', thief: to.kind });
        }
      },
      options: (state, thief) =>
        state.crew.filter((t) => t !== thief && manhattan(t.pos, thief.pos) === 1).map((t) => ({ kind: 'hand', thief: thief.kind, at: { ...t.pos } })),
    },
  ],
});

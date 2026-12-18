// The Muscle (section 4): subdues an adjacent guard who cannot see them,
// forces a mechanical door (loud, and evidence), carries heavy loot at full
// speed, and drags a subdued guard at move 2, into the van too, where nobody
// sees the body (Chaya's decision after #35).

import { add, adjacent, DIRS, same } from '../grid.ts';
import { register } from '../registry.ts';
import { ACTION_AP, DRAG_MOVE, MOVE, NOISE } from '../tuning.ts';
import type { Dir, Guard, Point, State, ThiefKind } from '../types.ts';
import { canEnter, fixtureOf, guardAt, sees, sharesTile } from '../world.ts';
import { lockedDoorNextTo, lockedDoorOptions } from './door.ts';

declare module '../types.ts' {
  interface EventKinds {
    subdued: { thief: ThiefKind; guard: string; at: Point };
    /** A body was dragged along these tiles, start excluded. */
    dragged: { thief: ThiefKind; guard: string; from: Point; path: Point[] };
  }
}

/** Every direction sequence of 1 to n steps. */
function dragPaths(n: number): Dir[][] {
  let layer: Dir[][] = [[]];
  const out: Dir[][] = [];
  for (let i = 0; i < n; i++) {
    layer = layer.flatMap((path) => DIRS.map((d) => [...path, d]));
    out.push(...layer);
  }
  return out;
}

function downedAt(state: State, at: Point | undefined): Guard | undefined {
  return at && state.guards.find((g) => g.subdued && same(g.pos, at));
}

register({
  id: 'muscle',
  thief: { kind: 'muscle', letter: 'M', name: 'Muscle', move: MOVE.muscle, heavy: 'full' },
  actions: [
    {
      kind: 'subdue',
      label: 'Subdue',
      note: 'Put an adjacent guard down for the night. Only works if they cannot see you.',
      needs: 'no guard next to you.',
      cost: ACTION_AP,
      skill: true,
      thieves: ['muscle'],
      check(state, action, thief) {
        const g = action.at && guardAt(state, action.at);
        if (!g) return 'no guard there';
        if (!adjacent(g.pos, thief.pos)) return 'not next to the guard';
        if (sees(state, g.id, thief)) return 'the guard can see the Muscle';
        return null;
      },
      apply(ctx, action, thief) {
        const g = guardAt(ctx.state, action.at!)!;
        g.subdued = true;
        g.mode = 'patrol';
        g.investigate = null;
        ctx.emit({ type: 'subdued', thief: thief.kind, guard: g.id, at: { ...g.pos } });
      },
      options: (state, thief) =>
        state.guards
          .filter((g) => !g.subdued && adjacent(g.pos, thief.pos))
          .map((g) => ({ kind: 'subdue', thief: thief.kind, at: { ...g.pos } })),
    },
    {
      kind: 'force',
      label: 'Force door',
      note: 'Break a locked mechanical door open. Leaves evidence.',
      noise: NOISE.force,
      needs: 'stand next to a locked door.',
      cost: ACTION_AP,
      skill: true,
      thieves: ['muscle'],
      check: (state, action, thief) => lockedDoorNextTo(state, action.at, thief.pos),
      apply(ctx, action, thief) {
        const door = fixtureOf(ctx.state, action.at!, 'door')!;
        door.locked = false;
        door.forced = true;
        ctx.emit({ type: 'doorForced', thief: thief.kind, at: { ...door.pos } });
        ctx.noise({ at: { ...door.pos }, radius: NOISE.force, cause: 'force' });
      },
      options: (state, thief) => lockedDoorOptions({ kind: 'force' }, state, thief),
    },
    {
      // Drag the subdued guard at `at` (next to the Muscle) along path; the
      // body follows into the tile the Muscle just left.
      kind: 'drag',
      label: 'Drag',
      note: `Move a subdued guard out of sight, at move ${DRAG_MOVE}.`,
      needs: 'nobody to drag yet.',
      cost: ACTION_AP,
      skill: true,
      thieves: ['muscle'],
      check(state, action, thief) {
        const g = downedAt(state, action.at);
        if (!g) return 'no subdued guard there';
        if (!adjacent(g.pos, thief.pos)) return 'not next to the body';
        const path = action.path ?? [];
        if (path.length === 0) return 'a drag needs a path';
        if (path.length > DRAG_MOVE) return `the Muscle drags at most ${DRAG_MOVE}`;
        // The body follows into each tile the Muscle leaves, so check each step
        // against where the body is then, not where it started.
        let p = thief.pos;
        let body = g.pos;
        for (const d of path) {
          const to = add(p, d);
          if (same(to, body)) return 'cannot walk onto the body being dragged';
          if (!canEnter(state, to, { type: 'thief', kind: thief.kind })) return `cannot enter ${to.x},${to.y}`;
          body = p;
          p = to;
        }
        if (!sharesTile(state, p) && state.crew.some((t) => t !== thief && same(t.pos, p))) return 'a move cannot end on another thief';
        return null;
      },
      apply(ctx, action, thief) {
        const g = downedAt(ctx.state, action.at)!;
        const from = { ...g.pos };
        const body: Point[] = [];
        ctx.walk({ type: 'thief', kind: thief.kind }, action.path ?? [], (left) => {
          g.pos = { ...left };
          body.push({ ...left });
        });
        if (body.length > 0) ctx.emit({ type: 'dragged', thief: thief.kind, guard: g.id, from, path: body });
      },
      // Every path of 1 to DRAG_MOVE steps for every body next to the Muscle;
      // legalActions() keeps those check() accepts.
      options: (state, thief) =>
        state.guards
          .filter((g) => g.subdued && adjacent(g.pos, thief.pos))
          .flatMap((g) => dragPaths(DRAG_MOVE).map((path) => ({ kind: 'drag', thief: thief.kind, at: { ...g.pos }, path }))),
    },
  ],
});

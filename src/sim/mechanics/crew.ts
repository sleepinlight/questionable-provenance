// What every thief can do (section 4): move, knock, take the target and
// hand it to an adjacent thief (3.8).
// Opening an unlocked door is part of moving (see door.ts); smashing a case
// lives with the case (display-case.ts).

import { add, manhattan, same } from '../grid.ts';
import { moveOptions } from '../preview.ts';
import { register, thiefDef } from '../registry.ts';
import { ACTION_AP, HAND_AP, NOISE } from '../tuning.ts';
import type { Point, ThiefKind } from '../types.ts';
import { canEnter, fixtureOf, inVan, moveRange, targetNextTo, tileTaken } from '../world.ts';
import { challengeOn } from './wiring.ts';

declare module '../types.ts' {
  interface EventKinds {
    handedOff: { from: ThiefKind; to: ThiefKind; at: Point };
  }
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
        let p = thief.pos;
        for (const d of path) {
          p = add(p, d);
          if (!canEnter(state, p, { type: 'thief', kind: thief.kind })) return `cannot enter ${p.x},${p.y}`;
        }
        if (same(p, thief.pos)) return 'a move must end on another tile';
        if (tileTaken(state, p, thief.kind)) return 'a move cannot end on another thief';
        return null;
      },
      apply(ctx, action, thief) {
        ctx.walk({ type: 'thief', kind: thief.kind }, action.path ?? []);
      },
      options(state, thief) {
        return moveOptions(state, thief.kind).map((o) => ({ kind: 'move', thief: thief.kind, path: o.path }));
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
      // Lifting the piece from its case; wired when the case is (3.11).
      challenge(state) {
        const c = fixtureOf(state, state.target.at!, 'case');
        return c ? challengeOn(state, 'lift', c) : null;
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

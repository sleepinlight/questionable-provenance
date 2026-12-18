// What every thief can do (section 4): move, knock and take the target.
// Opening an unlocked door is part of moving (see door.ts); smashing a case
// lives with the case (display-case.ts).

import { add, manhattan, same } from '../grid.ts';
import { moveOptions } from '../preview.ts';
import { fixtureDef, register, thiefDef } from '../registry.ts';
import { ACTION_AP, NOISE } from '../tuning.ts';
import { canEnter, fixturesAt, moveRange, sharesTile } from '../world.ts';

register({
  id: 'crew',
  actions: [
    {
      kind: 'move',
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
        if (!sharesTile(state, p) && state.crew.some((t) => t !== thief && same(t.pos, p))) return 'a move cannot end on another thief';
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
      cost: ACTION_AP,
      skill: false,
      check(state, _action, thief) {
        const at = state.target.at;
        if (!at) return 'the target is already taken';
        if (manhattan(at, thief.pos) > 1) return 'not next to the target';
        if (fixturesAt(state, at).some((f) => fixtureDef(f.kind).sealsTarget?.(state, f))) return 'the target is sealed';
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
    },
  ],
});

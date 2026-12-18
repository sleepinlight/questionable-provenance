// The Forger (section 4): swaps the target for a fake over a whole turn,
// quietly opening a closed display case as part of it (Chaya, after #6). She
// takes the target and leaves the fake in the case, so the
// empty case is not evidence (3.5) and fools every guard and camera for the
// rest of the heist. There is one target and one fake, so one swap.

import { manhattan } from '../grid.ts';
import { fixtureDef, register } from '../registry.ts';
import { MOVE, SWAP_AP } from '../tuning.ts';
import type { Point, ThiefKind } from '../types.ts';
import { fixtureOf, fixturesAt } from '../world.ts';

declare module '../types.ts' {
  interface EventKinds {
    swapped: { thief: ThiefKind; at: Point };
  }
}

register({
  id: 'forger',
  thief: { kind: 'forger', letter: 'F', name: 'Forger', move: MOVE.forger, heavy: 'slow' },
  actions: [
    {
      kind: 'swap',
      label: 'Swap fake',
      note: 'Hang the fake in place of the target, quietly opening a closed case, so the empty case is not evidence. One fake per heist.',
      needs: 'stand at the target.',
      cost: SWAP_AP,
      skill: true,
      thieves: ['forger'],
      check(state, _action, thief) {
        const at = state.target.at;
        if (!at) return 'the target is already taken';
        if (manhattan(at, thief.pos) > 1) return 'not next to the target';
        // The swap opens a display case itself; anything else sealing the target still stops her.
        if (fixturesAt(state, at).some((f) => f.kind !== 'case' && fixtureDef(f.kind).sealsTarget?.(state, f))) return 'the target is sealed';
        return null;
      },
      apply(ctx, _action, thief) {
        const at = ctx.state.target.at!;
        const c = fixtureOf(ctx.state, at, 'case');
        if (c) Object.assign(c, { open: true, fake: true });
        ctx.state.target = { at: null, holder: thief.kind };
        ctx.emit({ type: 'swapped', thief: thief.kind, at: { ...at } });
      },
      options: (_state, thief) => [{ kind: 'swap', thief: thief.kind }],
    },
  ],
});

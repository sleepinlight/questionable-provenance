// The Forger (section 4): swaps the target for a fake over a whole turn,
// quietly opening a closed display case as part of it (Chaya, after #6). She
// takes the target and leaves the fake in the case, so the
// empty case is not evidence (3.5) and fools every guard and camera for the
// rest of the heist. There is one target and one fake, so one swap.

import { register } from '../registry.ts';
import { MOVE, SWAP_AP } from '../tuning.ts';
import type { Point, ThiefKind } from '../types.ts';
import { fixtureOf, targetNextTo } from '../world.ts';
import { challengeOn } from './wiring.ts';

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
        // The swap opens a display case itself; anything else sealing the target still stops her.
        return targetNextTo(state, thief.pos, 'case');
      },
      apply(ctx, _action, thief) {
        const at = ctx.state.target.at!;
        const c = fixtureOf(ctx.state, at, 'case');
        if (c) Object.assign(c, { open: true, fake: true });
        ctx.state.target = { at: null, holder: thief.kind };
        ctx.emit({ type: 'swapped', thief: thief.kind, at: { ...at } });
      },
      options: (_state, thief) => [{ kind: 'swap', thief: thief.kind }],
      // Checking the fake against the piece; wired when the target's case is.
      challenge(state) {
        const c = fixtureOf(state, state.target.at!, 'case');
        return c ? challengeOn(state, 'fake', c) : null;
      },
    },
  ],
});

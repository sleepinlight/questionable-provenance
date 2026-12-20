// The getaway chase (SPEC.md 3.6). When the police arrive with the chase on,
// the core (policeArrive in step.ts) lists every thief close enough to run
// for the van and puts the heist in the getaway status. The only legal action
// is then the run, one thief at a time in the listed order. It opens the
// "Run for the van" mini-game with no retry (Challenge.once, which the core
// enforces): the action carries one fumble
// when the thief stumbled, and the police arrest them; otherwise they reach
// the van. The core then decides the heist (3.7).

import { hashValue } from '../rng.ts';
import { register } from '../registry.ts';
import { walk } from '../grid.ts';
import { MINIGAME_LEVEL } from '../tuning.ts';
import type { State, Thief, ThiefKind } from '../types.ts';
import { runToVan } from '../world.ts';

declare module '../types.ts' {
  interface EventKinds {
    /** A thief ran for the van in the getaway: made it, or was caught (an arrested event follows). */
    ran: { thief: ThiefKind; made: boolean };
  }
}

/** True if it is this thief's turn to run. */
const next = (state: State, thief: Thief): boolean => state.status === 'getaway' && state.runners?.[0] === thief.kind;

register({
  id: 'getaway',
  actions: [
    {
      kind: 'run',
      label: 'Run for the van',
      note: 'The police are here: sprint for the van, vaulting what is in the way. One try.',
      cost: 0,
      skill: false,
      getaway: true,
      check(state, _action, thief) {
        return next(state, thief) ? null : 'not their turn to run';
      },
      apply(ctx, action, thief) {
        const made = !action.fumbles;
        ctx.emit({ type: 'ran', thief: thief.kind, made });
        if (!made) {
          ctx.arrest(thief.kind, 'police');
          return;
        }
        const from = { ...thief.pos };
        const path = walk(from, runToVan(ctx.state, thief)!);
        thief.pos = { ...path.at(-1)! };
        ctx.emit({ type: 'moved', thief: thief.kind, from, path });
      },
      options(state, thief) {
        return next(state, thief) ? [{ kind: 'run', thief: thief.kind }] : [];
      },
      challenge(state, _action, thief) {
        return {
          game: 'run',
          level: MINIGAME_LEVEL,
          fixture: null,
          // The course depends on who runs from where, never on a roll: the same sprint is the same course.
          seed: hashValue([state.seed, 'run', thief.kind, thief.pos.x, thief.pos.y]),
          wired: false,
          forgiven: 0,
          note: 'One try: stumble and the police have them.',
          once: true,
        };
      },
    },
  ],
});

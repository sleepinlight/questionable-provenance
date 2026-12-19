// Electronic doors (3.1, section 5): powered doors that slide shut behind
// whoever passes, guards included, and block sight unless someone stands in
// them. A locked one blocks everyone. No pick or force opens it: the Hacker
// opens it from a terminal it is wired to, or locks an unlocked one, and it
// goes back as it was when she lets go (terminal.ts). A door never locks on
// whoever stands in it: they can always step out.
//
// Map characters: E locked electronic door, U unlocked electronic door.

import { register, fixture, type FixtureOf, type Mover } from '../registry.ts';
import type { Point, State } from '../types.ts';
import { guardAt, npcAt, thiefAt } from '../world.ts';
import { doorOpen } from './door.ts';
import { held, lapse, type Held } from './terminal.ts';

declare module '../types.ts' {
  interface FixtureKinds {
    edoor: Held & {
      /** Locked as it rests, when nobody holds it. */
      resting: boolean;
    };
  }
}

/** True while this electronic door is locked: as it rests, the other way round while the Hacker holds it. */
export function doorLocked(f: FixtureOf<'edoor'>): boolean {
  return f.resting !== held(f);
}

/** True if this mover is the one standing in the doorway at p. */
function standsIn(state: State, p: Point, mover: Mover): boolean {
  if (mover.type === 'thief') return thiefAt(state, p)?.kind === mover.kind;
  if (mover.type === 'guard') return guardAt(state, p)?.id === mover.id;
  return npcAt(state, p)?.id === mover.id;
}

register({
  id: 'electronic-door',
  fixtures: [
    fixture({
      kind: 'edoor',
      glyphs: {
        E: () => ({ resting: true, hacked: 0 }),
        U: () => ({ resting: false, hacked: 0 }),
      },
      glyph: (f) => (doorLocked(f) ? 'E' : 'e'),
      name: (f) => (doorLocked(f) ? 'locked electronic door' : 'electronic door'),
      blocksMove: (state, f, mover) => doorLocked(f) && !standsIn(state, f.pos, mover),
      blocksSight: (state, f) => !doorOpen(state, f.pos),
      peekable: true,
    }),
  ],
  // Runs before the guards walk: hooks run in mechanic id order and
  // "electronic-door" sorts before "guard", so renaming either changes this.
  securityPhase(ctx) {
    for (const f of ctx.state.fixtures) if (f.kind === 'edoor') lapse(ctx.state, f);
  },
});

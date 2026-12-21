// Windows (3.1, 3.4, section 5): an extra way in, set in an outside wall like
// a door. A shut window blocks movement and sight for everyone. Any thief next
// to one can break it: loud, so guards in earshot come to investigate (3.4),
// but a broken window is not evidence (Andy, #228). Once broken, anyone walks
// and sees through it, guards included, for the rest of the heist.
//
// Map character: W, a shut window.

import { adjacent } from '../grid.ts';
import { fixture, register } from '../registry.ts';
import { ACTION_AP, NOISE } from '../tuning.ts';
import type { Point, ThiefKind } from '../types.ts';
import { fixtureOf } from '../world.ts';

declare module '../types.ts' {
  interface FixtureKinds {
    window: { broken: boolean };
  }
  interface EventKinds {
    windowBroken: { thief: ThiefKind; at: Point };
  }
}

register({
  id: 'window',
  fixtures: [
    fixture({
      kind: 'window',
      glyphs: { W: () => ({ broken: false }) },
      glyph: (f) => (f.broken ? '_' : 'W'),
      name: (f) => (f.broken ? 'broken window' : 'window'),
      blocksMove: (_state, f) => !f.broken,
      blocksSight: (_state, f) => !f.broken,
    }),
  ],
  actions: [
    {
      kind: 'break',
      label: 'Break window',
      note: 'Smash a window to climb through. Loud: guards in earshot come to look.',
      noise: NOISE.window,
      needs: 'stand next to a shut window.',
      cost: ACTION_AP,
      skill: false,
      check(state, action, thief) {
        const w = action.at && fixtureOf(state, action.at, 'window');
        if (!w) return 'no window there';
        if (w.broken) return 'the window is already broken';
        if (!adjacent(w.pos, thief.pos)) return 'not next to the window';
        return null;
      },
      apply(ctx, action, thief) {
        const w = fixtureOf(ctx.state, action.at!, 'window')!;
        w.broken = true;
        ctx.emit({ type: 'windowBroken', thief: thief.kind, at: { ...w.pos } });
        ctx.noise({ at: { ...w.pos }, radius: NOISE.window, cause: 'window' });
      },
      options: (state, thief) =>
        state.fixtures
          .filter((f) => f.kind === 'window' && !f.broken && adjacent(f.pos, thief.pos))
          .map((f) => ({ kind: 'break', thief: thief.kind, at: { ...f.pos } })),
    },
  ],
});

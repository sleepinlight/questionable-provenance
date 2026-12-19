// Low room features (3.1): benches and display islands (low glass vitrines).
// Movers walk round them, but they do not block sight. An acrobatic thief
// (registry.ts) steps over a bench, never over glass: STEP_OVER says which
// looks she may cross. Not a section 5 obstacle: no evidence, no noise, no
// actions. Apart from STEP_OVER, the look only changes how the views draw it.
//
// Low cover (3.3): the tile directly behind a low feature, along a viewer's
// line, is hidden from viewers more than LOW_COVER_RANGE away. A thief
// standing on the feature itself is never hidden by it.
//
// Map characters: B bench, Q display island.

import { chebyshev, same } from '../grid.ts';
import { fixture, register, thiefDef } from '../registry.ts';
import { LOW_COVER_RANGE } from '../tuning.ts';

const LOOKS = { B: 'bench', Q: 'island' } as const;

type Look = (typeof LOOKS)[keyof typeof LOOKS];

/** What the player calls a low feature: its name in hints and its cover note. */
const name = (f: { look: Look }): string => (f.look === 'island' ? 'display island' : f.look);

/** Looks an acrobatic thief steps over (SPEC.md 3.1): a bench, never glass. */
const STEP_OVER: Record<Look, boolean> = { bench: true, island: false };

declare module '../types.ts' {
  interface FixtureKinds {
    low: { look: Look };
  }
}

register({
  id: 'low-feature',
  fixtures: [
    fixture({
      kind: 'low',
      glyphs: Object.fromEntries(Object.entries(LOOKS).map(([ch, look]) => [ch, () => ({ look })])),
      glyph: (f) => Object.entries(LOOKS).find(([, look]) => look === f.look)![0],
      name,
      terrain: true,
      blocksMove: (_s, f, mover) => !(STEP_OVER[f.look] && mover.type === 'thief' && thiefDef(mover.kind).acrobatic),
      coverNote: (f) => `hidden behind the ${name(f)}: too far to see over`,
      covers: (_state, f, from, to) => !same(f.pos, to) && chebyshev(from, to) > LOW_COVER_RANGE,
    }),
  ],
});

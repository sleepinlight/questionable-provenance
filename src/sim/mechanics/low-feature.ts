// Low room features (3.1): benches and display islands (low glass vitrines).
// Every mover walks round them, but they do not block sight. Not a section 5
// obstacle: no evidence, no noise, no actions. The look only changes how the
// views draw it.
//
// Low cover (3.3): the tile directly behind a low feature, along a viewer's
// line, is hidden from viewers more than LOW_COVER_RANGE away. A thief
// standing on the feature itself is never hidden by it.
//
// Map characters: B bench, Q display island.

import { chebyshev, same } from '../grid.ts';
import { fixture, register } from '../registry.ts';
import { LOW_COVER_RANGE } from '../tuning.ts';

const LOOKS = { B: 'bench', Q: 'island' } as const;

type Look = (typeof LOOKS)[keyof typeof LOOKS];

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
      blocksMove: () => true,
      covers: (_state, f, from, to) => !same(f.pos, to) && chebyshev(from, to) > LOW_COVER_RANGE,
    }),
  ],
});

// Low room features (3.1): benches and display islands (low glass vitrines).
// Every mover walks round them, but they do not block sight. Not a section 5
// obstacle: no evidence, no noise, no actions. The look only changes how the
// views draw it.
//
// Map characters: B bench, Q display island.

import { fixture, register } from '../registry.ts';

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
    }),
  ],
});

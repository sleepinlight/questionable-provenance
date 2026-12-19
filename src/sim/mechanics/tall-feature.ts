// Tall room features (3.1): columns, free-standing partitions and sculptures
// on plinths. Terrain inside the building, as hedges are outside: every mover
// walks round them, and nobody sees through them. Not a section 5 obstacle:
// no evidence, no noise, no actions. A partition or a large sculpture is one
// fixture per tile. The look only changes how the views draw it.
//
// Map characters: I column, H partition, P sculpture on a plinth.

import { fixture, register } from '../registry.ts';

const LOOKS = { I: 'column', H: 'partition', P: 'sculpture' } as const;

type Look = (typeof LOOKS)[keyof typeof LOOKS];

declare module '../types.ts' {
  interface FixtureKinds {
    tall: { look: Look };
  }
}

register({
  id: 'tall-feature',
  fixtures: [
    fixture({
      kind: 'tall',
      glyphs: Object.fromEntries(Object.entries(LOOKS).map(([ch, look]) => [ch, () => ({ look })])),
      glyph: (f) => Object.entries(LOOKS).find(([, look]) => look === f.look)![0],
      name: (f) => f.look,
      terrain: true,
      blocksMove: () => true,
      blocksSight: () => true,
    }),
  ],
});

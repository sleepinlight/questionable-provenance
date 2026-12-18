// Rope barriers (3.1): brass posts and velvet rope, laid in lines with gaps.
// Every mover walks round them; they do not block sight. Not a section 5
// obstacle: no evidence, no noise, no actions.
//
// Map character: ':' (one fixture per tile of rope).

import { fixture, register } from '../registry.ts';

declare module '../types.ts' {
  interface FixtureKinds {
    rope: {};
  }
}

register({
  id: 'rope',
  fixtures: [
    fixture({
      kind: 'rope',
      glyphs: { ':': () => ({}) },
      glyph: () => ':',
      blocksMove: () => true,
    }),
  ],
});

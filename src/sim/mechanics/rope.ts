// Rope barriers (3.1): brass posts and velvet rope, laid in lines with gaps.
// Movers walk round them, except an acrobatic thief (registry.ts), who steps
// over; they do not block sight. Not a section 5
// obstacle: no evidence, no noise, no actions.
//
// Map character: ':' (one fixture per tile of rope).

import { fixture, register, thiefDef } from '../registry.ts';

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
      name: () => 'rope barrier',
      terrain: true,
      blocksMove: (_s, _f, mover) => !(mover.type === 'thief' && thiefDef(mover.kind).acrobatic),
    }),
  ],
});

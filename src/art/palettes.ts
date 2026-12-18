// Hand-picked palettes. Each has a ground, a line colour that reads against
// it, and three saturated colours. Names feed the titles, so a piece called
// "Persimmon Interval" really does lead with persimmon.

export interface Swatch {
  readonly hex: string;
  readonly name: string;
}

export interface Palette {
  readonly ground: Swatch;
  readonly line: Swatch;
  readonly colours: readonly [Swatch, Swatch, Swatch];
}

const s = (hex: string, name: string): Swatch => ({ hex, name });

export const PALETTES: readonly Palette[] = [
  { ground: s('#efe8da', 'bone'), line: s('#26211f', 'lamp black'), colours: [s('#d9452b', 'vermilion'), s('#2a4fa8', 'cobalt'), s('#f0b323', 'cadmium')] },
  { ground: s('#e9e2d0', 'chalk'), line: s('#1f2a36', 'slate'), colours: [s('#1c8c8c', 'teal'), s('#ee6a4d', 'coral'), s('#d79a2b', 'ochre')] },
  { ground: s('#f3efe6', 'linen'), line: s('#2b2b2b', 'graphite'), colours: [s('#2f3d9e', 'ultramarine'), s('#e0607e', 'rose'), s('#7b8b3a', 'olive')] },
  { ground: s('#1d1b2e', 'aubergine'), line: s('#efe6d6', 'cream'), colours: [s('#f08a24', 'tangerine'), s('#f2a1b5', 'shell pink'), s('#2f9c7a', 'viridian')] },
  { ground: s('#d9d2c3', 'putty'), line: s('#2a2420', 'umber'), colours: [s('#8c1d2a', 'oxblood'), s('#d8a530', 'mustard'), s('#3c8f84', 'sea green')] },
  { ground: s('#0f3b3a', 'bottle green'), line: s('#f1e9d8', 'ivory'), colours: [s('#e9643a', 'persimmon'), s('#efd34a', 'lemon'), s('#8fc3d8', 'sky')] },
  { ground: s('#f1ebe0', 'parchment'), line: s('#1c2541', 'ink blue'), colours: [s('#c8382c', 'brick'), s('#2b6cb0', 'blue'), s('#3a7d44', 'green')] },
  { ground: s('#2a2d34', 'charcoal'), line: s('#e8e1d3', 'bone'), colours: [s('#e4b363', 'straw'), s('#c4505a', 'madder'), s('#5fa8a0', 'verdigris')] },
];

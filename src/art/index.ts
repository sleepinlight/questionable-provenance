// Generated artwork (SPEC.md section 8): a seed becomes an invented piece
// with an image drawn in code, a title, an artist, a year, a medium and a
// one-line catalogue note. The same seed always gives the same piece.

import { PALETTES, type Palette, type Swatch } from './palettes.ts';
import { int, makeRng, pick, shuffle } from './rng.ts';
import { STYLE_IDS, STYLES, type StyleId } from './styles.ts';
import { makeLabel } from './words.ts';

export type { StyleId } from './styles.ts';
export { addToCollection, loadCollection, provenance, type Acquisition } from './collection.ts';

export interface Artwork {
  readonly seed: string;
  readonly style: StyleId;
  /** Sculptures are the heavy targets of SPEC.md 3.8. */
  readonly kind: 'painting' | 'sculpture';
  readonly title: string;
  readonly artist: string;
  readonly year: number;
  readonly medium: string;
  readonly note: string;
  /** Width over height. */
  readonly aspect: number;
  readonly palette: Palette;
}

export function makeArtwork(seed: number | string): Artwork {
  const key = String(seed);
  const r = makeRng(`art:${key}`);
  const style = pick(r, STYLE_IDS);
  const spec = STYLES[style];
  // Fix the order of the colours once: styles paint colours[0] most
  // prominently and the label names it, so they always agree.
  const base = pick(r, PALETTES);
  const palette: Palette = { ...base, colours: shuffle(r, base.colours) as [Swatch, Swatch, Swatch] };
  const label = makeLabel(makeRng(`label:${key}`), style, palette);
  return {
    seed: key,
    style,
    kind: spec.kind,
    ...label,
    year: int(r, spec.years[0], spec.years[1]),
    medium: pick(r, spec.media),
    aspect: pick(r, spec.aspects),
    palette,
  };
}

/** Draws the piece to fill a width by height area of the context. */
export function drawArtwork(g: CanvasRenderingContext2D, art: Artwork, width: number, height: number): void {
  g.save();
  STYLES[art.style].draw(g, makeRng(`image:${art.seed}`), art.palette, width, height);
  g.restore();
}

/** A canvas showing the piece at the given CSS height, sharp on high-density screens. */
export function artworkCanvas(art: Artwork, cssHeight: number): HTMLCanvasElement {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(cssHeight * art.aspect * ratio);
  canvas.height = Math.round(cssHeight * ratio);
  canvas.style.width = `${Math.round(cssHeight * art.aspect)}px`;
  canvas.style.height = `${cssHeight}px`;
  const g = canvas.getContext('2d');
  if (g) drawArtwork(g, art, canvas.width, canvas.height);
  return canvas;
}

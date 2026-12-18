// Generated paintings for the paper model: a canvas texture drawn by the
// artwork generator, in a dark frame. Hung on gallery walls (scenery.ts) and
// on both faces of a full-height partition (fixtures/tall-feature.ts).

import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { drawArtwork, makeArtwork, type Artwork } from '../art/index.ts';
import { lambert, unitBox } from './mesh.ts';
import { COLOURS, SIZE } from './theme.ts';

/** A piece of art as a canvas texture, drawn by the artwork generator. */
function artTexture(art: Artwork, px: number): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.height = px;
  canvas.width = Math.round(px * art.aspect);
  const g = canvas.getContext('2d');
  if (g) drawArtwork(g, art, canvas.width, canvas.height);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** The first painting (not sculpture) from a seed. */
export function paintingFor(seed: string): Artwork {
  for (let i = 0; i < 8; i++) {
    const art = makeArtwork(i ? `${seed}:${i}` : seed);
    if (art.kind === 'painting') return art;
  }
  return makeArtwork(seed);
}

/** A framed painting facing +z, its centre at the origin, at most w by h tiles. */
export function framedPainting(art: Artwork, maxW: number, maxH: number, textures: CanvasTexture[]): Group {
  const h = Math.min(maxH, maxW / art.aspect), w = h * art.aspect;
  const g = new Group();
  const frame = new Mesh(unitBox, lambert(COLOURS.dark));
  frame.scale.set(w + 0.05, h + 0.05, 0.025);
  frame.position.y = -(h + 0.05) / 2;
  const texture = artTexture(art, SIZE.paintingPx);
  textures.push(texture);
  const canvas = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map: texture, toneMapped: false }));
  canvas.position.z = 0.014;
  g.add(frame, canvas);
  return g;
}

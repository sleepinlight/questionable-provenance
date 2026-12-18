// Shared geometry and materials for the paper model: one flat-shaded
// material per colour and one unit box scaled per use, so a full museum stays
// cheap to draw. Used by scenery.ts and every fixture look in fixtures/.

import { BoxGeometry, Mesh, MeshLambertMaterial, type Material } from 'three';
import type { Box } from './layout.ts';
import { COLOURS } from './theme.ts';

const lambertCache = new Map<string, MeshLambertMaterial>();
/** One flat-shaded material per colour, shared by everything in the model. */
export function lambert(colour: string): MeshLambertMaterial {
  let m = lambertCache.get(colour);
  if (!m) {
    m = new MeshLambertMaterial({ color: colour, flatShading: true });
    lambertCache.set(colour, m);
  }
  return m;
}

/** A unit box with its base at y = 0, scaled per use. */
export const unitBox = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
export const glassMaterial = new MeshLambertMaterial({ color: COLOURS.glass, transparent: true, opacity: 0.22, depthWrite: false });

export function boxMesh(b: Box, material: Material, y0 = 0): Mesh {
  const m = new Mesh(unitBox, material);
  m.position.set((b.x0 + b.x1) / 2, y0, (b.z0 + b.z1) / 2);
  m.scale.set(b.x1 - b.x0, b.h, b.z1 - b.z0);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

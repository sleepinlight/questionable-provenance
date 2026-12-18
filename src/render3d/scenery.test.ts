// Geometry shared by every fixture model (a column's shaft, a sculpture's
// shapes) lives as long as the module: disposing one view must not dispose
// it, or the next view (another screen, #11) draws with a disposed geometry.
// three.js re-uploads a disposed geometry silently, so the check is the
// dispose event itself, not whether the model still draws.

import type { BufferGeometry, Material, Object3D } from 'three';
import { Mesh, MeshBasicMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { parseMuseum } from '../sim/index.ts';
import { buildLayout } from './layout.ts';
import { Scenery } from './scenery.ts';

// A full-height 2 by 2 sculpture in the north-west corner and a column behind
// it, so both the shaft and a sculpture shape are built.
const CORNER = `
name Corner Annexe
target light A | B | 1 | C.
room a Hall
---
==========
=VV=======
,,,,,,,,,,
,####+###,
,#PPaaIa#,
,#PPaaaa#,
,#IaaaaT#,
,########,
`;

// Paintings draw on a canvas; a canvas with no 2D context leaves them blank.
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => null }) });

/** A scenery with every fixture known, and the geometries its fixture models use. */
function build(): { scenery: Scenery; geometries: Set<BufferGeometry> } {
  const museum = parseMuseum('corner', CORNER);
  const scenery = new Scenery(buildLayout(museum.map), () => {});
  const before = new Set<Object3D>(scenery.root.children);
  scenery.update(museum.fixtures, new Set(), { at: museum.targetAt, holder: null }, null);
  const geometries = new Set<BufferGeometry>();
  for (const o of scenery.root.children) {
    if (before.has(o)) continue;
    o.traverse((m) => m instanceof Mesh && geometries.add(m.geometry));
  }
  return { scenery, geometries };
}

describe('scenery', () => {
  it('leaves geometry shared between views undisposed when one view is disposed', () => {
    const a = build();
    const b = build();
    const shared = [...a.geometries].filter((g) => b.geometries.has(g));
    // The column's shaft and the sculpture's shape are among them.
    expect(shared.map((g) => g.type)).toEqual(expect.arrayContaining(['CylinderGeometry']));
    expect(shared.some((g) => ['TorusGeometry', 'ConeGeometry', 'OctahedronGeometry'].includes(g.type))).toBe(true);
    const disposed: string[] = [];
    for (const g of shared) g.addEventListener('dispose', () => disposed.push(g.type));
    a.scenery.dispose();
    const c = build();
    expect(disposed).toEqual([]);
    expect(shared.filter((g) => c.geometries.has(g))).toEqual(shared);
    b.scenery.dispose();
    c.scenery.dispose();
  });

  it('leaves a laser beam in another view undisposed when one view is disposed', () => {
    const text = CORNER.replace('room a Hall', 'room a Hall\nlaser lit 2 1 4,6 5,6');
    const beams = () => {
      const museum = parseMuseum('corner', text);
      const scenery = new Scenery(buildLayout(museum.map), () => {});
      scenery.update(museum.fixtures, new Set(), { at: museum.targetAt, holder: null }, null);
      const out: Material[] = [];
      scenery.root.traverse((m) => m instanceof Mesh && m.material instanceof MeshBasicMaterial && out.push(m.material));
      return { scenery, out };
    };
    const a = beams();
    const b = beams();
    expect(b.out.length).toBeGreaterThan(0);
    const disposed: Material[] = [];
    for (const m of b.out) m.addEventListener('dispose', () => disposed.push(m));
    a.scenery.dispose();
    expect(disposed).toEqual([]);
    b.scenery.dispose();
  });
});

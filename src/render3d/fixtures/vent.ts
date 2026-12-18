// Vent openings: a dark grille flush with the floor with slats across it; a
// slatted square on the sheet.

import { Group } from 'three';
import { boxMesh, lambert } from '../mesh.ts';
import { COLOURS, FIXTURE } from '../theme.ts';
import { look } from './look.ts';

look({
  kind: 'vent',
  build(f) {
    const v = FIXTURE.vent;
    const cx = f.pos.x + 0.5, cz = f.pos.y + 0.5, w = v.w / 2;
    const group = new Group();
    group.add(boxMesh({ x0: cx - w, x1: cx + w, z0: cz - w, z1: cz + w, h: v.h }, lambert(COLOURS.dark)));
    for (let i = 0; i < v.slats; i++) {
      const z = cz - w + ((i + 0.5) * v.w) / v.slats;
      group.add(boxMesh({ x0: cx - w, x1: cx + w, z0: z - 0.02, z1: z + 0.02, h: v.h * 1.5 }, lambert(COLOURS.metal)));
    }
    return { object: group, owners: [], update() {} };
  },
  sheet(g, f, { X, Z, P, ink }) {
    const v = FIXTURE.vent;
    const x0 = X(f.pos.x + 0.5 - v.w / 2), z0 = Z(f.pos.y + 0.5 - v.w / 2), s = P * v.w;
    g.strokeStyle = ink(0.8);
    g.lineWidth = 1;
    g.strokeRect(x0, z0, s, s);
    g.beginPath();
    for (let i = 1; i < v.slats; i++) { g.moveTo(x0, z0 + (s * i) / v.slats); g.lineTo(x0 + s, z0 + (s * i) / v.slats); }
    g.stroke();
  },
});

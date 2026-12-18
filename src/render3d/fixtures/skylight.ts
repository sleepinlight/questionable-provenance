// Climb points and skylights: a ladder of rope-coloured rails and rungs at
// the climb point, and a brass frame round a glass pane over the tile below
// the skylight. On the sheet, a ladder mark and a crossed square.

import { Group } from 'three';
import { boxMesh, glassMaterial, lambert } from '../mesh.ts';
import { COLOURS, FIXTURE } from '../theme.ts';
import { look } from './look.ts';

look({
  kind: 'climb',
  build(f) {
    const c = FIXTURE.climb;
    const cx = f.pos.x + 0.5, cz = f.pos.y + 0.5, w = c.w / 2;
    const group = new Group();
    const rope = lambert(COLOURS.rope);
    for (const x of [cx - w, cx + w - c.rail]) group.add(boxMesh({ x0: x, x1: x + c.rail, z0: cz - c.rail / 2, z1: cz + c.rail / 2, h: c.h }, rope));
    for (let i = 1; i <= c.rungs; i++) {
      group.add(boxMesh({ x0: cx - w, x1: cx + w, z0: cz - c.rail / 2, z1: cz + c.rail / 2, h: c.rail }, rope, (c.h * i) / (c.rungs + 1)));
    }
    return { object: group, owners: [], update() {} };
  },
  sheet(g, f, { X, Z, ink }) {
    const c = FIXTURE.climb;
    const x0 = X(f.pos.x + 0.5 - c.w / 2), x1 = X(f.pos.x + 0.5 + c.w / 2);
    g.strokeStyle = ink(0.85);
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x0, Z(f.pos.y + 0.1)); g.lineTo(x0, Z(f.pos.y + 0.9));
    g.moveTo(x1, Z(f.pos.y + 0.1)); g.lineTo(x1, Z(f.pos.y + 0.9));
    for (let i = 1; i <= 3; i++) { const z = Z(f.pos.y + 0.1 + (0.8 * i) / 4); g.moveTo(x0, z); g.lineTo(x1, z); }
    g.stroke();
  },
});

look({
  kind: 'skylight',
  build(f) {
    const s = FIXTURE.skylight;
    const cx = f.pos.x + 0.5, cz = f.pos.y + 0.5, w = s.w / 2, t = s.frame;
    const group = new Group();
    const brass = lambert(COLOURS.brass);
    group.add(boxMesh({ x0: cx - w, x1: cx + w, z0: cz - w, z1: cz - w + t, h: s.h }, brass));
    group.add(boxMesh({ x0: cx - w, x1: cx + w, z0: cz + w - t, z1: cz + w, h: s.h }, brass));
    group.add(boxMesh({ x0: cx - w, x1: cx - w + t, z0: cz - w, z1: cz + w, h: s.h }, brass));
    group.add(boxMesh({ x0: cx + w - t, x1: cx + w, z0: cz - w, z1: cz + w, h: s.h }, brass));
    const pane = boxMesh({ x0: cx - w + t, x1: cx + w - t, z0: cz - w + t, z1: cz + w - t, h: s.h / 2 }, glassMaterial);
    pane.castShadow = false;
    group.add(pane);
    return { object: group, owners: [], update() {} };
  },
  sheet(g, f, { X, Z, ink }) {
    const s = FIXTURE.skylight;
    const x0 = X(f.pos.x + 0.5 - s.w / 2), x1 = X(f.pos.x + 0.5 + s.w / 2);
    const z0 = Z(f.pos.y + 0.5 - s.w / 2), z1 = Z(f.pos.y + 0.5 + s.w / 2);
    g.strokeStyle = ink(0.85);
    g.lineWidth = 1;
    g.strokeRect(x0, z0, x1 - x0, z1 - z0);
    g.beginPath();
    g.moveTo(x0, z0); g.lineTo(x1, z1); g.moveTo(x1, z0); g.lineTo(x0, z1);
    g.stroke();
  },
});

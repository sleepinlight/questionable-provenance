// Terminals: a desk with a screen; the security room's desk carries a bank of
// three. On the sheet: the desk outline and the wiring, a dashed line from the
// terminal to every device wired to it that the crew knows of, so the plan
// shows which terminal works which camera or door (#7).

import { Group } from 'three';
import { boxMesh, lambert } from '../mesh.ts';
import { COLOURS, FIXTURE } from '../theme.ts';
import { look } from './look.ts';

look({
  kind: 'terminal',
  build(f) {
    const t = FIXTURE.terminal;
    const cx = f.pos.x + 0.5, cz = f.pos.y + 0.5;
    const group = new Group();
    group.add(boxMesh({ x0: cx - t.w / 2, x1: cx + t.w / 2, z0: cz - t.d / 2, z1: cz + t.d / 2, h: t.h }, lambert(COLOURS.prop)));
    const screens = f.security ? [-t.screen, 0, t.screen] : [0];
    for (const dx of screens) {
      const x = cx + dx;
      group.add(boxMesh({ x0: x - t.screen / 2 + 0.01, x1: x + t.screen / 2 - 0.01, z0: cz - t.depth, z1: cz, h: t.screenH }, lambert(COLOURS.screen), t.h));
    }
    return { object: group, owners: [], update() {} };
  },
  sheet(g, f, { X, Z, P, ink, fixtures }) {
    const t = FIXTURE.terminal;
    const cx = X(f.pos.x + 0.5), cz = Z(f.pos.y + 0.5);
    g.strokeStyle = ink(0.75);
    g.lineWidth = 1.5;
    g.setLineDash([P * 0.12, P * 0.08]);
    for (const p of f.wired) {
      if (!fixtures.some((o) => o.pos.x === p.x && o.pos.y === p.y)) continue;
      g.beginPath();
      g.moveTo(cx, cz);
      g.lineTo(X(p.x + 0.5), Z(p.y + 0.5));
      g.stroke();
    }
    g.setLineDash([]);
    g.fillStyle = ink(0.9);
    g.fillRect(cx - (P * t.w) / 2, cz - (P * t.d) / 2, P * t.w, P * t.d);
    if (f.security) {
      g.fillStyle = ink(0.2);
      for (const dx of [-1, 0, 1]) g.fillRect(cx + dx * P * t.screen - P * 0.07, cz - P * 0.1, P * 0.14, P * 0.12);
    }
  },
});

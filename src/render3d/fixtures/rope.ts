// Rope barriers: a brass post on each tile, velvet rope hung to each joined
// neighbour, as round the display case. Low, so they never hide a tile. They
// rise with their room's walls.

import { Group } from 'three';
import { joins } from '../../look/index.ts';
import { ropeBoxes } from '../layout.ts';
import { boxMesh, lambert } from '../mesh.ts';
import { COLOURS, FEATURE } from '../theme.ts';
import { look } from './look.ts';

look({
  kind: 'rope',
  build(f, { map }) {
    const room = map.roomOf[f.pos.y * map.width + f.pos.x] ?? -1;
    const group = new Group();
    let drawn = '';
    return {
      object: group,
      owners: room >= 0 ? [room] : [],
      update(f, _occupied, known) {
        const j = joins(known, f);
        const key = `${j.n}${j.e}${j.s}${j.w}`;
        if (key === drawn) return;
        drawn = key;
        group.clear();
        const { post, ropes } = ropeBoxes(f.pos, j);
        group.add(boxMesh(post, lambert(COLOURS.brass)));
        const { at, thick } = FEATURE.rope;
        for (const r of ropes) group.add(boxMesh({ ...r, h: thick }, lambert(COLOURS.velvet), at));
      },
    };
  },
  // A dashed line between posts on the floor plan.
  sheet(g, f, { X, Z, P, ink, known }) {
    const { post, ropes } = ropeBoxes(f.pos, joins(known, f));
    g.strokeStyle = ink(0.75);
    g.fillStyle = ink(0.9);
    g.lineWidth = 1.5;
    g.setLineDash([3, 3]);
    g.beginPath();
    for (const r of ropes) {
      const horizontal = r.x1 - r.x0 > r.z1 - r.z0;
      const mid = horizontal ? Z((r.z0 + r.z1) / 2) : X((r.x0 + r.x1) / 2);
      if (horizontal) (g.moveTo(X(r.x0), mid), g.lineTo(X(r.x1), mid));
      else (g.moveTo(mid, Z(r.z0)), g.lineTo(mid, Z(r.z1)));
    }
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    g.arc(X((post.x0 + post.x1) / 2), Z((post.z0 + post.z1) / 2), P * 0.07, 0, Math.PI * 2);
    g.fill();
  },
});

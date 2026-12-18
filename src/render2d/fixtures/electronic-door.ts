// Electronic doors: a double line across the opening, solid with a dot when
// locked; dashed while someone stands in it.

import { ink, PALETTE } from '../../look/index.ts';
import { doorLocked } from '../../sim/index.ts';
import { look } from './look.ts';

look({
  kind: 'edoor',
  draw(g, f, { px, py, ts, view, occupied }) {
    const { map } = view;
    const wallAt = (x: number, y: number) => y >= 0 && y < map.height && map.terrain[y * map.width + x] === 'wall';
    const vertical = wallAt(f.pos.x, f.pos.y - 1) && wallAt(f.pos.x, f.pos.y + 1);
    g.fillStyle = PALETTE.seen;
    g.fillRect(px, py, ts, ts);
    g.strokeStyle = ink(0.9);
    g.lineWidth = 2;
    if (occupied) g.setLineDash([3, 3]);
    g.beginPath();
    for (const o of [0.38, 0.62]) {
      if (vertical) {
        g.moveTo(px + ts * o, py + 2);
        g.lineTo(px + ts * o, py + ts - 2);
      } else {
        g.moveTo(px + 2, py + ts * o);
        g.lineTo(px + ts - 2, py + ts * o);
      }
    }
    g.stroke();
    g.setLineDash([]);
    if (doorLocked(f) && !occupied) {
      g.fillStyle = ink(0.95);
      g.fillRect(px + ts * 0.4, py + ts * 0.4, ts * 0.2, ts * 0.2);
    }
  },
});

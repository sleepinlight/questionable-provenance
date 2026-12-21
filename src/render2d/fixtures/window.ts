// Windows: three thin lines along the wall line, the plan symbol for a
// window, with a crack across them once broken.

import { ink, PALETTE } from '../../look/index.ts';
import { look } from './look.ts';

look({
  kind: 'window',
  draw(g, f, { px, py, ts, view }) {
    const { map } = view;
    const wallAt = (x: number, y: number) => y >= 0 && y < map.height && map.terrain[y * map.width + x] === 'wall';
    const vertical = wallAt(f.pos.x, f.pos.y - 1) && wallAt(f.pos.x, f.pos.y + 1);
    g.fillStyle = PALETTE.seen;
    g.fillRect(px, py, ts, ts);
    g.strokeStyle = ink(f.broken ? 0.4 : 0.9);
    g.lineWidth = 1;
    g.beginPath();
    for (const o of [0.3, 0.5, 0.7]) {
      if (vertical) { g.moveTo(px + ts * o, py + 2); g.lineTo(px + ts * o, py + ts - 2); }
      else { g.moveTo(px + 2, py + ts * o); g.lineTo(px + ts - 2, py + ts * o); }
    }
    g.stroke();
    if (f.broken) {
      g.strokeStyle = PALETTE.note;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(px + ts * 0.35, py + ts * 0.2);
      g.lineTo(px + ts * 0.6, py + ts * 0.45);
      g.lineTo(px + ts * 0.4, py + ts * 0.6);
      g.lineTo(px + ts * 0.65, py + ts * 0.8);
      g.stroke();
    }
  },
});

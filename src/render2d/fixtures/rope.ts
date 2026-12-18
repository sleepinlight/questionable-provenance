// Rope barriers: a post in the middle of the tile and a dashed rope to each
// joined neighbour, so a ring reads as one line with its gaps open.

import { ink, joins } from '../../look/index.ts';
import { look } from './look.ts';

look({
  kind: 'rope',
  draw(g, f, { px, py, ts, view }) {
    const j = joins(view.fixtures, f);
    const cx = px + ts / 2, cy = py + ts / 2;
    g.strokeStyle = ink(0.8);
    g.lineWidth = 2;
    g.setLineDash([4, 3]);
    g.beginPath();
    if (j.n) (g.moveTo(cx, cy), g.lineTo(cx, py));
    if (j.s) (g.moveTo(cx, cy), g.lineTo(cx, py + ts));
    if (j.w) (g.moveTo(cx, cy), g.lineTo(px, cy));
    if (j.e) (g.moveTo(cx, cy), g.lineTo(px + ts, cy));
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = ink(0.95);
    g.beginPath();
    g.arc(cx, cy, ts * 0.09, 0, Math.PI * 2);
    g.fill();
  },
});

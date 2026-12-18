// Climb points and skylights: a ladder at the climb point, a crossed square
// under the skylight.

import { ink } from '../../look/index.ts';
import { look } from './look.ts';

look({
  kind: 'climb',
  draw(g, _f, { px, py, ts }) {
    g.strokeStyle = ink(0.9);
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(px + ts * 0.3, py + 3); g.lineTo(px + ts * 0.3, py + ts - 3);
    g.moveTo(px + ts * 0.7, py + 3); g.lineTo(px + ts * 0.7, py + ts - 3);
    for (let i = 1; i <= 3; i++) { g.moveTo(px + ts * 0.3, py + (ts * i) / 4); g.lineTo(px + ts * 0.7, py + (ts * i) / 4); }
    g.stroke();
  },
});

look({
  kind: 'skylight',
  draw(g, _f, { px, py, ts }) {
    g.strokeStyle = ink(0.8);
    g.lineWidth = 1;
    g.strokeRect(px + 3, py + 3, ts - 6, ts - 6);
    g.beginPath();
    g.moveTo(px + 3, py + 3); g.lineTo(px + ts - 3, py + ts - 3);
    g.moveTo(px + ts - 3, py + 3); g.lineTo(px + 3, py + ts - 3);
    g.stroke();
  },
});

// Vent openings: a slatted square.

import { ink } from '../../look/index.ts';
import { look } from './look.ts';

look({
  kind: 'vent',
  draw(g, _f, { px, py, ts }) {
    g.strokeStyle = ink(0.8);
    g.lineWidth = 1;
    g.strokeRect(px + 4, py + 4, ts - 8, ts - 8);
    g.beginPath();
    for (let i = 1; i < 4; i++) { g.moveTo(px + 4, py + 4 + ((ts - 8) * i) / 4); g.lineTo(px + ts - 4, py + 4 + ((ts - 8) * i) / 4); }
    g.stroke();
  },
});

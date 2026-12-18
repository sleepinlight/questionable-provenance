// Display cases: a box, dashed once open, crossed in amber once smashed.

import { ink, PALETTE } from '../../ui/palette.ts';
import { look } from './look.ts';

look({
  kind: 'case',
  draw(g, f, { px, py, ts }) {
    g.strokeStyle = ink(0.9);
    g.lineWidth = 2;
    if (f.open || f.smashed) g.setLineDash([4, 3]);
    g.strokeRect(px + 3, py + 3, ts - 6, ts - 6);
    g.setLineDash([]);
    if (f.smashed) {
      g.strokeStyle = PALETTE.note;
      g.beginPath();
      g.moveTo(px + 4, py + 4);
      g.lineTo(px + ts - 4, py + ts - 4);
      g.moveTo(px + ts - 4, py + 4);
      g.lineTo(px + 4, py + ts - 4);
      g.stroke();
    }
  },
});

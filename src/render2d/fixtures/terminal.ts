// Terminals: a desk with a screen (three for the security room), and a dashed
// wire to every known device wired to it.

import { ink, PALETTE } from '../../look/index.ts';
import { look } from './look.ts';

look({
  kind: 'terminal',
  draw(g, f, { px, py, ts, view }) {
    const cx = px + ts / 2, cy = py + ts / 2;
    g.strokeStyle = ink(0.6);
    g.lineWidth = 1;
    g.setLineDash([4, 3]);
    for (const p of f.wired) {
      if (!view.fixtures.some((o) => o.pos.x === p.x && o.pos.y === p.y)) continue;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + (p.x - f.pos.x) * ts, cy + (p.y - f.pos.y) * ts);
      g.stroke();
    }
    g.setLineDash([]);
    g.fillStyle = ink(0.9);
    g.fillRect(px + 3, py + ts * 0.3, ts - 6, ts * 0.4);
    g.fillStyle = PALETTE.sheet;
    const n = f.security ? 3 : 1;
    const w = (ts - 10) / n;
    for (let i = 0; i < n; i++) g.fillRect(px + 5 + i * w + 1, py + ts * 0.36, w - 2, ts * 0.2);
  },
});

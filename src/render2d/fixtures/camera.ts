// Cameras: a dot with a tick toward each facing it sweeps between, the
// current facing in ink; dashed while looped.

import { ink, PALETTE } from '../../look/index.ts';
import { look } from './look.ts';

const STEP = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] } as const;

look({
  kind: 'camera',
  draw(g, f, { px, py, ts }) {
    const cx = px + ts / 2, cy = py + ts / 2;
    g.lineWidth = 2;
    if (f.hacked > 0) g.setLineDash([2, 2]);
    for (const d of f.sweep) {
      g.strokeStyle = d === f.facing ? ink(0.95) : ink(0.4);
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + STEP[d][0] * ts * 0.45, cy + STEP[d][1] * ts * 0.45);
      g.stroke();
    }
    g.setLineDash([]);
    g.fillStyle = f.hacked > 0 ? PALETTE.sheet : ink(0.95);
    g.strokeStyle = ink(0.95);
    g.beginPath();
    g.arc(cx, cy, ts * 0.16, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  },
});

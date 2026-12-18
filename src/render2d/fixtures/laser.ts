// Laser lines: a red beam, dashed ink while dark, with one pip per turn left
// in its phase (red while lit, ink while dark), so the cycle reads at a glance.

import { ink, PALETTE } from '../../look/index.ts';
import { laserCut, laserLive } from '../../sim/index.ts';
import { look } from './look.ts';

look({
  kind: 'laser',
  draw(g, f, { px, py, ts }) {
    const live = laserLive(f);
    const vertical = f.axis === 'y';
    g.strokeStyle = live ? PALETTE.alarm : ink(0.35);
    g.lineWidth = live ? 2 : 1;
    if (!live) g.setLineDash([3, 3]);
    g.beginPath();
    if (vertical) { g.moveTo(px + ts / 2, py); g.lineTo(px + ts / 2, py + ts); }
    else { g.moveTo(px, py + ts / 2); g.lineTo(px + ts, py + ts / 2); }
    g.stroke();
    g.setLineDash([]);
    if (laserCut(f)) return;
    g.fillStyle = f.lit ? PALETTE.alarm : ink(0.9);
    const pip = Math.max(2, ts * 0.1);
    for (let i = 0; i < Math.min(f.left, 6); i++) g.fillRect(px + 3 + i * (pip + 2), py + ts - pip - 3, pip, pip);
  },
});

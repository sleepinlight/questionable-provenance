// Doors: the leaf across the gap in the wall line, a padlock when locked, a
// crack when forced, and a dashed outline while it stands open or someone holds it open.

import { ink, PALETTE } from '../../look/index.ts';
import { look } from './look.ts';

look({
  kind: 'door',
  draw(g, f, { px, py, ts, view, occupied }) {
    // Doors sit in a wall line; draw the leaf along it, across the gap. A
    // door with wall above and below is in a vertical wall.
    const { map } = view;
    const wallAt = (x: number, y: number) => y >= 0 && y < map.height && map.terrain[y * map.width + x] === 'wall';
    const vertical = wallAt(f.pos.x, f.pos.y - 1) && wallAt(f.pos.x, f.pos.y + 1);
    g.fillStyle = PALETTE.seen;
    g.fillRect(px, py, ts, ts);
    if (occupied || f.open) {
      g.strokeStyle = ink(0.6);
      g.setLineDash([3, 3]);
      g.lineWidth = 1;
      g.strokeRect(px + 2, py + 2, ts - 4, ts - 4);
      g.setLineDash([]);
      return;
    }
    g.fillStyle = f.forced ? PALETTE.note : ink(0.9);
    if (vertical) g.fillRect(px + ts * 0.38, py + 2, ts * 0.24, ts - 4);
    else g.fillRect(px + 2, py + ts * 0.38, ts - 4, ts * 0.24);
    if (f.locked) {
      // A padlock: body and shackle.
      g.fillStyle = PALETTE.sheet;
      g.fillRect(px + ts * 0.36, py + ts * 0.42, ts * 0.28, ts * 0.2);
      g.strokeStyle = PALETTE.sheet;
      g.lineWidth = Math.max(1.5, ts * 0.05);
      g.beginPath();
      g.arc(px + ts / 2, py + ts * 0.42, ts * 0.09, Math.PI, 0);
      g.stroke();
    }
    if (f.forced) {
      // A crack across the leaf.
      g.strokeStyle = PALETTE.sheet;
      g.lineWidth = 2;
      g.beginPath();
      if (vertical) {
        g.moveTo(px + ts * 0.34, py + ts * 0.45);
        g.lineTo(px + ts * 0.66, py + ts * 0.55);
      } else {
        g.moveTo(px + ts * 0.45, py + ts * 0.34);
        g.lineTo(px + ts * 0.55, py + ts * 0.66);
      }
      g.stroke();
    }
  },
  // The forecast runs the security phase without the crew, so a door a
  // thief holds open is forecast shut: tiles seen through it are missing.
  forecastNote: (f, view) =>
    view.crew.some((t) => t.pos.x === f.pos.x && t.pos.y === f.pos.y) ? ['HELD OPEN: FORECAST', 'TREATS IT AS SHUT'] : null,
});

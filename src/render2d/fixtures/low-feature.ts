// Low room features, outlined because they block the way but not the view: a
// bench as a narrow box along its run, a display island as a box with the
// glass marked inside. Neighbouring tiles of the same look join into one.

import { ink, joins } from '../../look/index.ts';
import { look } from './look.ts';

look({
  kind: 'low',
  draw(g, f, { px, py, ts, view }) {
    const j = joins(view.fixtures, f);
    const m = ts * 0.14;
    let x0 = j.w ? 0 : m, y0 = j.n ? 0 : m, x1 = j.e ? ts : ts - m, y1 = j.s ? ts : ts - m;
    if (f.look === 'bench') {
      // Narrow across the run: a bench alone runs east to west.
      const d = ts * 0.2;
      if (j.n || j.s) (x0 = ts / 2 - d, x1 = ts / 2 + d);
      else (y0 = ts / 2 - d, y1 = ts / 2 + d);
    }
    g.strokeStyle = ink(0.85);
    g.lineWidth = 2;
    g.strokeRect(px + x0 + 1, py + y0 + 1, x1 - x0 - 2, y1 - y0 - 2);
    if (f.look === 'island') {
      g.lineWidth = 1;
      g.strokeStyle = ink(0.45);
      g.strokeRect(px + x0 + 5, py + y0 + 5, x1 - x0 - 10, y1 - y0 - 10);
    }
  },
});

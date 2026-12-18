// Tall room features, solid because they block sight: a column as a disc, a
// partition as a thick bar joined to its neighbours, a sculpture as its filled
// plinth, joined into one block.

import { ink, joins } from '../../look/index.ts';
import { look } from './look.ts';

look({
  kind: 'tall',
  draw(g, f, { px, py, ts, view }) {
    const j = joins(view.fixtures, f);
    const c = ts / 2, m = ts * 0.14;
    g.fillStyle = ink(0.9);
    switch (f.look) {
      case 'column':
        g.beginPath();
        g.arc(px + c, py + c, ts * 0.3, 0, Math.PI * 2);
        g.fill();
        break;
      case 'partition': {
        // An arm from the centre to each joined side, or a short bar alone.
        const t = ts * 0.22;
        const ns = j.n || j.s, ew = j.e || j.w || !ns;
        if (ns) g.fillRect(px + c - t / 2, py + (j.n ? 0 : ew ? c - t / 2 : m), t, (j.s ? ts : ew ? c + t / 2 : ts - m) - (j.n ? 0 : ew ? c - t / 2 : m));
        if (ew) g.fillRect(px + (j.w ? 0 : ns ? c - t / 2 : m), py + c - t / 2, (j.e ? ts : ns ? c + t / 2 : ts - m) - (j.w ? 0 : ns ? c - t / 2 : m), t);
        break;
      }
      case 'sculpture': {
        const x0 = j.w ? 0 : m, y0 = j.n ? 0 : m, x1 = j.e ? ts : ts - m, y1 = j.s ? ts : ts - m;
        g.fillRect(px + x0, py + y0, x1 - x0, y1 - y0);
        break;
      }
    }
  },
});

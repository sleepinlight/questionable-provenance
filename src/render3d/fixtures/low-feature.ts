// Low room features: a bench and a display island (a low glass vitrine). They
// leave sight open and stay under a wall stub's height, so they never hide a
// tile. Neighbouring tiles of the same look join into one long bench or one
// vitrine. They rise with their room's walls.

import { Group } from 'three';
import { joins, type Joins } from '../../look/index.ts';
import type { Fixture } from '../../sim/index.ts';
import { featureBody, type Box } from '../layout.ts';
import { boxMesh, glassMaterial, lambert } from '../mesh.ts';
import { COLOURS, FEATURE } from '../theme.ts';
import { look } from './look.ts';

type Low = Extract<Fixture, { kind: 'low' }>;

/** A bench's seat: along its joined neighbours (east to west alone), narrower across. */
function seat(f: Low, j: Joins): Box {
  const b = featureBody(f.pos, j, FEATURE.low);
  const d = FEATURE.bench.depth / 2, cx = f.pos.x + 0.5, cz = f.pos.y + 0.5;
  return j.n || j.s ? { ...b, x0: cx - d, x1: cx + d } : { ...b, z0: cz - d, z1: cz + d };
}

look({
  kind: 'low',
  build(f, { map }) {
    const room = map.roomOf[f.pos.y * map.width + f.pos.x] ?? -1;
    const group = new Group();
    let drawn = '';
    const draw = (f: Low, j: Joins) => {
      group.clear();
      const top = FEATURE.low;
      switch (f.look) {
        case 'bench': {
          const s = seat(f, j), t = FEATURE.bench.seat;
          group.add(boxMesh({ ...s, h: t }, lambert(COLOURS.prop), top - t));
          // Legs at the bench's free ends.
          const along = j.n || j.s;
          const leg = (a: number, b: number): Box => (along ? { ...s, z0: a, z1: b, h: top - t } : { ...s, x0: a, x1: b, h: top - t });
          const [lo, hi] = along ? [s.z0, s.z1] : [s.x0, s.x1];
          const w = 0.05;
          if (!(along ? j.n : j.w)) group.add(boxMesh(leg(lo, lo + w), lambert(COLOURS.dark)));
          if (!(along ? j.s : j.e)) group.add(boxMesh(leg(hi - w, hi), lambert(COLOURS.dark)));
          break;
        }
        case 'island': {
          const b = featureBody(f.pos, j, FEATURE.island.plinth);
          group.add(boxMesh(b, lambert(COLOURS.prop)));
          const glass = boxMesh({ ...b, h: top - b.h }, glassMaterial, b.h);
          glass.castShadow = false;
          group.add(glass);
          break;
        }
      }
    };
    return {
      object: group,
      owners: room >= 0 ? [room] : [],
      update(f, _occupied, known) {
        const j = joins(known, f);
        const key = `${j.n}${j.e}${j.s}${j.w}`;
        if (key === drawn) return;
        drawn = key;
        draw(f, j);
      },
    };
  },
  // Outlined on the floor plan: they block the way, not the view.
  sheet(g, f, { X, Z, ink, known }) {
    const j = joins(known, f);
    const b = f.look === 'bench' ? seat(f, j) : featureBody(f.pos, j, 0);
    g.strokeStyle = ink(0.75);
    g.lineWidth = 1.5;
    g.strokeRect(X(b.x0), Z(b.z0), X(b.x1) - X(b.x0), Z(b.z1) - Z(b.z0));
  },
});

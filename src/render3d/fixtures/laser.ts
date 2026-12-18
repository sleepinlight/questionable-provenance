// Laser lines: a red beam across the tile while it
// is live, and one pip per turn left in its phase beside it, red while lit,
// ink while dark, so the cycle reads from the board (#8). Dashed red on the
// sheet.

import { Group, Mesh, MeshBasicMaterial } from 'three';
import { boxMesh, lambert, unitBox } from '../mesh.ts';
import { COLOURS, FIXTURE } from '../theme.ts';
import { laserCut, laserLive } from '../../sim/index.ts';
import { look } from './look.ts';

/** Most pips drawn; a longer phase shows this many. */
const MAX_PIPS = 6;

look({
  kind: 'laser',
  build(f) {
    const l = FIXTURE.laser;
    const along = f.axis === 'x';
    const cx = f.pos.x + 0.5, cz = f.pos.y + 0.5;
    const group = new Group();
    const beam = boxMesh(
      along
        ? { x0: f.pos.x, x1: f.pos.x + 1, z0: cz - l.beam / 2, z1: cz + l.beam / 2, h: l.beam }
        : { x0: cx - l.beam / 2, x1: cx + l.beam / 2, z0: f.pos.y, z1: f.pos.y + 1, h: l.beam },
      // Unlit, so the beam glows. One per model: Scenery.dispose() disposes it with its view.
      new MeshBasicMaterial({ color: COLOURS.alarm }),
      l.height,
    );
    beam.castShadow = false;
    group.add(beam);
    // Pips in a row on the camera's side of the beam.
    const pips: Mesh[] = [];
    for (let i = 0; i < MAX_PIPS; i++) {
      const p = new Mesh(unitBox, lambert(COLOURS.alarm));
      const o = -0.4 + i * (l.pip + l.gap) + l.pip / 2;
      p.scale.set(l.pip, l.pip / 2, l.pip);
      if (along) p.position.set(f.pos.x + 0.5 + o, 0, cz + 0.3);
      else p.position.set(cx + 0.3, 0, f.pos.y + 0.5 + o);
      pips.push(p);
      group.add(p);
    }
    return {
      object: group,
      owners: [],
      update(f) {
        const live = laserLive(f);
        beam.visible = live;
        pips.forEach((p, i) => {
          p.visible = !laserCut(f) && i < f.left;
          p.material = lambert(f.lit ? COLOURS.alarm : COLOURS.wall);
        });
      },
    };
  },
  sheet(g, f, { X, Z, P }) {
    const along = f.axis === 'x';
    g.strokeStyle = COLOURS.alarm;
    g.lineWidth = 1.5;
    g.setLineDash([P / 6, P / 8]);
    g.beginPath();
    if (along) { g.moveTo(X(f.pos.x), Z(f.pos.y + 0.5)); g.lineTo(X(f.pos.x + 1), Z(f.pos.y + 0.5)); }
    else { g.moveTo(X(f.pos.x + 0.5), Z(f.pos.y)); g.lineTo(X(f.pos.x + 0.5), Z(f.pos.y + 1)); }
    g.stroke();
    g.setLineDash([]);
  },
});

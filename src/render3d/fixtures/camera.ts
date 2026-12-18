// Cameras: a slate box on a thin post, its lens pointing the way the camera
// faces and turning as it sweeps. While looped the lens goes dark. On the
// sheet: a dot with a short tick toward each facing it sweeps between.

import { Group, Mesh } from 'three';
import type { Dir } from '../../sim/index.ts';
import { boxMesh, lambert, unitBox } from '../mesh.ts';
import { COLOURS, FIXTURE } from '../theme.ts';
import { look } from './look.ts';

/** Turn about the vertical axis that points +x toward this facing. */
const YAW: Record<Dir, number> = { E: 0, N: Math.PI / 2, W: Math.PI, S: -Math.PI / 2 };
const STEP: Record<Dir, [number, number]> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };

look({
  kind: 'camera',
  build(f) {
    const c = FIXTURE.camera;
    const cx = f.pos.x + 0.5, cz = f.pos.y + 0.5;
    const group = new Group();
    group.add(boxMesh({ x0: cx - c.post / 2, x1: cx + c.post / 2, z0: cz - c.post / 2, z1: cz + c.post / 2, h: c.h }, lambert(COLOURS.wall)));
    const head = new Group();
    head.position.set(cx, c.h, cz);
    const body = new Mesh(unitBox, lambert(COLOURS.prop));
    body.scale.set(c.len, c.body, c.body);
    body.position.set(c.len / 2 - c.post, 0, 0);
    body.castShadow = true;
    const lens = new Mesh(unitBox, lambert(COLOURS.screen));
    lens.scale.set(0.02, c.lens, c.lens);
    lens.position.set(c.len - c.post + 0.01, (c.body - c.lens) / 2, 0);
    head.add(body, lens);
    group.add(head);
    return {
      object: group,
      owners: [],
      update(f) {
        head.rotation.y = YAW[f.facing];
        lens.material = lambert(f.hacked > 0 ? COLOURS.dark : COLOURS.screen);
      },
    };
  },
  sheet(g, f, { X, Z, P, ink }) {
    const cx = X(f.pos.x + 0.5), cz = Z(f.pos.y + 0.5);
    g.strokeStyle = ink(0.85);
    g.lineWidth = 1.5;
    for (const d of f.sweep) {
      const [dx, dz] = STEP[d];
      g.beginPath();
      g.moveTo(cx, cz);
      g.lineTo(cx + dx * P * 0.42, cz + dz * P * 0.42);
      g.stroke();
    }
    g.fillStyle = ink(0.85);
    g.beginPath();
    g.arc(cx, cz, P * 0.12, 0, Math.PI * 2);
    g.fill();
  },
});

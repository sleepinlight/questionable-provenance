// The display case: a plinth with a glass box that disappears once opened or
// smashed, brass posts at the corners and a velvet rope on the camera's side.
// The target rests on the plinth.

import { Group } from 'three';
import { caseBoxes, type Box } from '../layout.ts';
import { boxMesh, glassMaterial, lambert } from '../mesh.ts';
import { COLOURS, FIXTURE } from '../theme.ts';
import { look } from './look.ts';

look({
  kind: 'case',
  build(f) {
    const { body, posts } = caseBoxes(f.pos);
    const c = FIXTURE.case;
    const group = new Group();
    group.add(boxMesh({ ...body, h: c.plinth }, lambert(COLOURS.wall)));
    const glass = boxMesh({ ...body, h: c.glass }, glassMaterial, c.plinth);
    glass.castShadow = false;
    group.add(glass);
    for (const p of posts) group.add(boxMesh(p, lambert(COLOURS.brass)));
    // Ropes between the posts on the two sides facing the camera.
    const [, ne, sw, se] = posts as [Box, Box, Box, Box];
    const ropeY = c.post * 0.85;
    for (const [a, b] of [[sw, se], [ne, se]] as const) {
      const ax = (a.x0 + a.x1) / 2, az = (a.z0 + a.z1) / 2, bx = (b.x0 + b.x1) / 2, bz = (b.z0 + b.z1) / 2;
      group.add(boxMesh({ x0: Math.min(ax, bx) - 0.01, x1: Math.max(ax, bx) + 0.01, z0: Math.min(az, bz) - 0.01, z1: Math.max(az, bz) + 0.01, h: 0.02 }, lambert(COLOURS.velvet), ropeY));
    }
    return {
      object: group,
      owners: [],
      holds: c.plinth,
      update(f) {
        glass.visible = !f.open && !f.smashed;
      },
    };
  },
});

// Electronic doors: a sliding leaf filling the doorway, hidden while someone
// stands in it, slate when locked and card when unlocked, with a keypad on
// the camera side that shows amber while locked. On the sheet: a double line
// across the opening, the plan symbol for a sliding door.

import { Group } from 'three';
import { doorLocked } from '../../sim/index.ts';
import { doorLeaf } from '../layout.ts';
import { boxMesh, lambert } from '../mesh.ts';
import { COLOURS, FIXTURE } from '../theme.ts';
import { look } from './look.ts';

look({
  kind: 'edoor',
  build(f, layout) {
    const box = doorLeaf(layout.map, f.pos);
    const k = FIXTURE.edoor.keypad;
    const group = new Group();
    const leaf = boxMesh(box, lambert(COLOURS.door));
    group.add(leaf);
    // The keypad sits on the leaf's camera-side face, at hand height.
    const along = box.axis === 'x';
    const kx = along ? box.x1 - 0.18 : box.x1;
    const kz = along ? box.z1 : box.z1 - 0.18;
    const keypad = boxMesh({ x0: kx - (along ? k / 2 : 0), x1: kx + (along ? k / 2 : 0.02), z0: kz - (along ? 0 : k / 2), z1: kz + (along ? 0.02 : k / 2), h: k }, lambert(COLOURS.note), 0.4);
    group.add(keypad);
    return {
      object: group,
      owners: box.owners,
      update(f, occupied) {
        leaf.visible = !occupied;
        leaf.material = lambert(doorLocked(f) ? COLOURS.prop : COLOURS.door);
        keypad.material = lambert(doorLocked(f) ? COLOURS.note : COLOURS.screen);
      },
    };
  },
  sheet(g, f, { X, Z, P, ink, layout }) {
    const { map } = layout;
    const wall = (x: number, y: number) => map.terrain[y * map.width + x] === 'wall';
    const { x, y } = f.pos;
    const horizontal = wall(x - 1, y) && wall(x + 1, y);
    g.strokeStyle = ink(doorLocked(f) ? 0.95 : 0.7);
    g.lineWidth = 2;
    g.beginPath();
    for (const o of [-0.08, 0.08]) {
      if (horizontal) {
        g.moveTo(X(x), Z(y + 0.5 + o));
        g.lineTo(X(x + 1), Z(y + 0.5 + o));
      } else {
        g.moveTo(X(x + 0.5 + o), Z(y));
        g.lineTo(X(x + 0.5 + o), Z(y + 1));
      }
    }
    g.stroke();
    if (doorLocked(f)) {
      g.fillStyle = ink(0.95);
      g.fillRect(X(x + 0.5) - P * 0.08, Z(y + 0.5) - P * 0.08, P * 0.16, P * 0.16);
    }
  },
});

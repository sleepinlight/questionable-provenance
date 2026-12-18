// Doors: a framed doorway with a leaf under a lintel, hidden while the door
// stands open or someone stands in it, slate when locked, lying broken when
// forced; a quarter-arc swing on the sheet.

import { Group, Mesh } from 'three';
import { doorLeaf, type Box } from '../layout.ts';
import { boxMesh, lambert, unitBox } from '../mesh.ts';
import { COLOURS, FIXTURE, SIZE } from '../theme.ts';
import { look } from './look.ts';

look({
  kind: 'door',
  build(f, layout) {
    const box = doorLeaf(layout.map, f.pos);
    const d = FIXTURE.door;
    const along = box.axis === 'x';
    // Along the wall: s0..s1. Across it: the face's thickness c0..c1, camera side at c1.
    const [s0, s1] = along ? [box.x0, box.x1] : [box.z0, box.z1];
    const [c0, c1] = along ? [box.z0, box.z1] : [box.x0, box.x1];
    const piece = (a0: number, a1: number, b0: number, b1: number, h: number): Box =>
      along ? { x0: a0, x1: a1, z0: b0, z1: b1, h } : { x0: b0, x1: b1, z0: a0, z1: a1, h };
    const group = new Group();
    // Jambs stand in the wall colour whether the door is open or shut, so an
    // open doorway still reads as a framed opening.
    group.add(boxMesh(piece(s0, s0 + d.jamb, c0, c1, box.h), lambert(COLOURS.wall)));
    group.add(boxMesh(piece(s1 - d.jamb, s1, c0, c1, box.h), lambert(COLOURS.wall)));
    // The leaf, set back from the jambs, under a lintel strip; both hide while the doorway is open or occupied.
    const pivot = new Group();
    pivot.position.set(along ? (s0 + s1) / 2 : (c0 + c1) / 2 - d.inset / 2, 0, along ? (c0 + c1) / 2 - d.inset / 2 : (s0 + s1) / 2);
    const leafH = box.h > SIZE.wallStub ? box.h - d.lintel : box.h;
    const leaf = boxMesh(piece(s0 + d.jamb, s1 - d.jamb, c0, c1 - d.inset, leafH), lambert(COLOURS.door));
    leaf.position.set(0, 0, 0);
    pivot.add(leaf);
    if (box.h > SIZE.wallStub) {
      const lintel = boxMesh(piece(s0 + d.jamb, s1 - d.jamb, c0, c1, d.lintel), lambert(COLOURS.wall), leafH);
      lintel.position.set(0, leafH, 0);
      leaf.add(lintel);
      lintel.scale.set(1 / leaf.scale.x * lintel.scale.x, 1 / leaf.scale.y * lintel.scale.y, 1 / leaf.scale.z * lintel.scale.z);
      lintel.position.set(0, 1, along ? d.inset / 2 / leaf.scale.z : 0);
      if (!along) lintel.position.x = d.inset / 2 / leaf.scale.x;
      // A brass handle on the side the camera sees, at hand height.
      const handle = new Mesh(unitBox, lambert(COLOURS.brass));
      const hs = d.handle;
      handle.scale.set(hs / leaf.scale.x, hs / leaf.scale.y, hs / leaf.scale.z);
      const hand = SIZE.person * 0.55 / leafH;
      const edge = 0.3, out = 0.5 + hs / 2 / (along ? leaf.scale.z : leaf.scale.x);
      handle.position.set(along ? edge : out, hand, along ? out : edge);
      leaf.add(handle);
    }
    group.add(pivot);
    return {
      object: group,
      owners: box.owners,
      update(f, occupied) {
        leaf.visible = !occupied && !f.open;
        leaf.material = lambert(f.locked ? COLOURS.prop : COLOURS.door);
        // A forced door lies broken across its frame.
        leaf.rotation.set(0, 0, 0);
        if (f.forced) leaf.rotation.set(f.pos.x % 2 ? 0.9 : -0.9, 0, 0);
      },
    };
  },
  // A quarter arc from the hinge, as on a floor plan.
  sheet(g, f, { X, Z, P, ink, layout }) {
    const { map } = layout;
    const t = (x: number, y: number) => map.terrain[y * map.width + x];
    const { x, y } = f.pos;
    const horizontal = t(x - 1, y) === 'wall' && t(x + 1, y) === 'wall';
    g.lineWidth = 1.5;
    g.strokeStyle = ink(f.locked ? 0.95 : 0.7);
    g.beginPath();
    if (horizontal) { g.moveTo(X(x), Z(y + 1)); g.arc(X(x), Z(y + 1), P, -Math.PI / 2, 0); }
    else { g.moveTo(X(x + 1), Z(y)); g.arc(X(x + 1), Z(y), P, Math.PI / 2, Math.PI); }
    g.closePath(); g.stroke();
  },
});

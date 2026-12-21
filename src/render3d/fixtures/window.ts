// Windows: a framed opening in the wall line with a sill below, a glass pane
// with a cross bar, and a lintel above, all in the wall's card. Broken, the
// pane and bar are gone and glass shards lie on the floor. Near the camera,
// where the wall is cut down to a stub, only the sill shows. On the sheet:
// three thin lines along the wall, the plan symbol for a window, with a break
// across them once it is smashed.

import { Group } from 'three';
import { doorLeaf, type Box } from '../layout.ts';
import { boxMesh, glassMaterial, lambert } from '../mesh.ts';
import { COLOURS, FIXTURE, SIZE } from '../theme.ts';
import { look } from './look.ts';

look({
  kind: 'window',
  build(f, layout) {
    const box = doorLeaf(layout.map, f.pos);
    const w = FIXTURE.window;
    const along = box.axis === 'x';
    // Along the wall: s0..s1. Across it: the face's thickness c0..c1.
    const [s0, s1] = along ? [box.x0, box.x1] : [box.z0, box.z1];
    const [c0, c1] = along ? [box.z0, box.z1] : [box.x0, box.x1];
    const piece = (a0: number, a1: number, b0: number, b1: number, h: number): Box =>
      along ? { x0: a0, x1: a1, z0: b0, z1: b1, h } : { x0: b0, x1: b1, z0: a0, z1: a1, h };
    const wall = lambert(COLOURS.wall);
    const group = new Group();
    const tall = box.h > SIZE.wallStub;
    const sill = tall ? Math.min(w.sill, box.h) : box.h;
    group.add(boxMesh(piece(s0, s1, c0, c1, sill), wall));
    const glazing = new Group();
    if (tall) {
      const top = box.h - w.lintel;
      group.add(boxMesh(piece(s0, s0 + w.jamb, c0, c1, box.h), wall));
      group.add(boxMesh(piece(s1 - w.jamb, s1, c0, c1, box.h), wall));
      group.add(boxMesh(piece(s0, s1, c0, c1, w.lintel), wall, top));
      const mid = (c0 + c1) / 2;
      const pane = boxMesh(piece(s0 + w.jamb, s1 - w.jamb, mid - w.pane / 2, mid + w.pane / 2, top - sill), glassMaterial, sill);
      pane.castShadow = false;
      glazing.add(pane);
      const centre = (s0 + s1) / 2;
      glazing.add(boxMesh(piece(centre - w.bar / 2, centre + w.bar / 2, mid - w.bar / 2, mid + w.bar / 2, top - sill), wall, sill));
      glazing.add(boxMesh(piece(s0 + w.jamb, s1 - w.jamb, mid - w.bar / 2, mid + w.bar / 2, w.bar), wall, (sill + top) / 2));
    }
    group.add(glazing);
    // Shards on the floor of the window's tile, scattered by its position so each window breaks its own way.
    const shards = new Group();
    for (let i = 0; i < w.shards; i++) {
      const u = ((f.pos.x * 7 + f.pos.y * 13 + i * 5) % 9) / 9;
      const v = ((f.pos.x * 3 + f.pos.y * 11 + i * 7) % 7) / 7;
      const x = f.pos.x + 0.2 + 0.6 * u, z = f.pos.y + 0.2 + 0.6 * v, s = w.shard * (0.6 + 0.4 * ((i % 3) / 2));
      const shard = boxMesh({ x0: x - s / 2, x1: x + s / 2, z0: z - s / 3, z1: z + s / 3, h: 0.012 }, glassMaterial);
      shard.castShadow = false;
      shard.rotation.y = u * Math.PI;
      shards.add(shard);
    }
    group.add(shards);
    return {
      object: group,
      owners: box.owners,
      update(f) {
        glazing.visible = !f.broken;
        shards.visible = f.broken;
      },
    };
  },
  sheet(g, f, { X, Z, ink, layout }) {
    const { map } = layout;
    const wall = (x: number, y: number) => map.terrain[y * map.width + x] === 'wall';
    const { x, y } = f.pos;
    const horizontal = wall(x - 1, y) && wall(x + 1, y);
    g.strokeStyle = ink(0.85);
    g.lineWidth = 1;
    g.beginPath();
    for (const o of [-0.22, 0, 0.22]) {
      if (horizontal) { g.moveTo(X(x), Z(y + 0.5 + o)); g.lineTo(X(x + 1), Z(y + 0.5 + o)); }
      else { g.moveTo(X(x + 0.5 + o), Z(y)); g.lineTo(X(x + 0.5 + o), Z(y + 1)); }
    }
    g.stroke();
    if (f.broken) {
      // A jagged break across the three lines.
      g.lineWidth = 2;
      g.beginPath();
      if (horizontal) { g.moveTo(X(x + 0.4), Z(y + 0.15)); g.lineTo(X(x + 0.58), Z(y + 0.45)); g.lineTo(X(x + 0.42), Z(y + 0.6)); g.lineTo(X(x + 0.6), Z(y + 0.85)); }
      else { g.moveTo(X(x + 0.15), Z(y + 0.4)); g.lineTo(X(x + 0.45), Z(y + 0.58)); g.lineTo(X(x + 0.6), Z(y + 0.42)); g.lineTo(X(x + 0.85), Z(y + 0.6)); }
      g.stroke();
    }
  },
});

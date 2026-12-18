// The cutaway rule (SPEC.md 8): no tile is ever hidden. Every walkable tile is
// checked by casting rays from points on it toward the fixed camera against
// everything the 3D view stands on the board, with every room raised and every
// door closed, the tallest the model gets. Doorways are checked for their
// centre and a piece standing in them (see inDoorway).

import { describe, expect, it } from 'vitest';
import { handMadeIds, handMadeMuseum, parseMuseum, type Museum } from '../sim/index.ts';
import { buildLayout, caseBoxes, doorLeaf, propBox, vanBoxes, walkable, type Box } from './layout.ts';
import { SIZE } from './theme.ts';

/** The camera looks along -(1, 1, 1): from the south-east, above. */
function blocked(px: number, py: number, pz: number, b: Box): boolean {
  // Ray p + t(1,1,1), t > 0, against the box [x0,x1] x [0,h] x [z0,z1].
  let lo = 1e-6, hi = Infinity;
  for (const [p, a, c] of [[px, b.x0, b.x1], [py, 0, b.h], [pz, b.z0, b.z1]] as const) {
    lo = Math.max(lo, a - p);
    hi = Math.min(hi, c - p);
  }
  return lo < hi;
}

/** Everything standing on the board. A door's leaf is what its own tile shows, so it may cover that tile and no other. */
function occluders(museum: Museum): (Box & { own?: string })[] {
  const layout = buildLayout(museum.map);
  const boxes: (Box & { own?: string })[] = [...layout.walls, ...layout.hedges, ...layout.props.map(propBox)];
  const van = vanBoxes(layout.van);
  boxes.push(...van.rails, ...van.wheels);
  for (const f of museum.fixtures) {
    if (f.kind === 'door') boxes.push({ ...doorLeaf(museum.map, f.pos), own: `${f.pos.x},${f.pos.y}` });
    if (f.kind === 'case') {
      const c = caseBoxes(f.pos);
      boxes.push(c.body, ...c.posts);
    }
  }
  return boxes;
}

/** Points on a tile that must stay in view: its centre and footprint on the sheet, and a piece standing on it. */
function samples(x: number, y: number): [number, number, number][] {
  const cx = x + 0.5, cz = y + 0.5, r = 0.25;
  return [
    [cx, 0, cz],
    [cx - r, 0, cz - r],
    [cx + r, 0, cz - r],
    [cx - r, 0, cz + r],
    [cx + r, 0, cz + r],
    [cx, SIZE.person * 0.5, cz],
    [cx, SIZE.person * 0.9, cz],
  ];
}

/**
 * A doorway's floor runs back into the wall line, and the full-height face
 * beside it covers that back corner, as its leaf covers the whole tile. What
 * must stay in view there is the doorway's centre and a piece standing in it.
 */
const inDoorway = (x: number, y: number) => samples(x, y).filter(([px, py, pz]) => py > 0 || (px === x + 0.5 && pz === y + 0.5));

function hiddenTiles(museum: Museum): string[] {
  const { map } = museum;
  const boxes = occluders(museum);
  const solid = new Set(museum.fixtures.filter((f) => f.kind === 'case').map((f) => `${f.pos.x},${f.pos.y}`));
  const doors = new Set(museum.fixtures.filter((f) => f.kind === 'door').map((f) => `${f.pos.x},${f.pos.y}`));
  const hidden: string[] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (!walkable(map, x, y) || solid.has(`${x},${y}`)) continue;
      const key = `${x},${y}`;
      const covered = (doors.has(key) ? inDoorway(x, y) : samples(x, y)).filter(([px, py, pz]) => boxes.some((b) => b.own !== key && blocked(px, py, pz, b)));
      if (covered.length > 0) hidden.push(key);
    }
  }
  return hidden;
}

// Shapes the hand-made museums do not have yet: an L-shaped room, doors in
// walls running both ways, doors next to corners, a one-tile corridor, a
// courtyard, hedges against the building and a van on a side street.
const AWKWARD = `
name Awkward Annexe
target light A | B | 1 | C.
room a Gallery A
room b Corridor
room c Gallery C
room d Store
---
===================
=VV================
,,,,,,,,,,,,,,,,,,,
,%%%%,,,,,,,,,,%%,,
,#######+#######%,,
,#aaaaa#bbbbbbbb#,,
,#aaaaa+bbbbbbbb#,,
,#aaaaa#bb######L,,
,#aa####bb#ddd#,,,,
,#aa+ccc+b+ddd#,,,,
,#aa#cTc#b#ddd#,,,,
,#++#####b#####,,,,
,#,,,,,,#b#,,,,,,,,
,########+#,,,,,,,,
,,,,,,,,,,,,,,,,,,,
`;

describe('cutaway', () => {
  for (const id of handMadeIds) {
    it(`hides no walkable tile in ${id}`, () => {
      expect(hiddenTiles(handMadeMuseum(id))).toEqual([]);
    });
  }

  it('hides no walkable tile in an awkward layout', () => {
    expect(hiddenTiles(parseMuseum('awkward', AWKWARD))).toEqual([]);
  });

  it('notices a wall that would hide a tile', () => {
    // A control for the check itself: a full-height block filling a wall tile
    // with a room to its north must hide that room's edge.
    const museum = handMadeMuseum('museum-1');
    const { map } = museum;
    const i = map.terrain.findIndex((t, i) => t === 'wall' && map.terrain[i - map.width] === 'floor');
    const [x, y] = [i % map.width, Math.floor(i / map.width) - 1];
    const block: Box = { x0: x, x1: x + 1, z0: y + 1, z1: y + 2, h: SIZE.wallTall };
    expect(samples(x, y).some(([px, py, pz]) => blocked(px, py, pz, block))).toBe(true);
  });

  it('keeps the walls beside a doorway at full height, so the door reads as the way through', () => {
    const { map } = handMadeMuseum('museum-1');
    const layout = buildLayout(map);
    const faceOn = (x: number, z: number) => layout.walls.find((w) => w.kind === 'face' && w.x0 <= x && x <= w.x1 && w.z0 <= z && z <= w.z1);
    // East of the gallery door at 17,10, in a wall running east to west.
    expect(faceOn(18.25, 11)?.h).toBe(SIZE.wallTall);
    // East of the front door at 17,5.
    expect(faceOn(18.25, 6)?.h).toBe(SIZE.wallTall);
    // South of the store door at 8,8, in a wall running north to south.
    expect(faceOn(9, 9.25)?.h).toBe(SIZE.wallTall);
  });

  it('keeps the back walls of rooms tall and the near outside walls low', () => {
    const { map } = handMadeMuseum('museum-1');
    const layout = buildLayout(map);
    const faceOn = (x: number, z: number) => layout.walls.find((w) => w.kind === 'face' && w.x0 <= x && x <= w.x1 && w.z0 <= z && z <= w.z1);
    // The long gallery (rows 11-12) has its north wall on row 10 and its
    // south wall on row 13, which faces the cabinet and the wall mass.
    expect(faceOn(12.5, 11)?.h).toBe(SIZE.wallTall);
    // The building's south wall faces the grounds: a stub.
    expect(faceOn(12.5, 17)?.h).toBe(SIZE.wallStub);
  });
});

describe('layout', () => {
  it('hangs paintings only in galleries and places the prop kit against walls', () => {
    const { map } = handMadeMuseum('museum-1');
    const layout = buildLayout(map);
    const names = new Set(layout.paintings.map((p) => map.rooms[p.room]?.name));
    expect(names.has('Long Gallery')).toBe(true);
    expect(names.has('Store')).toBe(false);
    expect(layout.props.length).toBeGreaterThan(0);
    for (const p of layout.props) {
      // North neighbour of every prop's tile is a wall.
      expect(map.terrain[(p.tile.y - 1) * map.width + p.tile.x]).toBe('wall');
    }
  });

  it('is the same for the same museum', () => {
    const a = buildLayout(handMadeMuseum('museum-1').map);
    const b = buildLayout(handMadeMuseum('museum-1').map);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

// Where the paper model stands, worked out from the museum data alone: wall
// faces and their heights, door leaves, hedges, the van, the decorative prop
// kit and the paintings. Pure data, no three.js, so it can be tested.
//
// The cutaway rule (SPEC.md 8): no tile is ever hidden. The camera looks from
// the south-east at a fixed angle, so anything standing on the board hides the
// ground to its north-west. Walls are a whole tile thick in the simulation, so
// a wall is drawn as a thin face on the south or east edge of its tile, where
// it faces the camera. A face there, up to about a tile tall, falls back only
// onto its own wall tile. A face is cut down to a stub when it would spill
// onto a walkable neighbour, and when it faces the outside (the building's
// near walls), so the model reads as a cutaway. layout.test.ts checks every
// walkable tile against everything this file places.

import type { Joins } from '../look/index.ts';
import type { Fixture, MuseumMap, Point, Room, Terrain } from '../sim/index.ts';
import { FEATURE, FIXTURE, PROPS, SIZE } from './theme.ts';

/** An axis-aligned box on the board: x and z in tiles (z is the map's y), y up. */
export interface Box {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Height above the sheet. */
  h: number;
}

/** A wall face, with the rooms that raise it when surveyed. */
export interface WallPiece extends Box {
  /** Rooms whose survey raises this piece. Empty: always standing (outside, or between no rooms). */
  owners: number[];
  kind: 'face';
}

export interface Painting {
  /** Centre of the canvas on the wall face. */
  x: number;
  z: number;
  /** Which way the painting faces: S faces +z, E faces +x. */
  facing: 'S' | 'E';
  room: number;
  /** Seed for the generated artwork. */
  seed: string;
}

export type PropKind = keyof typeof PROPS;

export interface Prop {
  kind: PropKind;
  /** The tile it stands on. Props are hidden while a fixture is known on that tile. */
  tile: Point;
  /** Centre of the prop's footprint. */
  x: number;
  z: number;
  /** Turned a quarter so its long side runs north to south. */
  turned: boolean;
  room: number;
  seed: string;
}

export interface RoomLayout extends Room {
  /** Inclusive tile bounds. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  tiles: number;
  /** Galleries get paintings and the prop kit; service rooms stay bare. */
  gallery: boolean;
}

export interface Layout {
  map: MuseumMap;
  walls: WallPiece[];
  hedges: Box[];
  van: Box[];
  rooms: RoomLayout[];
  paintings: Painting[];
  props: Prop[];
  /** Wall tiles drawn only as hatching on the sheet: solid masonry with nothing walkable around. */
  poche: Point[];
  /** Inclusive tile bounds of the building (floor and walls). */
  building: { x0: number; y0: number; x1: number; y1: number };
}

const WALKABLE: Record<Terrain, boolean> = {
  floor: true,
  ground: true,
  street: true,
  van: true,
  wall: false,
  hedge: false,
};

/** Room names that mark a service room: no paintings, no gallery props. */
const SERVICE = /store|security|kitchen|cloak|office|dock|archive|lab|vault|w\.?c|toilet|plant|boiler|passage|stair/i;
/** Rooms that get a security or reception desk. */
const DESK = /security|lobby|reception|foyer|entrance/i;

export function terrain(map: MuseumMap, x: number, y: number): Terrain {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return 'wall';
  return map.terrain[y * map.width + x] as Terrain;
}

export function walkable(map: MuseumMap, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return false;
  return WALKABLE[terrain(map, x, y)];
}

function roomAt(map: MuseumMap, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return -1;
  return map.roomOf[y * map.width + x] ?? -1;
}

/** Rooms on a tile and its four neighbours: doors between rooms belong to both. */
function roomsAround(map: MuseumMap, x: number, y: number, self = true): number[] {
  const out = new Set<number>();
  const tiles: [number, number][] = [[x, y - 1], [x + 1, y], [x, y + 1], [x - 1, y]];
  if (self) tiles.unshift([x, y]);
  for (const [tx, ty] of tiles) {
    const r = roomAt(map, tx, ty);
    if (r >= 0) out.add(r);
  }
  return [...out].sort((a, b) => a - b);
}

const isWall = (map: MuseumMap, x: number, y: number) => terrain(map, x, y) === 'wall';
const inside = (map: MuseumMap, x: number, y: number) => terrain(map, x, y) === 'floor';

/**
 * A doorway: floor in a wall line, with walls on both sides along it. The
 * faces beside it stay tall, so the wall reads as a wall with a door in it,
 * and they frame the doorway as its leaf does.
 */
function doorway(map: MuseumMap, x: number, y: number): boolean {
  if (!inside(map, x, y)) return false;
  return (isWall(map, x - 1, y) && isWall(map, x + 1, y)) || (isWall(map, x, y - 1) && isWall(map, x, y + 1));
}

/** A tile a face beside it must not hide: walkable, and not a doorway. */
const open = (map: MuseumMap, x: number, y: number) => walkable(map, x, y) && !doorway(map, x, y);

/**
 * Height of a face on the south edge of tile (x, y), facing the tile below it.
 * Tall when it is the back wall of something inside the building, a stub when
 * it faces the outside or would spill west onto a walkable tile other than a
 * doorway.
 */
function southFace(map: MuseumMap, x: number, y: number): number {
  if (!inside(map, x, y + 1) || open(map, x - 1, y)) return SIZE.wallStub;
  return SIZE.wallTall;
}

/** The same for a face on the east edge, which spills north. */
function eastFace(map: MuseumMap, x: number, y: number): number {
  if (!inside(map, x + 1, y) || open(map, x, y - 1)) return SIZE.wallStub;
  return SIZE.wallTall;
}

/** A door's leaf: on the edge a wall face would use, as tall as the faces beside it allow. */
export function doorLeaf(map: MuseumMap, at: Point): WallPiece & { axis: 'x' | 'z' } {
  const { x, y } = at;
  const t = SIZE.wallFace;
  const owners = roomsAround(map, x, y);
  // Walls (or anything unwalkable) east and west: the door sits in a wall
  // running east to west, so its leaf is a south face.
  if (!walkable(map, x - 1, y) && !walkable(map, x + 1, y)) {
    return { kind: 'face', axis: 'x', x0: x, x1: x + 1, z0: y + 1 - t, z1: y + 1, h: southFace(map, x, y), owners };
  }
  return { kind: 'face', axis: 'z', x0: x + 1 - t, x1: x + 1, z0: y, z1: y + 1, h: eastFace(map, x, y), owners };
}

function rand(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildLayout(map: MuseumMap): Layout {
  const walls: WallPiece[] = [];
  const hedges: Box[] = [];
  const van: Box[] = [];
  const poche: Point[] = [];
  const t = SIZE.wallFace;
  let bx0 = map.width, by0 = map.height, bx1 = -1, by1 = -1;

  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const kind = terrain(map, x, y);
      if (kind === 'floor' || kind === 'wall') {
        bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y);
      }
      if (kind === 'hedge') hedges.push({ x0: x + 0.08, x1: x + 0.92, z0: y + 0.08, z1: y + 0.92, h: SIZE.hedge });
      if (kind === 'van') van.push({ x0: x, x1: x + 1, z0: y, z1: y + 1, h: 0 });
      if (kind !== 'wall') continue;

      let open = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!isWall(map, x + dx, y + dy)) open = true;
      if (!open) {
        poche.push({ x, y });
        continue;
      }
      const near = new Set<number>();
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const r = roomAt(map, x + dx, y + dy);
        if (r >= 0) near.add(r);
      }
      const nearby = [...near].sort((a, b) => a - b);
      if (!isWall(map, x, y + 1)) {
        const owners = roomsAround(map, x, y + 1);
        const o = owners.length ? owners : nearby;
        walls.push({ kind: 'face', x0: x, x1: x + 1, z0: y + 1 - t, z1: y + 1, h: southFace(map, x, y), owners: o });
      }
      if (!isWall(map, x + 1, y)) {
        const owners = roomsAround(map, x + 1, y);
        const o = owners.length ? owners : nearby;
        walls.push({ kind: 'face', x0: x + 1 - t, x1: x + 1, z0: y, z1: y + 1, h: eastFace(map, x, y), owners: o });
      }
    }
  }

  const rooms: RoomLayout[] = map.rooms.map((r) => ({ ...r, x0: map.width, y0: map.height, x1: -1, y1: -1, tiles: 0, gallery: !SERVICE.test(r.name) }));
  map.roomOf.forEach((id, i) => {
    const room = rooms[id];
    if (!room) return;
    const x = i % map.width, y = Math.floor(i / map.width);
    room.x0 = Math.min(room.x0, x); room.y0 = Math.min(room.y0, y);
    room.x1 = Math.max(room.x1, x); room.y1 = Math.max(room.y1, y);
    room.tiles++;
  });

  return {
    map,
    walls,
    hedges,
    van,
    rooms,
    paintings: hangPaintings(map, walls, rooms),
    props: placeProps(map, rooms),
    poche,
    building: { x0: bx0, y0: by0, x1: bx1, y1: by1 },
  };
}

/** Paintings on every other tall face of a gallery, seeded by the museum and the spot. */
function hangPaintings(map: MuseumMap, walls: WallPiece[], rooms: RoomLayout[]): Painting[] {
  const out: Painting[] = [];
  for (const w of walls) {
    if (w.kind !== 'face' || w.h < SIZE.wallTall) continue;
    const south = w.x1 - w.x0 > w.z1 - w.z0;
    const x = Math.floor(w.x0), y = Math.floor(w.z0);
    const fx = south ? x : x + 1, fy = south ? y + 1 : y;
    const room = roomAt(map, fx, fy);
    if (!rooms[room]?.gallery) continue;
    // Every other tile along a run, so frames have space around them.
    if ((south ? x : y) % 2 !== 0) continue;
    out.push(
      south
        ? { x: x + 0.5, z: w.z1, facing: 'S', room, seed: `${map.id}:${x}:${y}:S` }
        : { x: w.x1, z: y + 0.5, facing: 'E', room, seed: `${map.id}:${x}:${y}:E` },
    );
  }
  return out;
}

/**
 * The prop kit, placed against the back walls of rooms: always on the north
 * or west part of a tile whose neighbour there is a wall, so a prop can only
 * stand in front of walls, never in front of a tile.
 */
function placeProps(map: MuseumMap, rooms: RoomLayout[]): Prop[] {
  const out: Prop[] = [];
  const backed = (x: number, y: number) => inside(map, x, y) && isWall(map, x, y - 1);
  for (const room of rooms) {
    if (room.tiles < 6) continue;
    const r = rand(`${map.id}:props:${room.id}`);
    const inRoom = (x: number, y: number) => roomAt(map, x, y) === room.id;
    // Tiles along the north wall, in order, that are not beside a doorway.
    const north: Point[] = [];
    for (let y = room.y0; y <= room.y1; y++) {
      for (let x = room.x0; x <= room.x1; x++) {
        if (!inRoom(x, y) || !backed(x, y)) continue;
        if (!isWall(map, x - 1, y - 1) || !isWall(map, x + 1, y - 1)) continue;
        north.push({ x, y });
      }
    }
    const seed = (n: string) => `${map.id}:${room.id}:${n}`;
    const at = (kind: PropKind, p: Point, dx: number, dz: number) =>
      out.push({ kind, tile: p, x: p.x + 0.5 + dx, z: p.y + dz, turned: false, room: room.id, seed: seed(`${kind}:${p.x}:${p.y}`) });

    // A plant in the north-west corner, tucked into the corner.
    const corner = north.find((p) => isWall(map, p.x - 1, p.y));
    const plantD = PROPS.plant.w / 2 + 0.02;
    if (corner) at('plant', corner, -0.5 + plantD, plantD);

    const free = north.filter((p) => p !== corner);
    if (free.length === 0) continue;
    const mid = free[Math.floor(free.length / 2)] as Point;
    if (DESK.test(room.name)) at('desk', mid, 0, PROPS.desk.d / 2 + 0.02);
    else if (room.gallery && room.x1 - room.x0 >= 4) at('bench', mid, 0, PROPS.bench.d / 2 + 0.02);

    if (room.gallery && room.tiles >= 20) {
      const spots = free.filter((p) => Math.abs(p.x - mid.x) >= 3);
      const spot = spots[Math.floor(r() * spots.length)];
      if (spot) at('plinth', spot, 0, PROPS.plinth.w / 2 + 0.02);
    }
  }
  return out;
}

/** The display case on a tile: plinth and glass in the middle, rope posts at the corners. */
export function caseBoxes(at: Point): { body: Box; posts: Box[] } {
  const c = FIXTURE.case;
  const cx = at.x + 0.5, cz = at.y + 0.5, w = c.w / 2;
  const post = (dx: number, dz: number): Box => ({ x0: cx + dx - 0.03, x1: cx + dx + 0.03, z0: cz + dz - 0.03, z1: cz + dz + 0.03, h: c.post });
  const p = 0.42;
  return {
    body: { x0: cx - w, x1: cx + w, z0: cz - w, z1: cz + w, h: c.plinth + c.glass },
    posts: [post(-p, -p), post(p, -p), post(-p, p), post(p, p)],
  };
}

/**
 * A tall room feature's height, by the cutaway rule: full height only when
 * nothing walkable lies behind it from the camera, that is on its north, west
 * and north-west neighbours. Walls and tiles under other known tall features
 * are never stood on, so a column in a corner or a partition along a wall
 * stands tall. A sculpture's plinth group stands as one piece, so its own
 * tiles do not count. Otherwise it drops to a wall stub, and its model
 * outlines the full height.
 */
export function featureHeight(map: MuseumMap, f: Extract<Fixture, { kind: 'tall' }>, known: readonly Fixture[]): number {
  const { x, y } = f.pos;
  const solid = (tx: number, ty: number) =>
    known.some((o) => o.kind === 'tall' && o.pos.x === tx && o.pos.y === ty && !(f.look === 'sculpture' && o.look === 'sculpture'));
  const open = (tx: number, ty: number) => walkable(map, tx, ty) && !solid(tx, ty);
  return open(x - 1, y) || open(x, y - 1) || open(x - 1, y - 1) ? SIZE.wallStub : FEATURE.tall;
}

/**
 * A room feature's body on its tile: out to the tile's edge on sides where it
 * joins a neighbour of the same kind and look, so a partition line or a 2 by 2
 * sculpture reads as one piece, and inset elsewhere.
 */
export function featureBody(at: Point, j: Joins, h: number): Box {
  const i = FEATURE.inset;
  return { x0: at.x + (j.w ? 0 : i), x1: at.x + 1 - (j.e ? 0 : i), z0: at.y + (j.n ? 0 : i), z1: at.y + 1 - (j.s ? 0 : i), h };
}

/** A rope barrier on a tile: a brass post in the middle and the rope to each joined edge. */
export function ropeBoxes(at: Point, j: Joins): { post: Box; ropes: Box[] } {
  const { post, postW, at: y, thick } = FEATURE.rope;
  const cx = at.x + 0.5, cz = at.y + 0.5, p = postW / 2, r = thick / 2;
  const ropes: Box[] = [];
  const h = y + thick;
  if (j.n) ropes.push({ x0: cx - r, x1: cx + r, z0: at.y, z1: cz, h });
  if (j.s) ropes.push({ x0: cx - r, x1: cx + r, z0: cz, z1: at.y + 1, h });
  if (j.w) ropes.push({ x0: at.x, x1: cx, z0: cz - r, z1: cz + r, h });
  if (j.e) ropes.push({ x0: cx, x1: at.x + 1, z0: cz - r, z1: cz + r, h });
  return { post: { x0: cx - p, x1: cx + p, z0: cz - p, z1: cz + p, h: post }, ropes };
}

/**
 * The van, cut away: low rails just outside the south and east edges of the
 * run of van tiles and a wheel under each end, so the crew standing in it
 * stays in view.
 */
export function vanBoxes(van: readonly Box[]): { rails: Box[]; wheels: Box[] } {
  if (van.length === 0) return { rails: [], wheels: [] };
  const x0 = Math.min(...van.map((b) => b.x0)), x1 = Math.max(...van.map((b) => b.x1));
  const z0 = Math.min(...van.map((b) => b.z0)), z1 = Math.max(...van.map((b) => b.z1));
  const { rail, wheel } = FIXTURE.van;
  const t = 0.06;
  const long = x1 - x0 >= z1 - z0;
  const rails: Box[] = [
    { x0, x1: x1 + t, z0: z1, z1: z1 + t, h: rail },
    { x0: x1, x1: x1 + t, z0, z1, h: rail },
  ];
  const wheels: Box[] = (long ? [x0 + 0.5, x1 - 0.5] : [z0 + 0.5, z1 - 0.5]).map((c) =>
    long
      ? { x0: c - wheel, x1: c + wheel, z0: z1 + t, z1: z1 + t + 0.05, h: wheel * 2 }
      : { x0: x1 + t, x1: x1 + t + 0.05, z0: c - wheel, z1: c + wheel, h: wheel * 2 },
  );
  return { rails, wheels };
}

/** The box a prop occupies, for the cutaway check. */
export function propBox(p: Prop): Box {
  const size = PROPS[p.kind];
  const w = size.w / 2, d = ('d' in size ? size.d : size.w) / 2;
  const [hx, hz] = p.turned ? [d, w] : [w, d];
  return { x0: p.x - hx, x1: p.x + hx, z0: p.z - hz, z1: p.z + hz, h: size.h };
}

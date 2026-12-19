// One attempt at a generated museum (SPEC.md 6.2): lay out the building, put
// the target deep inside, add the ways in, security and furniture, the
// patrols and the plan omissions, and write it all as museum text in the
// format hand-made museums use, so every tool and replay reads it the same
// way. checks.ts and viability.ts decide whether the attempt is kept.

import { tuning } from '../sim/index.ts';
import type { Dir, Point } from '../sim/index.ts';
import { straightLines } from './checks.ts';
import { bounds, FEATURE_SHARE, furnish, grow, insideOf, roomOpen, type Feature } from './furnish.ts';
import { inRect, joinRooms, makeLayout, nameRooms, neighbours, OUTSIDE, PUBLIC, sharesWall, type Layout, type Rect, type RoomPlan, type SizeName } from './layout.ts';
import type { Random } from './random.ts';

export type DifficultyName = keyof typeof tuning.DIFFICULTIES;

export interface GuardPlan {
  id: string;
  facing: Dir;
  route: Point[];
  /** Tiles the patrol walks, for the no-straight-path and camping rules. */
  walks: Point[];
}

/** A museum drawn but not yet checked, in building coordinates (street along the bottom). */
export interface Draft {
  layout: Layout;
  name: string;
  target: Point;
  vault: RoomPlan;
  /** Map characters placed on top of rooms and walls: doors, fixtures and features. */
  glyphs: Map<string, string>;
  features: Feature[];
  cameras: { at: Point; facings: Dir[] }[];
  lasers: { tiles: Point[]; on: number; off: number }[];
  terminal: Point;
  wired: Point[];
  vents: Point[][];
  skylight: { climb: Point; below: Point } | null;
  vans: Point[][];
  hedges: Point[];
  guards: GuardPlan[];
  /** Fixtures left off the plan, each a list of tiles (a laser line or a partition is one item). */
  offPlan: Point[][];
}

export const key = (p: Point) => `${p.x},${p.y}`;
const parse = (k: string): Point => {
  const [x, y] = k.split(',').map(Number) as [number, number];
  return { x, y };
};
const at = (x: number, y: number): Point => ({ x, y });

/** Every tile of a room's walls that holds a door, by room. */
export function doorsByRoom(layout: Layout): Map<number, Point[]> {
  const out = new Map<number, Point[]>();
  for (const d of layout.doors) for (const id of d.rooms) if (id !== OUTSIDE) out.set(id, [...(out.get(id) ?? []), d.at]);
  return out;
}

/** Rooms by fewest doors walked from the ways in. */
function depth(layout: Layout): Map<number, number> {
  const start = layout.doors.filter((d) => d.rooms.includes(OUTSIDE)).map((d) => d.rooms.find((r) => r !== OUTSIDE)!);
  const dist = new Map(start.map((r) => [r, 0]));
  const frontier = [...start];
  while (frontier.length > 0) {
    const r = frontier.shift()!;
    for (const n of neighbours(layout, r)) {
      if (n === OUTSIDE || dist.has(n)) continue;
      dist.set(n, dist.get(r)! + 1);
      frontier.push(n);
    }
  }
  return dist;
}

/** A camera in a corner of the room on the door's wall, facing along the wall at the door and sweeping into the room. */
function cameraFor(room: Rect, door: Point, avoid: (p: Point) => boolean): { at: Point; facings: Dir[] } | null {
  const inside = insideOf(room, door);
  const horizontalWall = door.y < room.y0 || door.y > room.y1;
  const corners = horizontalWall
    ? [at(room.x0, inside.y), at(room.x1, inside.y)]
    : [at(inside.x, room.y0), at(inside.x, room.y1)];
  const inward: Dir = horizontalWall ? (door.y < room.y0 ? 'S' : 'N') : door.x < room.x0 ? 'E' : 'W';
  const options = corners
    .filter((c) => !avoid(c) && Math.abs(c.x - inside.x) + Math.abs(c.y - inside.y) >= 2 && Math.abs(c.x - inside.x) + Math.abs(c.y - inside.y) <= tuning.CAMERA_SIGHT)
    .sort((a, b) => Math.abs(a.x - inside.x) + Math.abs(a.y - inside.y) - (Math.abs(b.x - inside.x) + Math.abs(b.y - inside.y)));
  const c = options[0];
  if (!c) return null;
  const along: Dir = horizontalWall ? (c.x < inside.x ? 'E' : 'W') : c.y < inside.y ? 'S' : 'N';
  return { at: c, facings: [along, inward] };
}

/** A random tile of the room that passes the test, or null. */
function spot(rnd: Random, r: Rect, ok: (p: Point) => boolean): Point | null {
  const tiles: Point[] = [];
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) if (ok(at(x, y))) tiles.push(at(x, y));
  return tiles.length ? rnd.pick(tiles) : null;
}

/** Tiles walked by a loop of waypoints joined by straight lines. */
function walked(route: Point[]): Point[] {
  const out: Point[] = [];
  route.forEach((a, i) => {
    const b = route[(i + 1) % route.length]!;
    const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    for (let k = 0; k <= n; k++) out.push(at(a.x + Math.sign(b.x - a.x) * k, a.y + Math.sign(b.y - a.y) * k));
  });
  return out;
}

function facingTo(a: Point, b: Point): Dir {
  if (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)) return b.x >= a.x ? 'E' : 'W';
  return b.y >= a.y ? 'S' : 'N';
}

/** One attempt at a museum, or why this draw cannot make one. */
export function draftMuseum(rnd: Random, size: SizeName, difficulty: DifficultyName): Draft | string {
  const layout = makeLayout(rnd, size);
  if (typeof layout === 'string') return layout;
  const { rooms, building } = layout;
  const glyphs = new Map<string, string>();
  const reserved = new Set<string>();
  const doorTiles = () => new Set(layout.doors.map((d) => key(d.at)));
  const nearDoor = (p: Point) => layout.doors.some((d) => Math.max(Math.abs(d.at.x - p.x), Math.abs(d.at.y - p.y)) <= 1);
  const free = (p: Point) => !reserved.has(key(p)) && !nearDoor(p);

  // The target: the strong room is the deep room furthest from the ways in (6.2 step 1).
  const dist = depth(layout);
  const candidates = rooms.filter((r) => r.band === 'deep' || (r.band === 'back' && r.purpose !== 'hall' && r.purpose !== 'dock'));
  if (candidates.length === 0) return 'no room for the strong room';
  const far = Math.max(...candidates.map((r) => dist.get(r.id) ?? 0));
  const vault = rnd.pick(candidates.filter((r) => (dist.get(r.id) ?? 0) === far && r.band === 'deep').concat(candidates.filter((r) => (dist.get(r.id) ?? 0) === far)));
  vault.purpose = 'vault';
  // The strong room keeps one door.
  const vaultDoors = layout.doors.filter((d) => d.rooms.includes(vault.id));
  for (const extra of vaultDoors.slice(1)) layout.doors.splice(layout.doors.indexOf(extra), 1);
  const vaultDoor = vaultDoors[0]!;
  const before = rooms[vaultDoor.rooms.find((r) => r !== vault.id)!]!;
  // Its door is electronic (the Hacker's) or a mechanical lock (the Safecracker's); often a second door from another neighbour takes the other kind.
  vaultDoor.glyph = rnd.chance(0.5) ? 'E' : 'L';
  const side = rnd.shuffle(rooms.filter((r) => r !== before && r !== vault && r.band !== 'front' && sharesWall(r.rect, vault.rect)));
  if (side.length > 0 && rnd.chance(0.5)) joinRooms(rnd, layout.doors, vault, side[0]!, vaultDoor.glyph === 'E' ? 'L' : 'E');
  nameRooms(rnd, layout);
  // Gallery doors only between public rooms, now that the strong room is chosen.
  for (const d of layout.doors) {
    if (d.glyph === 'G' && !d.rooms.every((r) => r !== OUTSIDE && PUBLIC.has(rooms[r]!.purpose))) d.glyph = '+';
  }

  const target = spot(rnd, grow(vault.rect, -1).x0 <= grow(vault.rect, -1).x1 && grow(vault.rect, -1).y0 <= grow(vault.rect, -1).y1 ? grow(vault.rect, -1) : vault.rect, free);
  if (!target) return 'no spot for the target';
  reserved.add(key(target));
  glyphs.set(key(target), 'T');

  // The security room's terminal works every device in the building (section 4).
  const security = rooms.find((r) => r.purpose === 'security');
  if (!security) return 'no security office';
  const terminal = spot(rnd, security.rect, (p) => free(p) && (p.x === security.rect.x0 || p.x === security.rect.x1 || p.y === security.rect.y0 || p.y === security.rect.y1));
  if (!terminal) return 'no spot for the security terminal';
  reserved.add(key(terminal));
  glyphs.set(key(terminal), 'S');
  const wired: Point[] = [];

  // An electronic door is wired to the terminal, with a vent round it for the Acrobat (section 5).
  const vents: Point[][] = [];
  for (const d of layout.doors.filter((x) => x.glyph === 'E')) {
    wired.push(d.at);
    const outside = rooms[d.rooms.find((r) => r !== vault.id)!]!;
    const a = spot(rnd, outside.rect, free);
    const b = spot(rnd, vault.rect, free);
    if (!a || !b) return 'no spot for a vent';
    vents.push([a, b]);
    reserved.add(key(a));
    reserved.add(key(b));
  }
  // Now and then a deep store or the archive is locked too.
  for (const d of layout.doors) {
    const r = d.rooms.map((id) => rooms[id]).find((x) => x && x !== vault && x.band === 'deep');
    if (r && d.glyph === '+' && rnd.chance(0.3)) d.glyph = 'L';
  }

  // Cameras: often one on an electronic strong room door. A camera or a lit laser on every route asks for the
  // Hacker (the Grifter and the Acrobat pass them only themselves, and the case needs the Safecracker or the
  // Forger), and one at the front door shuts that way for every trio (the terminal that loops it is inside), so
  // the grounds guard watches the front door, the strong room's camera goes only on an electronic door, and the
  // corridor laser only on a museum whose strong room needs the Hacker anyway, or half the time otherwise.
  const cameras: Draft['cameras'] = [];
  const placeCamera = (room: RoomPlan, door: Point) => {
    const c = cameraFor(room.rect, door, (p) => !free(p));
    if (!c) return false;
    cameras.push(c);
    reserved.add(key(c.at));
    glyphs.set(key(c.at), 'C');
    wired.push(c.at);
    return true;
  };
  if (vaultDoor.glyph === 'E' && rnd.chance(0.6)) placeCamera(before, vaultDoor.at);

  // A laser line across the corridor just inside the service end (section 5).
  const lasers: Draft['lasers'] = [];
  const corridor = rooms.find((r) => r.purpose === 'corridor')!;
  const dock = rooms.find((r) => r.purpose === 'dock')!;
  const dockDoor = layout.doors.find((d) => d.rooms.includes(dock.id) && d.rooms.includes(corridor.id));
  if (dockDoor && rnd.chance(vaultDoor.glyph === 'E' ? 0.8 : 0.5)) {
    const x = dockDoor.at.x - layout.serviceSide * 2;
    const tiles = [at(x, corridor.rect.y0), at(x, corridor.rect.y1)];
    const wallsClear = layout.doors.every((d) => Math.abs(d.at.x - x) > 0 || !(d.at.y === corridor.rect.y0 - 1 || d.at.y === corridor.rect.y1 + 1));
    if (wallsClear && tiles.every((p) => !reserved.has(key(p)))) {
      const [lo, hi] = tuning.LASER_CYCLE;
      lasers.push({ tiles, on: rnd.int(lo, hi), off: rnd.int(lo, hi) });
      for (const p of tiles) reserved.add(key(p));
      wired.push(tiles[0]!);
    }
  }

  // The skylight: a climb point on the grounds against a back wall, over a room that is not the strong room.
  let skylight: Draft['skylight'] = null;
  // The tile above a room's back wall is grounds when the wall is an outer wall or a step in the outline.
  const outdoors = (p: Point) => p.y < building.y0 || layout.notches.some((n) => inRect(n, p));
  const under = rnd.shuffle(rooms.filter((r) => r !== vault && r.purpose !== 'dock' && r.purpose !== 'corridor' && outdoors(at(r.rect.x0, r.rect.y0 - 2))));
  for (const r of under) {
    const x = rnd.int(r.rect.x0, r.rect.x1);
    const climb = at(x, r.rect.y0 - 2);
    const below = spot(rnd, r.rect, free);
    if (!below || !outdoors(climb)) continue;
    skylight = { climb, below };
    reserved.add(key(below));
    break;
  }
  if (!skylight) return 'no spot for a skylight';

  // Furniture.
  const doors = doorsByRoom(layout);
  const furnished = furnish(rnd, rooms, doors, reserved);
  if (!furnished) return 'no centrepiece fits a gallery';
  const features = furnished.features;
  for (const f of features) {
    reserved.add(key(f.at));
    glyphs.set(key(f.at), f.glyph);
  }

  // Patrols: one guard on the grounds, then the corridor, then rooms with a centrepiece, nearest the strong room first.
  const preset = tuning.MUSEUM_SIZES[size];
  const count = preset.guards[difficulty];
  const guards: GuardPlan[] = [];
  const blocked = (p: Point) => reserved.has(key(p)) || doorTiles().has(key(p));
  const add = (route: Point[]) => {
    if (route.some(blocked) || guards.some((g) => g.route.some((p) => key(p) === key(route[0]!)))) return false;
    guards.push({ id: `g${guards.length + 1}`, facing: facingTo(route[0]!, route[1] ?? route[0]!), route, walks: walked(route) });
    return true;
  };
  const frontY = building.y1 + 2;
  add([at(Math.max(1, layout.front.x - 6), frontY), at(Math.min(layout.width - 2, layout.front.x + 6), frontY)]);
  const cy = rnd.chance(0.5) ? corridor.rect.y0 : corridor.rect.y1;
  if (guards.length < count) add([at(corridor.rect.x0 + 1, cy), at(corridor.rect.x1 - 1, cy)]);
  const looped = [...furnished.loops.keys()]
    .map((id) => rooms[id]!)
    .sort((a, b) => Math.abs(a.rect.x0 - vault.rect.x0) + Math.abs(a.rect.y0 - vault.rect.y0) - (Math.abs(b.rect.x0 - vault.rect.x0) + Math.abs(b.rect.y0 - vault.rect.y0)));
  for (const r of looped) {
    if (guards.length >= count) break;
    const b = furnished.loops.get(r.id)!;
    const corners = b.x0 === b.x1 || b.y0 === b.y1 ? [at(b.x0, b.y0), at(b.x1, b.y1)] : [at(b.x0, b.y0), at(b.x1, b.y0), at(b.x1, b.y1), at(b.x0, b.y1)];
    add(rnd.chance(0.5) ? corners : corners.reverse());
  }
  // Any guards left walk a loop a tile in from the walls of the other rooms, nearest the strong room first.
  const nearest = (r: RoomPlan) => Math.abs(r.rect.x0 - vault.rect.x0) + Math.abs(r.rect.y0 - vault.rect.y0);
  for (const r of [...rooms].sort((a, b) => nearest(a) - nearest(b))) {
    if (guards.length >= count) break;
    const b = grow(r.rect, -1);
    if (r === vault || furnished.loops.has(r.id) || r.purpose === 'corridor' || b.x0 >= b.x1 || b.y0 >= b.y1) continue;
    add([at(b.x0, b.y0), at(b.x1, b.y0), at(b.x1, b.y1), at(b.x0, b.y1)]);
  }
  if (guards.length < count) return 'no beat for every guard';

  // Benches where a patrol passes: low cover only within reach of a patrol, so nobody camps (fairness rule 5).
  const walkedTiles = guards.flatMap((g) => g.walks);
  for (const r of rooms) {
    if (!(r.purpose === 'gallery' || r.purpose === 'hall') || !rnd.chance(0.5)) continue;
    const loop = furnished.loops.get(r.id);
    if (!loop) continue;
    const b = loop.y1 + 2 <= r.rect.y1 ? [at(loop.x0 + 1, loop.y1 + 2), at(loop.x0 + 2, loop.y1 + 2)] : [];
    const bench = b.filter((p) => inRect(r.rect, p) && free(p));
    if (bench.length !== 2) continue;
    const share = features.filter((f) => f.room === r.id).length + 2 <= Math.floor((r.rect.x1 - r.rect.x0 + 1) * (r.rect.y1 - r.rect.y0 + 1) * 0.15);
    const watched = bench.every((p) => walkedTiles.some((w) => Math.max(Math.abs(w.x - p.x), Math.abs(w.y - p.y)) <= tuning.LOW_COVER_RANGE - 1));
    if (!share || !watched) continue;
    for (const p of bench) {
      features.push({ at: p, glyph: 'B', room: r.id });
      reserved.add(key(p));
      glyphs.set(key(p), 'B');
    }
  }

  // Display islands with no patrol near become sculptures, so nobody camps behind the glass (fairness rule 5).
  const nearPatrol = (p: Point) => walkedTiles.some((w) => Math.max(Math.abs(w.x - p.x), Math.abs(w.y - p.y)) <= tuning.LOW_COVER_RANGE);
  for (const f of features) {
    if (f.glyph !== 'Q' || [at(f.at.x + 1, f.at.y), at(f.at.x - 1, f.at.y), at(f.at.x, f.at.y + 1), at(f.at.x, f.at.y - 1)].every(nearPatrol)) continue;
    f.glyph = 'P';
    glyphs.set(key(f.at), 'P');
  }

  // No straight path (Room features design): a column on any straight line between two doors of a big room that nothing breaks.
  for (const r of rooms) {
    if (r.purpose === 'corridor' || !PUBLIC.has(r.purpose)) continue;
    for (const line of straightLines({ features, guards }, r.rect, doors.get(r.id) ?? [])) {
      const mid = [...line.slice(Math.floor(line.length / 2)), ...line.slice(0, Math.floor(line.length / 2)).reverse()];
      const room = features.filter((f) => f.room === r.id);
      const ok = (p: Point) =>
        free(p) &&
        room.length + 1 <= Math.floor((r.rect.x1 - r.rect.x0 + 1) * (r.rect.y1 - r.rect.y0 + 1) * FEATURE_SHARE) &&
        roomOpen(r.rect, new Set([...reserved].filter((k) => inRect(r.rect, parse(k))).concat(key(p))), (doors.get(r.id) ?? []).map((d) => insideOf(r.rect, d)));
      const p = mid.find(ok);
      if (!p) return 'no column breaks a straight path';
      features.push({ at: p, glyph: 'I', room: r.id });
      reserved.add(key(p));
      glyphs.set(key(p), 'I');
    }
  }

  // Vans: two or three places on the street, each nearer a different way in (6.2 step 2).
  const vans: Point[][] = [];
  const wants = [layout.front.x, layout.service.x + layout.serviceSide * 2, skylight.climb.x];
  for (const x of wants) {
    const x0 = Math.max(0, Math.min(layout.width - 3, x - 1));
    if (vans.some((v) => Math.abs(v[0]!.x - x0) < 7)) continue;
    vans.push([at(x0, layout.streetY), at(x0 + 1, layout.streetY), at(x0 + 2, layout.streetY)]);
  }
  if (vans.length < 2) return 'fewer than two van positions';

  // A few hedges on the front lawn, clear of the doors and the patrol.
  const hedges: Point[] = [];
  for (const side of [-1, 1]) {
    const x = side === -1 ? building.x0 + rnd.int(0, 2) : building.x1 - rnd.int(2, 4);
    const y = building.y1 + rnd.int(3, Math.max(3, layout.streetY - building.y1 - 2));
    const row = [at(x, y), at(x + 1, y), at(x + 2, y)];
    if (row.every((p) => p.y < layout.streetY - 1 && p.y !== frontY && Math.abs(p.x - layout.front.x) > 2 && p.x > 0 && p.x < layout.width - 1)) hedges.push(...row);
  }

  // Plan omissions (6.2 step 7): up to the difficulty's budget, from cameras, lasers, inside locked doors and room features.
  const items: Point[][] = [
    ...cameras.map((c) => [c.at]),
    ...lasers.map((l) => l.tiles),
    ...layout.doors.filter((d) => (d.glyph === 'L' || d.glyph === 'E') && !d.rooms.includes(OUTSIDE)).map((d) => [d.at]),
    ...groupFeatures(features),
  ];
  // The budget counts fixtures, so a laser line or a partition costs one per tile.
  const most = tuning.DIFFICULTIES[difficulty].offPlan;
  const budget = rnd.int(Math.max(0, most - 1), most);
  const offPlan: Point[][] = [];
  for (const item of rnd.shuffle(items)) if (offPlan.flat().length + item.length <= budget) offPlan.push(item);

  // Doors go in the glyph map last.
  for (const d of layout.doors) glyphs.set(key(d.at), d.glyph);

  return {
    layout,
    name: museumName(rnd),
    target,
    vault,
    glyphs,
    features,
    cameras,
    lasers,
    terminal,
    wired,
    vents,
    skylight,
    vans,
    hedges,
    guards,
    offPlan,
  };
}

/** Room features that read as one piece: touching tiles of the same kind in the same room. */
function groupFeatures(features: Feature[]): Point[][] {
  const groups: Point[][] = [];
  const done = new Set<string>();
  for (const f of features) {
    if (done.has(key(f.at))) continue;
    const group = [f.at];
    done.add(key(f.at));
    for (let i = 0; i < group.length; i++) {
      const p = group[i]!;
      for (const g of features) {
        if (done.has(key(g.at)) || g.glyph !== f.glyph || g.room !== f.room || Math.abs(g.at.x - p.x) + Math.abs(g.at.y - p.y) !== 1) continue;
        done.add(key(g.at));
        group.push(g.at);
      }
    }
    groups.push(group);
  }
  return groups;
}

const NAME_START = ['Ash', 'Bram', 'Cal', 'Dun', 'Fen', 'Gar', 'Hesk', 'Kes', 'Lor', 'Marl', 'Quill', 'Rook', 'Sel', 'Tarn', 'Vell', 'Wend', 'Yarr'];
const NAME_END = ['ford', 'mere', 'cote', 'holm', 'stead', 'wick', 'combe', 'garth'];
const NAME_KIND = ['Collection', 'Museum', 'Gallery', 'Institute', 'House'];

function museumName(rnd: Random): string {
  return `The ${rnd.pick(NAME_START)}${rnd.pick(NAME_END)} ${rnd.pick(NAME_KIND)}`;
}

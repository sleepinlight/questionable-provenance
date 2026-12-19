// Room features for a generated museum (Room features design, Andy): one
// centrepiece in every gallery or hall at least 6 by 6 (a colonnade, an
// island with an optional rope ring, or a partition spine), columns in the
// lobby, nothing in corridors and service rooms. Features cover at most
// FEATURE_SHARE of a room's floor, never stand next to a door, and never cut
// off a floor tile.

import type { Point } from '../sim/index.ts';
import { area, inRect, type Rect, type RoomPlan } from './layout.ts';
import type { Random } from './random.ts';

/** Features cover at most this share of a room's floor (Room features design). */
export const FEATURE_SHARE = 0.15;
/** A gallery or hall at least this many tiles each way gets exactly one centrepiece. */
export const CENTREPIECE_ROOM = 6;

export interface Feature {
  at: Point;
  /** I column, H partition, P sculpture, B bench, Q display island, : rope. */
  glyph: 'I' | 'H' | 'P' | 'B' | 'Q' | ':';
  room: number;
}

export interface Furnished {
  features: Feature[];
  /** Per room with a centrepiece: the box round it a patrol loops, inside the room. */
  loops: Map<number, Rect>;
}

const key = (p: Point) => `${p.x},${p.y}`;

/**
 * True if every floor tile of the room is reachable from its first door
 * with these tiles blocked: furniture never cuts a tile off (fairness rule 3).
 */
export function roomOpen(room: Rect, blocked: Set<string>, doorInside: Point[]): boolean {
  const free = (p: Point) => inRect(room, p) && !blocked.has(key(p));
  const start = doorInside.find(free);
  if (!start) return false;
  const seen = new Set([key(start)]);
  const frontier = [start];
  while (frontier.length > 0) {
    const p = frontier.pop()!;
    for (const q of [
      { x: p.x + 1, y: p.y },
      { x: p.x - 1, y: p.y },
      { x: p.x, y: p.y + 1 },
      { x: p.x, y: p.y - 1 },
    ]) {
      if (!free(q) || seen.has(key(q))) continue;
      seen.add(key(q));
      frontier.push(q);
    }
  }
  let floor = 0;
  for (let y = room.y0; y <= room.y1; y++) for (let x = room.x0; x <= room.x1; x++) if (free({ x, y })) floor += 1;
  return seen.size === floor && doorInside.every((d) => seen.has(key(d)));
}

/** The tile inside `room` next to a door tile. */
export function insideOf(room: Rect, door: Point): Point {
  for (const q of [
    { x: door.x + 1, y: door.y },
    { x: door.x - 1, y: door.y },
    { x: door.x, y: door.y + 1 },
    { x: door.x, y: door.y - 1 },
  ]) {
    if (inRect(room, q)) return q;
  }
  throw new Error(`door ${door.x},${door.y} is not on the room's wall`);
}

/**
 * Furnish every room. `reserved` holds tiles already taken by fixtures
 * (cases, cameras, terminals, vents, lasers, skylights); `doors` the door
 * tiles of each room.
 */
export function furnish(rnd: Random, rooms: RoomPlan[], doors: Map<number, Point[]>, reserved: Set<string>): Furnished | null {
  const features: Feature[] = [];
  const loops = new Map<number, Rect>();
  for (const room of rooms) {
    const r = room.rect;
    const w = r.x1 - r.x0 + 1;
    const h = r.y1 - r.y0 + 1;
    const roomDoors = doors.get(room.id) ?? [];
    const nearDoor = (p: Point) => roomDoors.some((d) => Math.max(Math.abs(d.x - p.x), Math.abs(d.y - p.y)) <= 1);
    const blockedHere = new Set([...reserved].filter((k) => {
      const [x, y] = k.split(',').map(Number) as [number, number];
      return inRect(r, { x, y });
    }));
    const ok = (tiles: Feature[]) =>
      tiles.length <= Math.floor(area(r) * FEATURE_SHARE) &&
      tiles.every((f) => inRect(r, f.at) && !nearDoor(f.at) && !reserved.has(key(f.at))) &&
      roomOpen(r, new Set([...blockedHere, ...tiles.map((f) => key(f.at))]), roomDoors.map((d) => insideOf(r, d)));
    const make = (glyph: Feature['glyph'], pts: Point[]) => pts.map((at) => ({ at, glyph, room: room.id }));
    const cx = Math.floor((r.x0 + r.x1) / 2);
    const cy = Math.floor((r.y0 + r.y1) / 2);
    const long: 'x' | 'y' = w >= h ? 'x' : 'y';

    if ((room.purpose === 'hall' || room.purpose === 'gallery') && w >= CENTREPIECE_ROOM && h >= CENTREPIECE_ROOM) {
      // Exactly one centrepiece: try the kinds in a seeded order until one fits.
      const tries: (() => { tiles: Feature[]; box: Rect } | null)[] = [
        () => {
          // A colonnade: one row of columns three apart along the room's long axis.
          const pts: Point[] = [];
          if (long === 'x') for (let x = r.x0 + 2; x <= r.x1 - 2; x += 3) pts.push({ x, y: cy });
          else for (let y = r.y0 + 2; y <= r.y1 - 2; y += 3) pts.push({ x: cx, y });
          if (pts.length < 2) return null;
          const tiles = make('I', pts);
          return { tiles, box: bounds(pts) };
        },
        () => {
          // An island: a sculpture (1 or 2 by 2) or a vitrine, with an optional rope ring with two gaps.
          const big = w >= 8 && h >= 8 && rnd.chance(0.5);
          const core: Point[] = big ? [{ x: cx, y: cy }, { x: cx + 1, y: cy }, { x: cx, y: cy + 1 }, { x: cx + 1, y: cy + 1 }] : [{ x: cx, y: cy }];
          const glyph = rnd.chance(0.3) ? 'Q' : 'P';
          let tiles = make(glyph, core);
          let box = bounds(core);
          if (rnd.chance(0.6)) {
            const ring = ringAround(box);
            const ropes = make(':', ring.tiles);
            if (ok([...tiles, ...ropes])) {
              tiles = [...tiles, ...ropes];
              box = ring.box;
            }
          }
          return { tiles, box };
        },
        () => {
          // A partition spine down the middle of the long axis, open at both ends.
          const len = Math.min(6, (long === 'x' ? w : h) - 4);
          if (len < 2) return null;
          const pts: Point[] = [];
          const start = (long === 'x' ? cx : cy) - Math.floor(len / 2) + 1;
          for (let i = 0; i < len; i++) pts.push(long === 'x' ? { x: start + i, y: cy } : { x: cx, y: start + i });
          return { tiles: make('H', pts), box: bounds(pts) };
        },
      ];
      let placed = false;
      for (const t of rnd.shuffle(tries)) {
        const c = t();
        if (!c || !ok(c.tiles)) continue;
        features.push(...c.tiles);
        loops.set(room.id, clampBox(grow(c.box, 1), r));
        placed = true;
        break;
      }
      if (!placed) return null;
    } else if (room.purpose === 'lobby' && w >= 5 && h >= 3) {
      // Lobbies get columns, in rows three apart.
      const pts: Point[] = [];
      const rows = h >= 6 ? [r.y0 + 1, r.y1 - 1] : [cy];
      for (const y of rows) for (let x = r.x0 + 1; x <= r.x1 - 1; x += 3) pts.push({ x, y });
      const tiles = make('I', pts).filter((f) => !nearDoor(f.at));
      // Drop columns until the lobby stays open and under the share.
      while (tiles.length > 0 && !ok(tiles)) tiles.splice(rnd.int(0, tiles.length - 1), 1);
      features.push(...tiles);
      if (tiles.length > 0) loops.set(room.id, clampBox(grow(bounds(tiles.map((f) => f.at)), 1), r));
    }
  }
  return { features, loops };
}

export function bounds(pts: Point[]): Rect {
  return {
    x0: Math.min(...pts.map((p) => p.x)),
    y0: Math.min(...pts.map((p) => p.y)),
    x1: Math.max(...pts.map((p) => p.x)),
    y1: Math.max(...pts.map((p) => p.y)),
  };
}

export const grow = (b: Rect, n: number): Rect => ({ x0: b.x0 - n, y0: b.y0 - n, x1: b.x1 + n, y1: b.y1 + n });

const clampBox = (b: Rect, r: Rect): Rect => ({ x0: Math.max(b.x0, r.x0), y0: Math.max(b.y0, r.y0), x1: Math.min(b.x1, r.x1), y1: Math.min(b.y1, r.y1) });

/** A rope ring one tile out from the box, with a gap in the middle of the left and right sides (fairness rule 3: at least two gaps). */
function ringAround(box: Rect): { tiles: Point[]; box: Rect } {
  const g = grow(box, 1);
  const tiles: Point[] = [];
  const midY = Math.floor((g.y0 + g.y1) / 2);
  for (let x = g.x0; x <= g.x1; x++) tiles.push({ x, y: g.y0 }, { x, y: g.y1 });
  for (let y = g.y0 + 1; y < g.y1; y++) if (y !== midY) tiles.push({ x: g.x0, y }, { x: g.x1, y });
  return { tiles, box: g };
}

// The building plan (SPEC.md 6.2 step 1): a circulation skeleton of a lobby
// on the street side, a long corridor behind it and a large central hall off
// the corridor, with galleries of mixed sizes hanging off them, service rooms
// tucked between, the strong room and stores deep inside and the loading dock
// at the service end. A corner room is left unbuilt, so the outline has a
// notch. Doors join rooms the way a visitor or the staff would walk.
//
// Built with the street along the bottom; emit.ts may mirror the finished
// museum so the street runs along the top and the service end swaps sides.

import { tuning } from '../sim/index.ts';
import type { Point } from '../sim/index.ts';
import type { Random } from './random.ts';

export type Purpose = 'lobby' | 'corridor' | 'hall' | 'gallery' | 'shop' | 'cafe' | 'office' | 'security' | 'store' | 'archive' | 'vault' | 'dock';

/** Rooms the public walks through: doors between two of them are gallery doors (3.1). */
export const PUBLIC: ReadonlySet<Purpose> = new Set<Purpose>(['lobby', 'corridor', 'hall', 'gallery', 'shop', 'cafe']);

/** Floor tiles of a room, both corners included. */
export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface RoomPlan {
  id: number;
  rect: Rect;
  purpose: Purpose;
  name: string;
  /** Where the room sits: the street side, the corridor, the row behind it, or deep inside. */
  band: 'front' | 'corridor' | 'back' | 'deep';
}

/** Outside the building: the grounds, the street and the van. */
export const OUTSIDE = -1;

export interface DoorPlan {
  at: Point;
  /** The two rooms it joins; OUTSIDE for a door to the grounds. */
  rooms: [number, number];
  /** + plain, G gallery door, L locked, E locked electronic. */
  glyph: '+' | 'G' | 'L' | 'E';
}

export interface Layout {
  width: number;
  height: number;
  /** The outer walls' bounding box. */
  building: Rect;
  rooms: RoomPlan[];
  /** Rooms left unbuilt for the notch: their floor and the walls only they used become grounds. */
  notches: Rect[];
  doors: DoorPlan[];
  /** The street rows and the row the vans park on. */
  streetY: number;
  /** The way in from the street (the lobby's door) and the locked service door. */
  front: Point;
  service: Point;
  /** The service end: -1 for the left side of the building, 1 for the right. */
  serviceSide: -1 | 1;
}

export type SizeName = keyof typeof tuning.MUSEUM_SIZES;

const width = (r: Rect) => r.x1 - r.x0 + 1;
const height = (r: Rect) => r.y1 - r.y0 + 1;
export const area = (r: Rect) => width(r) * height(r);
export const inRect = (r: Rect, p: Point) => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;

/**
 * Widths for k or more rooms side by side filling `total` tiles with one
 * wall tile between each pair, each at least `min` wide, and no two
 * neighbours the same width (6.2: no two neighbouring rooms the same size).
 */
function splitWidths(rnd: Random, total: number, min: number, max: number, avoid: number | null): number[] | null {
  if (total < min) return null;
  const out: number[] = [];
  let left = total;
  while (left > 0) {
    if (left <= max && (left < min * 2 + 1 || rnd.chance(0.35)) && left !== out.at(-1) && left !== (out.length === 0 ? avoid : null)) {
      out.push(left);
      return out;
    }
    const most = Math.min(max, left - min - 1);
    if (most < min) return null;
    const options = [];
    for (let w = min; w <= most; w++) if (w !== out.at(-1) && !(out.length === 0 && w === avoid) && left - w - 1 !== w) options.push(w);
    if (options.length === 0) return null;
    const w = rnd.pick(options);
    out.push(w);
    left -= w + 1;
  }
  return out;
}

/** The first answer of up to five tries. */
function retry<T>(f: () => T | null): T | null {
  for (let i = 0; i < 5; i++) {
    const v = f();
    if (v) return v;
  }
  return null;
}

const NAMES: Record<Purpose, readonly string[]> = {
  lobby: ['Entrance Hall', 'Foyer', 'Lobby'],
  corridor: ['Long Corridor', 'Gallery Walk', 'Main Corridor'],
  hall: ['Great Hall', 'Atrium', 'Central Court', 'Rotunda'],
  gallery: ['Print Room', 'Modern Wing', 'Sculpture Court', 'Portrait Gallery', 'Textile Room', 'Ceramics Gallery', 'Map Room', 'Drawing Room', 'Small Gallery', 'Photography Room', 'Glass Room', 'Founders Gallery', 'Colour Room', 'Bequest Gallery'],
  shop: ['Gift Shop', 'Bookshop'],
  cafe: ['Cafe', 'Tea Room'],
  office: ['Cloakroom', 'Staff Room', 'Ticket Office', 'Education Room', 'First Aid Room', 'Members Room', 'Volunteers Room'],
  security: ['Security Office'],
  store: ['Picture Store', 'Frame Store', 'Crate Store', 'Conservation Store', 'Paper Store', 'Packing Room', 'Workshop', 'Plant Room', 'Textile Store', 'Plinth Store'],
  archive: ['Archive', 'Records Room', 'Library', 'Photo Archive'],
  vault: ['Strong Room', 'Vault', 'Treasury'],
  dock: ['Loading Dock'],
};

/** A building plan for this size, or why this draw cannot make one; the caller draws again. */
export function makeLayout(rnd: Random, size: SizeName): Layout | string {
  const preset = tuning.MUSEUM_SIZES[size];
  const bw = rnd.int(preset.building.width[0], preset.building.width[1]);
  const bh = rnd.int(preset.building.height[0], preset.building.height[1]);
  const [gMin, gMax] = tuning.GROUNDS;
  const gl = rnd.int(gMin, gMax);
  const gr = rnd.int(gMin, gMax);
  const gb = rnd.int(gMin, gMax);
  const gf = rnd.int(gMin, gMax);
  const W = gl + bw + gr;
  const H = gb + bh + gf + 2;
  const building: Rect = { x0: gl, y0: gb, x1: gl + bw - 1, y1: gb + bh - 1 };
  const ix0 = building.x0 + 1;
  const ix1 = building.x1 - 1;
  const iy0 = building.y0 + 1;
  const iy1 = building.y1 - 1;
  const ih = iy1 - iy0 + 1;
  const iw = ix1 - ix0 + 1;

  // Bands from the back: the back rooms, a wall, a corridor two tiles wide, a wall, the street-side rooms.
  const fd = Math.max(3, Math.round(ih * 0.3) + rnd.int(-1, 0));
  const bd = ih - fd - 4;
  if (bd < 4) return 'the back rooms are too shallow';
  const cy0 = iy0 + bd + 1;
  const fy0 = cy0 + 3;
  const serviceSide: -1 | 1 = rnd.chance(0.5) ? -1 : 1;

  const rooms: RoomPlan[] = [];
  const add = (rect: Rect, purpose: Purpose, band: RoomPlan['band']) => {
    const room = { id: rooms.length, rect, purpose, name: '', band };
    rooms.push(room);
    return room;
  };

  // The corridor runs the whole width; the hall stands behind it near the middle.
  const corridor = add({ x0: ix0, y0: cy0, x1: ix1, y1: cy0 + 1 }, 'corridor', 'corridor');
  const hw = rnd.int(7, Math.max(7, Math.min(12, Math.floor(iw / 3))));
  const hx0 = Math.max(ix0 + 4, Math.min(ix1 - hw - 3, Math.round((ix0 + ix1 - hw) / 2) + rnd.int(-3, 3)));
  const hall = add({ x0: hx0, y0: iy0, x1: hx0 + hw - 1, y1: iy0 + bd - 1 }, 'hall', 'back');

  // Columns either side of the hall: one room deep, or a room on the corridor with a deep room behind it.
  const canSplit = bd >= 7;
  const split = size === 'game night' ? 0.85 : 0.65;
  let ok = true;
  const columns = (x0: number, x1: number, fromHall: 1 | -1): boolean => {
    const widths = retry(() => splitWidths(rnd, x1 - x0 + 1, 3, size === 'game night' ? 7 : 9, hw));
    if (!widths) return false;
    // Lay them out from the hall outwards so the outermost column is the end of the building.
    let x = fromHall === 1 ? x0 : x1;
    widths.forEach((w, i) => {
      const r: Rect = fromHall === 1 ? { x0: x, y0: iy0, x1: x + w - 1, y1: iy0 + bd - 1 } : { x0: x - w + 1, y0: iy0, x1: x, y1: iy0 + bd - 1 };
      x += fromHall * (w + 1);
      const outermost = i === widths.length - 1;
      const service = outermost && fromHall === serviceSide;
      // A loading dock stays under tuning.STRAIGHT_PATH_ROOM across, so its two doors need no furniture between them.
      if (service && w >= 8) ok = false;
      if (canSplit && (rnd.chance(split) || w <= 4 || (service && bd >= 8))) {
        const df = rnd.int(3, bd - 4);
        add({ ...r, y0: r.y1 - df + 1 }, service ? 'dock' : w <= 4 ? 'store' : 'gallery', 'back');
        add({ ...r, y1: r.y1 - df - 1 }, w <= 4 ? 'store' : 'archive', 'deep');
      } else add(r, service ? 'dock' : w <= 4 ? 'store' : 'gallery', 'back');
    });
    return ok;
  };
  if (!columns(ix0, hx0 - 2, -1) || !columns(hall.rect.x1 + 2, ix1, 1)) return 'the back rooms do not divide';

  // The street side: the lobby under the hall, with smaller rooms either side.
  const lw = rnd.int(5, Math.min(9, Math.floor(iw / 3)));
  const lx0 = Math.max(ix0 + 4, Math.min(ix1 - lw - 3, Math.round((hx0 + hall.rect.x1 - lw) / 2) + rnd.int(-2, 2)));
  const lobby = add({ x0: lx0, y0: fy0, x1: lx0 + lw - 1, y1: iy1 }, 'lobby', 'front');
  for (const [x0, x1, side] of [[ix0, lx0 - 2, -1], [lobby.rect.x1 + 2, ix1, 1]] as const) {
    const widths = retry(() => splitWidths(rnd, x1 - x0 + 1, 3, size === 'game night' ? 6 : 8, lw));
    if (!widths) return 'the street-side rooms do not divide';
    let x = side === 1 ? x0 : x1;
    widths.forEach((w, i) => {
      const r: Rect = side === 1 ? { x0: x, y0: fy0, x1: x + w - 1, y1: iy1 } : { x0: x - w + 1, y0: fy0, x1: x, y1: iy1 };
      x += side * (w + 1);
      const purpose: Purpose =
        side === serviceSide && i === widths.length - 1 ? 'security' : i === 0 && w >= 6 ? rnd.pick(['gallery', 'shop', 'cafe'] as const) : i === 0 && w >= 5 ? 'shop' : 'office';
      add(r, purpose, 'front');
    });
  }

  // The notch: leave out a corner room at the end away from the service side.
  const corner = (r: RoomPlan) => (serviceSide === 1 ? r.rect.x0 === ix0 : r.rect.x1 === ix1);
  const notchable = rooms.filter((r) => corner(r) && ((r.band === 'front' && r.purpose !== 'security') || r.band === 'deep' || (r.band === 'back' && !canSplit)));
  if (notchable.length === 0) return 'no corner room to leave out for the notch';
  const notch = rnd.pick(notchable);
  rooms.splice(rooms.indexOf(notch), 1);
  rooms.forEach((r, i) => (r.id = i));
  const notches: Rect[] = [notch.rect];

  // A stepped outline: some rooms on the street side and along the back stop short of the outer wall, so the facade is not one straight line.
  for (const r of rooms) {
    if (r.purpose === 'lobby' || r.purpose === 'dock') continue;
    const h = r.rect.y1 - r.rect.y0 + 1;
    const cut = rnd.chance(0.45) ? rnd.int(1, Math.max(1, Math.min(2, h - 3))) : 0;
    if (cut === 0 || h - cut < 3) continue;
    if (r.band === 'front') {
      r.rect = { ...r.rect, y1: r.rect.y1 - cut };
      notches.push({ x0: r.rect.x0, y0: r.rect.y1 + 2, x1: r.rect.x1, y1: building.y1 });
    } else if ((r.band === 'deep' || r.band === 'back') && r.rect.y0 === iy0 && r.purpose !== 'hall') {
      r.rect = { ...r.rect, y0: r.rect.y0 + cut };
      notches.push({ x0: r.rect.x0, y0: building.y0, x1: r.rect.x1, y1: r.rect.y0 - 2 });
    }
  }
  const count = rooms.length;
  if (count < preset.rooms[0] || count > preset.rooms[1]) return `${count} rooms`;

  // Doors.
  const doors: DoorPlan[] = [];
  const join = (a: RoomPlan, b: RoomPlan, glyph?: DoorPlan['glyph']) => joinRooms(rnd, doors, a, b, glyph);
  const touches = (a: RoomPlan, b: RoomPlan) => sharesWall(a.rect, b.rect);

  if (!join(lobby, corridor)) return 'the lobby cannot open onto the corridor';
  if (lw >= 7 && rnd.chance(0.5)) join(lobby, corridor);
  for (const r of rooms) {
    if (r === lobby || r === corridor) continue;
    if (r.band === 'front') {
      // Rooms beside the lobby open from it; the rest from the corridor.
      if (!((r.purpose !== 'security' && touches(r, lobby) && join(r, lobby)) || join(r, corridor))) return 'a street-side room has no door';
    } else if (r.band === 'back') {
      if (!join(r, corridor)) return 'a back room has no door';
      if (r === hall && hw >= 9 && rnd.chance(0.6)) join(r, corridor);
    } else {
      // A deep room opens from the room in front of it, else from a neighbour.
      const front = rooms.find((o) => o.band === 'back' && o !== hall && touches(o, r) && o.rect.x0 === r.rect.x0);
      const other = rooms.find((o) => o.band !== 'front' && o.band !== 'corridor' && touches(o, r));
      if (!((front && join(r, front)) || (other && join(r, other)))) return 'a deep room has no door';
    }
  }
  // Doors between neighbouring public rooms behind the corridor, so routes can loop.
  for (const a of rooms) {
    for (const b of rooms) {
      if (a.id < b.id && a.band === 'back' && b.band === 'back' && PUBLIC.has(a.purpose) && PUBLIC.has(b.purpose) && touches(a, b) && rnd.chance(0.6)) join(a, b);
    }
  }

  // The ways in: the front door into the lobby and the locked service door into the dock.
  const front: Point = { x: rnd.int(lobby.rect.x0 + 1, lobby.rect.x1 - 1), y: building.y1 };
  doors.push({ at: front, rooms: [lobby.id, OUTSIDE], glyph: '+' });
  const dock = rooms.find((r) => r.purpose === 'dock');
  if (!dock) return 'no loading dock';
  const service: Point = { x: serviceSide === 1 ? building.x1 : building.x0, y: rnd.int(dock.rect.y0 + (height(dock.rect) > 2 ? 1 : 0), dock.rect.y1 - (height(dock.rect) > 2 ? 1 : 0)) };
  doors.push({ at: service, rooms: [dock.id, OUTSIDE], glyph: 'L' });

  return { width: W, height: H, building, rooms, notches, doors, streetY: H - 2, front, service, serviceSide };
}

/** True if the two rooms have one wall tile between them along some stretch. */
export function sharesWall(a: Rect, b: Rect): boolean {
  return (
    ((a.x1 + 2 === b.x0 || b.x1 + 2 === a.x0) && Math.min(a.y1, b.y1) >= Math.max(a.y0, b.y0)) ||
    ((a.y1 + 2 === b.y0 || b.y1 + 2 === a.y0) && Math.min(a.x1, b.x1) >= Math.max(a.x0, b.x0))
  );
}

/**
 * Put a door in the wall the two rooms share, off its corners when there is
 * room and never beside another door. Gallery door between public rooms
 * unless a glyph is given. False if there is no free spot.
 */
export function joinRooms(rnd: Random, doors: DoorPlan[], a: RoomPlan, b: RoomPlan, glyph?: DoorPlan['glyph']): boolean {
  const spots: Point[] = [];
  if (a.rect.x1 + 2 === b.rect.x0 || b.rect.x1 + 2 === a.rect.x0) {
    const x = a.rect.x1 + 2 === b.rect.x0 ? a.rect.x1 + 1 : b.rect.x1 + 1;
    for (let y = Math.max(a.rect.y0, b.rect.y0); y <= Math.min(a.rect.y1, b.rect.y1); y++) spots.push({ x, y });
  } else if (a.rect.y1 + 2 === b.rect.y0 || b.rect.y1 + 2 === a.rect.y0) {
    const y = a.rect.y1 + 2 === b.rect.y0 ? a.rect.y1 + 1 : b.rect.y1 + 1;
    for (let x = Math.max(a.rect.x0, b.rect.x0); x <= Math.min(a.rect.x1, b.rect.x1); x++) spots.push({ x, y });
  }
  const inner = spots.length >= 3 ? spots.slice(1, -1) : spots;
  const free = inner.filter((p) => !doors.some((d) => Math.abs(d.at.x - p.x) + Math.abs(d.at.y - p.y) <= 1));
  if (free.length === 0) return false;
  const at = rnd.pick(free);
  doors.push({ at, rooms: [a.id, b.id], glyph: glyph ?? (PUBLIC.has(a.purpose) && PUBLIC.has(b.purpose) ? 'G' : '+') });
  return true;
}

/** Name every room, no two the same. */
export function nameRooms(rnd: Random, layout: Layout): void {
  const used = new Set<string>();
  for (const r of layout.rooms) {
    const options = NAMES[r.purpose].filter((n) => !used.has(n));
    r.name = options.length ? rnd.pick(options) : `${NAMES[r.purpose][0]} ${r.id}`;
    used.add(r.name);
  }
}

/** Rooms joined by a door to this one. */
export function neighbours(layout: Layout, id: number): number[] {
  return layout.doors.flatMap((d) => (d.rooms[0] === id ? [d.rooms[1]] : d.rooms[1] === id ? [d.rooms[0]] : []));
}

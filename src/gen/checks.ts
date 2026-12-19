// The layout rules a generated museum must meet before the viability check
// (SPEC.md 6.2 step 1, the Room features design's fairness rules). Each
// returns problems as plain sentences; an attempt with any problem is
// thrown away and drawn again.

import { add, allThieves, crewSize, DIRS, inBounds, newState, passable, tuning } from '../sim/index.ts';
import type { Museum, Point, State } from '../sim/index.ts';
import { key, type Draft } from './build.ts';
import { CENTREPIECE_ROOM, FEATURE_SHARE, insideOf } from './furnish.ts';
import { area, inRect, OUTSIDE, PUBLIC, sharesWall, type Rect } from './layout.ts';

/** In a room this many tiles across, no straight line joins two of its doors (Room features design). */
export const STRAIGHT_PATH_ROOM = 8;

/** Tiles on the straight line from a to b, both ends included. */
export function lineTiles(a: Point, b: Point): Point[] {
  const out: Point[] = [];
  const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  for (let i = 0; i <= n; i++) out.push({ x: Math.round(a.x + ((b.x - a.x) * i) / Math.max(1, n)), y: Math.round(a.y + ((b.y - a.y) * i) / Math.max(1, n)) });
  return out;
}

/**
 * Straight lines between two doors of a room 8 or more tiles across that
 * meet no feature and pass no patrol (a patrol crosses a line when it walks
 * a tile on it or next to it).
 */
export function straightLines(draft: Pick<Draft, 'features' | 'guards'>, room: Rect, doors: Point[]): Point[][] {
  if (Math.max(room.x1 - room.x0 + 1, room.y1 - room.y0 + 1) < STRAIGHT_PATH_ROOM) return [];
  const features = new Set(draft.features.map((f) => key(f.at)));
  const patrol = new Set(draft.guards.flatMap((g) => g.walks.flatMap((p) => [p, ...DIRS.map((d) => add(p, d))]).map(key)));
  const out: Point[][] = [];
  for (let i = 0; i < doors.length; i++) {
    for (let j = i + 1; j < doors.length; j++) {
      const line = lineTiles(insideOf(room, doors[i]!), insideOf(room, doors[j]!));
      if (!line.some((p) => features.has(key(p)) || patrol.has(key(p)))) out.push(line);
    }
  }
  return out;
}

/** Everything wrong with the draft's layout and furniture, checked on the museum parsed from it before mirroring. */
export function layoutProblems(draft: Draft, museum: Museum, doorsOf: Map<number, Point[]>): string[] {
  const problems: string[] = [];
  const { layout } = draft;
  const rooms = layout.rooms;

  // Mixed sizes: no two rooms that share a wall the same size.
  for (const a of rooms) for (const b of rooms) if (a.id < b.id && sharesWall(a.rect, b.rect) && area(a.rect) === area(b.rect)) problems.push(`${a.name} and ${b.name} are the same size`);

  // Gallery doors are exactly the doors between public rooms (3.1).
  for (const d of layout.doors) {
    const pub = d.rooms.every((r) => r !== OUTSIDE && PUBLIC.has(rooms[r]!.purpose));
    if (pub !== (d.glyph === 'G')) problems.push(`door ${d.at.x},${d.at.y} ${pub ? 'should' : 'should not'} be a gallery door`);
  }

  for (const r of rooms) {
    const mine = draft.features.filter((f) => f.room === r.id);
    if (mine.length > Math.floor(area(r.rect) * FEATURE_SHARE)) problems.push(`${r.name} is more than ${FEATURE_SHARE * 100}% furniture`);
    const doors = doorsOf.get(r.id) ?? [];
    for (const f of mine) if (doors.some((d) => Math.max(Math.abs(d.x - f.at.x), Math.abs(d.y - f.at.y)) <= 1)) problems.push(`${r.name} has furniture next to a door`);
    const w = r.rect.x1 - r.rect.x0 + 1;
    const h = r.rect.y1 - r.rect.y0 + 1;
    const centre = mine.some((f) => f.glyph !== 'B');
    if ((r.purpose === 'hall' || r.purpose === 'gallery') && w >= CENTREPIECE_ROOM && h >= CENTREPIECE_ROOM && !centre) problems.push(`${r.name} has no centrepiece`);
    if ((r.purpose === 'corridor' || !PUBLIC.has(r.purpose)) && mine.length > 0) problems.push(`${r.name} is furnished`);
    if (straightLines(draft, r.rect, doors).length > 0) problems.push(`${r.name} has a straight path between two doors`);
  }

  // No camping spots: every tile beside low cover lies within low-cover range of a patrol (fairness rule 5).
  const walks = draft.guards.flatMap((g) => g.walks);
  for (const f of draft.features) {
    if (f.glyph !== 'B' && f.glyph !== 'Q') continue;
    for (const d of DIRS) {
      const p = add(f.at, d);
      if (!rooms[f.room] || !inRect(rooms[f.room]!.rect, p) || draft.features.some((g) => key(g.at) === key(p))) continue;
      if (!walks.some((w) => Math.max(Math.abs(w.x - p.x), Math.abs(w.y - p.y)) <= tuning.LOW_COVER_RANGE)) problems.push(`a camping spot behind low cover at ${p.x},${p.y}`);
    }
  }

  // Every floor tile is reachable from outside by thieves and by guards, with doors and laser lines open (fairness rule 3).
  // Off-plan features are in the truth too, so finding one is a detour, never a dead end (6.2 step 7).
  const keep = new Set([...layout.doors.map((d) => key(d.at)), ...draft.lasers.flatMap((l) => l.tiles.map(key))]);
  const base = museum;
  const start = newState(museum, allThieves().slice(0, crewSize(museum)).map((t) => t.kind), museum.map.id);
  const state: State = { ...start, crew: [], guards: [], npcs: [], fixtures: start.fixtures.filter((f) => !keep.has(key(f.pos))) };
  for (const mover of [{ type: 'thief', kind: 'muscle' } as const, { type: 'guard', id: 'g1' } as const]) {
    const from = museum.vans.flat()[0]!;
    const seen = new Set([key(from)]);
    const frontier = [from];
    const ok = (p: Point) => passable(state, p, mover) || (mover.type === 'guard' && base.map.terrain[p.y * base.map.width + p.x] === 'van');
    while (frontier.length > 0) {
      const p = frontier.pop()!;
      for (const d of DIRS) {
        const q = add(p, d);
        if (!inBounds(base.map, q) || seen.has(key(q)) || !ok(q)) continue;
        seen.add(key(q));
        frontier.push(q);
      }
    }
    for (let i = 0; i < base.map.terrain.length; i++) {
      const p = { x: i % base.map.width, y: Math.floor(i / base.map.width) };
      if (base.map.roomOf[i]! >= 0 && passable(state, p, mover) && !seen.has(key(p))) {
        problems.push(`${base.map.rooms[base.map.roomOf[i]!]!.name} has a tile ${mover.type}s cannot reach`);
        break;
      }
    }
  }
  return problems;
}

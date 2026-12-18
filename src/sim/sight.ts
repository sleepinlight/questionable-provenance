// What the crew sees (SPEC.md 3.10). Thieves see all round, THIEF_SIGHT
// tiles, blocked by walls and closed doors. Their sight lines are symmetric:
// a thief at a sees b exactly when a thief at b would see a. Guards' cones
// (world.ts) are a separate rule.
//
// observe() records what the crew has learned, in state, after every tile
// anyone walks: rooms seen into, fixtures seen, where guards were last seen.
// The rules never read those fields; playerView does.

import { dist2, same } from './grid.ts';
import { FOOTSTEP_RANGE, THIEF_SIGHT } from './tuning.ts';
import type { Guard, Point, State } from './types.ts';
import { opaqueGrid, terrainAt, tileIndex } from './world.ts';

/** True if nothing opaque lies strictly between a and b on grid.ts's Bresenham line from a, without allocating. */
function lineClear(grid: Uint8Array, w: number, a: Point, b: Point): boolean {
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1;
  const sy = a.y < b.y ? 1 : -1;
  let err = dx - dy;
  let x = a.x;
  let y = a.y;
  for (;;) {
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
    if (x === b.x && y === b.y) return true;
    if (grid[y * w + x] !== 0) return false;
  }
}

/** True if a thief at a would see b, given the opacity grid. */
export function crewSees(state: State, grid: Uint8Array, a: Point, b: Point): boolean {
  if (Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) > THIEF_SIGHT) return false;
  if (a.x === b.x && a.y === b.y) return true;
  const w = state.map.width;
  return lineClear(grid, w, a, b) || lineClear(grid, w, b, a);
}

/** Where the crew looks from now: every thief, and every door peeked through this turn. */
export function eyes(state: State): Point[] {
  return [...state.crew.map((t) => t.pos), ...state.peeks];
}

/** True if the crew sees this guard now. The grounds and street are always in view (3.10). */
export function guardInView(state: State, grid: Uint8Array, g: Pick<Guard, 'pos'>, from = eyes(state)): boolean {
  const t = terrainAt(state.map, g.pos);
  if (t === 'ground' || t === 'street') return true;
  return from.some((e) => crewSees(state, grid, e, g.pos));
}

/** Record what the crew sees now: rooms seen into, fixtures seen, and where each guard in view stands. */
export function observe(state: State): void {
  const { map } = state;
  const grid = opaqueGrid(state);
  const from = eyes(state);
  if (state.surveyed.length < map.rooms.length || state.known.length < state.fixtures.length) {
    const surveyed = new Set(state.surveyed);
    const known = new Set(state.known);
    // Only tiles that could teach the crew something: open tiles of rooms not
    // yet seen into, and fixtures not yet known.
    const fixtureAt = new Map(state.fixtures.filter((f) => !known.has(f.id)).map((f) => [tileIndex(map, f.pos), f.id]));
    const news: number[] = [...fixtureAt.keys()];
    for (let i = 0; i < map.roomOf.length; i++) {
      const room = map.roomOf[i] ?? -1;
      if (room >= 0 && !surveyed.has(room) && grid[i] === 0 && !fixtureAt.has(i)) news.push(i);
    }
    for (const e of from) {
      for (const i of news) {
        const room = map.roomOf[i] ?? -1;
        const f = fixtureAt.get(i);
        if ((f === undefined || known.has(f)) && (room < 0 || surveyed.has(room))) continue;
        const p = { x: i % map.width, y: Math.floor(i / map.width) };
        if (!crewSees(state, grid, e, p)) continue;
        if (f) known.add(f);
        // Only open tiles count as seeing into a room: a closed door shows its face, not the room.
        if (room >= 0 && grid[i] === 0) surveyed.add(room);
      }
    }
    // Seeing into a room reveals its fixtures for the rest of the heist.
    for (const f of state.fixtures) {
      if (surveyed.has(map.roomOf[tileIndex(map, f.pos)] ?? -1)) known.add(f.id);
    }
    state.surveyed = [...surveyed].sort((a, b) => a - b);
    state.known = state.fixtures.filter((f) => known.has(f.id)).map((f) => f.id);
  }
  for (const g of state.guards) {
    if (!guardInView(state, grid, g, from)) continue;
    const mark = state.lastSeen.find((l) => l.guard === g.id);
    if (mark) mark.pos = { ...g.pos };
    else state.lastSeen.push({ guard: g.id, pos: { ...g.pos } });
  }
}

/**
 * Footstep ripples after a security phase (3.10): each guard the crew cannot
 * see that moved, within FOOTSTEP_RANGE of a thief, leaves one on the tile
 * where it stopped. `before` is every guard's position before the phase.
 */
export function footsteps(state: State, before: Map<string, Point>): Point[] {
  const grid = opaqueGrid(state);
  const out: Point[] = [];
  for (const g of state.guards) {
    const was = before.get(g.id);
    if (g.subdued || !was || same(was, g.pos) || guardInView(state, grid, g)) continue;
    if (state.crew.some((t) => dist2(t.pos, g.pos) <= FOOTSTEP_RANGE ** 2)) out.push({ ...g.pos });
  }
  return out;
}

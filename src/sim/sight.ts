// What the crew sees (SPEC.md 3.10). Thieves see all round, THIEF_SIGHT
// tiles, through the same line-of-sight rule as guards and cameras
// (sightLine in world.ts), checked both ways so it is symmetric.
//
// observe() records what the crew has learned, in state, after every tile
// anyone walks: rooms seen into, fixtures seen, where guards were last seen.
// A room seen into stays scoped out: its guards and night staff stay shown
// while they are in it (scoped), so the move rule reads the rooms through
// knownState too.

import { add, chebyshev, DIRS, dist2, same } from './grid.ts';
import { FOOTSTEP_RANGE, THIEF_SIGHT } from './tuning.ts';
import type { Guard, Point, State } from './types.ts';
import { inBounds, sightLine, sightMap, terrainAt, tileIndex, type SightMap } from './world.ts';

/** True if a thief at a would see b: within THIEF_SIGHT, by the shared line-of-sight rule, both ways. */
export function crewSees(state: State, sight: SightMap, a: Point, b: Point): boolean {
  if (chebyshev(a, b) > THIEF_SIGHT) return false;
  if (a.x === b.x && a.y === b.y) return true;
  return sightLine(state, sight, a, b, true);
}

/** Where the crew looks from now: every thief, and every door peeked through this turn. */
export function eyes(state: State): Point[] {
  return [...state.crew.map((t) => t.pos), ...state.peeks];
}

/**
 * True if the crew has scoped out this tile (3.10): it lies in a room a thief
 * has seen into, or it is a doorway or other roomless tile beside one. Such a
 * room stays shown for the rest of the heist, live, even with no thief left
 * to see it (Andy).
 */
export function scoped(state: State, p: Point): boolean {
  const { map } = state;
  const room = map.roomOf[tileIndex(map, p)] ?? -1;
  if (room >= 0) return state.surveyed.includes(room);
  return DIRS.some((d) => {
    const q = add(p, d);
    return inBounds(map, q) && state.surveyed.includes(map.roomOf[tileIndex(map, q)] ?? -1);
  });
}

/**
 * True if the crew sees this guard or night staff member now: a thief sees
 * them, or they stand where the crew has scoped out. The grounds and street
 * are always in view, and every guard is while the crew watches the security
 * monitors (3.10).
 */
export function guardInView(state: State, grid: SightMap, g: Pick<Guard, 'pos'>, from = eyes(state)): boolean {
  if (state.monitors === state.turn) return true;
  const t = terrainAt(state.map, g.pos);
  if (t === 'ground' || t === 'street') return true;
  return scoped(state, g.pos) || from.some((e) => crewSees(state, grid, e, g.pos));
}

/** Ids of the guards the crew cannot see now (guardInView). A sighting by one of them a moment later is a surprise (3.3). */
export function unseenGuards(state: State): Set<string> {
  const grid = sightMap(state);
  const from = eyes(state);
  return new Set(state.guards.filter((g) => !guardInView(state, grid, g, from)).map((g) => g.id));
}

/**
 * Record what the crew sees now: rooms seen into, fixtures seen, and, unless
 * guards is false, where each guard in view stands. Bots that skip crew sight
 * (StepOptions.crewSight) pass false: the rules read rooms and fixtures, never
 * the last-seen marks.
 */
export function observe(state: State, guards = true): void {
  const { map } = state;
  const learning = state.surveyed.length < map.rooms.length || state.known.length < state.fixtures.length;
  if (!learning && !guards) return;
  const grid = sightMap(state);
  const from = eyes(state);
  if (learning) {
    const surveyed = new Set(state.surveyed);
    const known = new Set(state.known);
    // Only tiles that could teach the crew something: open tiles of rooms not
    // yet seen into, and fixtures not yet known.
    const fixtureAt = new Map(state.fixtures.filter((f) => !known.has(f.id)).map((f) => [tileIndex(map, f.pos), f.id]));
    const news: number[] = [...fixtureAt.keys()];
    for (let i = 0; i < map.roomOf.length; i++) {
      const room = map.roomOf[i] ?? -1;
      if (room >= 0 && !surveyed.has(room) && grid.opaque[i] === 0 && !fixtureAt.has(i)) news.push(i);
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
        if (room >= 0 && grid.opaque[i] === 0) surveyed.add(room);
      }
    }
    // Seeing into a room reveals its fixtures for the rest of the heist.
    for (const f of state.fixtures) {
      if (surveyed.has(map.roomOf[tileIndex(map, f.pos)] ?? -1)) known.add(f.id);
    }
    state.surveyed = [...surveyed].sort((a, b) => a - b);
    state.known = state.fixtures.filter((f) => known.has(f.id)).map((f) => f.id);
  }
  if (!guards) return;
  for (const g of state.guards) {
    if (!guardInView(state, grid, g, from)) continue;
    const mark = state.lastSeen.find((l) => l.guard === g.id);
    if (mark) mark.pos = { ...g.pos };
    else state.lastSeen.push({ guard: g.id, pos: { ...g.pos } });
  }
}

/**
 * Footstep ripples after a security phase (3.10): each guard or night staff
 * member the crew cannot see that moved, within FOOTSTEP_RANGE of a thief,
 * leaves one on the tile where it stopped. `before` is every guard's and
 * npc's position before the phase.
 */
export function footsteps(state: State, before: Map<string, Point>): Point[] {
  const grid = sightMap(state);
  const out: Point[] = [];
  for (const g of [...state.guards.filter((x) => !x.subdued), ...state.npcs]) {
    const was = before.get(g.id);
    if (!was || same(was, g.pos) || guardInView(state, grid, g)) continue;
    if (state.crew.some((t) => dist2(t.pos, g.pos) <= FOOTSTEP_RANGE ** 2)) out.push({ ...g.pos });
  }
  return out;
}

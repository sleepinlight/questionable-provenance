// Read-only questions about a state: what is where, who can enter a tile,
// what blocks sight, and what is watched. Mechanics and the core both use these.

import { add, between, cone, DIRS, same } from './grid.ts';
import { allMechanics, fixtureDef, thiefDef, type FixtureOf, type Mover, type Watch } from './registry.ts';
import { HEAVY_CARRY_MOVE } from './tuning.ts';
import type { Dir, Fixture, FixtureKind, Guard, MuseumMap, Point, State, Terrain, Thief, ThiefKind } from './types.ts';

const WALKABLE: Record<Terrain, boolean> = {
  floor: true,
  ground: true,
  street: true,
  van: true,
  wall: false,
  hedge: false,
};

/**
 * Walls, hedges and the van block sight. Hedges are cover on the grounds. The
 * van is a safe space (3.1): nobody sees into it or through it, so a thief on
 * a van tile is never in a cone.
 */
const OPAQUE: Record<Terrain, boolean> = {
  floor: false,
  ground: false,
  street: false,
  van: true,
  wall: true,
  hedge: true,
};

export function inBounds(map: MuseumMap, p: Point): boolean {
  return p.x >= 0 && p.y >= 0 && p.x < map.width && p.y < map.height;
}

export function tileIndex(map: MuseumMap, p: Point): number {
  return p.y * map.width + p.x;
}

export function terrainAt(map: MuseumMap, p: Point): Terrain {
  return inBounds(map, p) ? (map.terrain[tileIndex(map, p)] as Terrain) : 'wall';
}

export function fixturesAt(state: State, p: Point): Fixture[] {
  return state.fixtures.filter((f) => same(f.pos, p));
}

/** The fixture of this kind on p, if any. */
export function fixtureOf<K extends FixtureKind>(state: State, p: Point, kind: K): FixtureOf<K> | undefined {
  return state.fixtures.find((f) => f.kind === kind && same(f.pos, p)) as FixtureOf<K> | undefined;
}

export function thiefAt(state: State, p: Point): Thief | undefined {
  return state.crew.find((t) => same(t.pos, p));
}

/** A guard who is up and about on this tile. */
export function guardAt(state: State, p: Point): Guard | undefined {
  return state.guards.find((g) => !g.subdued && same(g.pos, p));
}

export function crewMember(state: State, kind: ThiefKind): Thief | undefined {
  return state.crew.find((t) => t.kind === kind);
}

/**
 * Can this mover ever stand on p, ignoring who is standing where? Terrain and
 * fixtures decide. Guards never walk onto the van (3.1).
 */
export function passable(state: State, p: Point, mover: Mover): boolean {
  const terrain = terrainAt(state.map, p);
  if (!WALKABLE[terrain] || (terrain === 'van' && mover.type === 'guard')) return false;
  return !fixturesAt(state, p).some((f) => fixtureDef(f.kind).blocksMove?.(state, f, mover) ?? false);
}

/**
 * Can this mover step onto p now? Nobody walks into a guard who is up, and
 * guards do not walk into thieves. Thieves may pass each other (a move may
 * not end on another thief outside the van; see sharesTile). Subdued guards
 * lie on the floor and block nobody.
 */
export function canEnter(state: State, p: Point, mover: Mover): boolean {
  if (!passable(state, p, mover)) return false;
  const guard = guardAt(state, p);
  if (guard && !(mover.type === 'guard' && mover.id === guard.id)) return false;
  if (mover.type === 'guard' && thiefAt(state, p)) return false;
  return true;
}

/** True if a thief may end a move on p while another thief stands there: only in the van (3.1). */
export function sharesTile(state: State, p: Point): boolean {
  return terrainAt(state.map, p) === 'van';
}

/** Shortest path for a mover from a to b by static passability, or null. Ties break N, E, S, W. */
export function pathTo(state: State, mover: Mover, a: Point, b: Point): Dir[] | null {
  return pathWhere(state, mover, a, (p) => same(p, b));
}

/** Shortest path from a to the nearest tile where goal holds, by static passability. */
export function pathWhere(state: State, mover: Mover, a: Point, goal: (p: Point) => boolean): Dir[] | null {
  const { map } = state;
  const prev = new Map<number, { from: number; dir: Dir }>();
  const start = tileIndex(map, a);
  const seen = new Set([start]);
  let frontier = [a];
  while (frontier.length > 0) {
    const nextFrontier: Point[] = [];
    for (const p of frontier) {
      if (goal(p)) {
        const path: Dir[] = [];
        let i = tileIndex(map, p);
        while (i !== start) {
          const step = prev.get(i)!;
          path.push(step.dir);
          i = step.from;
        }
        return path.reverse();
      }
      for (const d of DIRS) {
        const q = add(p, d);
        const qi = tileIndex(map, q);
        if (!inBounds(map, q) || seen.has(qi) || !passable(state, q, mover)) continue;
        seen.add(qi);
        prev.set(qi, { from: tileIndex(map, p), dir: d });
        nextFrontier.push(q);
      }
    }
    frontier = nextFrontier;
  }
  return null;
}

/** Tiles this thief may move to in one move action now, after the hold-the-heavy-target rule (3.8). */
export function moveRange(state: State, thief: Thief): number {
  const def = thiefDef(thief.kind);
  if (state.target.holder === thief.kind && state.map.target.weight === 'heavy' && def.heavy === 'slow') {
    return HEAVY_CARRY_MOVE;
  }
  return def.move;
}

export function opaque(state: State, p: Point): boolean {
  return OPAQUE[terrainAt(state.map, p)] || fixtureBlocksSight(state, p);
}

/** True if a fixture on p blocks sight now, such as a closed door. */
export function fixtureBlocksSight(state: State, p: Point): boolean {
  return fixturesAt(state, p).some((f) => fixtureDef(f.kind).blocksSight?.(state, f) ?? false);
}

/** Clear sight from a to b: nothing opaque strictly between them. */
export function sightClear(state: State, a: Point, b: Point): boolean {
  return between(a, b).every((p) => !opaque(state, p));
}

/**
 * Tiles a 90 degree cone sees from origin: in bounds, not wall, hedge or van, and in
 * clear sight. A closed door's own tile is seen; what is behind it is not.
 */
export function visibleCone(state: State, origin: Point, facing: Dir, length: number): Point[] {
  // Fixtures that block sight, found once for the whole cone.
  const blocking = new Set<number>();
  for (const f of state.fixtures) {
    if (fixtureDef(f.kind).blocksSight?.(state, f)) blocking.add(tileIndex(state.map, f.pos));
  }
  const blocked = (p: Point) => OPAQUE[terrainAt(state.map, p)] || blocking.has(tileIndex(state.map, p));
  return cone(origin, facing, length).filter(
    (p) => inBounds(state.map, p) && !OPAQUE[terrainAt(state.map, p)] && between(origin, p).every((q) => !blocked(q)),
  );
}

/** Opacity of every tile now, row-major: 1 where sight stops. */
export function opaqueGrid(state: State): Uint8Array {
  const { map } = state;
  const grid = new Uint8Array(map.width * map.height);
  for (let i = 0; i < grid.length; i++) grid[i] = OPAQUE[map.terrain[i] as Terrain] ? 1 : 0;
  for (const f of state.fixtures) {
    if (fixtureDef(f.kind).blocksSight?.(state, f)) grid[tileIndex(map, f.pos)] = 1;
  }
  return grid;
}

export function allWatches(state: State): Watch[] {
  return allMechanics().flatMap((m) => m.watches?.(state) ?? []);
}

/** Id of the first watcher that sees this thief now, or null. */
export function watcherOf(state: State, thief: Thief, watches = allWatches(state)): string | null {
  for (const w of watches) {
    if (!w.tiles.some((p) => same(p, thief.pos))) continue;
    if (allMechanics().some((m) => m.concealed?.(state, thief, w.by))) continue;
    return w.by;
  }
  return null;
}

/** Every tile holding evidence now (3.5), from every mechanic's evidence hook. */
export function evidenceAt(state: State): Point[] {
  return allMechanics().flatMap((m) => m.evidence?.(state) ?? []);
}

/** True if watcher `by` sees this thief now. */
export function sees(state: State, by: string, thief: Thief, watches = allWatches(state)): boolean {
  if (!watches.some((w) => w.by === by && w.tiles.some((p) => same(p, thief.pos)))) return false;
  return !allMechanics().some((m) => m.concealed?.(state, thief, by));
}

/** Every tile watched now, as tile indices. */
export function watchedIndices(state: State): Set<number> {
  const out = new Set<number>();
  for (const w of allWatches(state)) for (const p of w.tiles) out.add(tileIndex(state.map, p));
  return out;
}

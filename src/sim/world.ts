// Read-only questions about a state: what is where, who can enter a tile,
// what blocks sight, and what is watched. Mechanics and the core both use these.

import { add, cone, DIRS, manhattan, same } from './grid.ts';
import { allMechanics, fixtureDef, thiefDef, type FixtureOf, type Mover, type Watch } from './registry.ts';
import { GETAWAY_RANGE, HEAVY_CARRY_MOVE } from './tuning.ts';
import type { Dir, Fixture, FixtureKind, Guard, MuseumMap, Npc, Point, State, Terrain, Thief, ThiefKind } from './types.ts';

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

/** Night staff (or another npc) on this tile. */
export function npcAt(state: State, p: Point): Npc | undefined {
  return state.npcs.find((n) => same(n.pos, p));
}

export function crewMember(state: State, kind: ThiefKind): Thief | undefined {
  return state.crew.find((t) => t.kind === kind);
}

/**
 * Can this mover ever stand on p, ignoring who is standing where? Terrain and
 * fixtures decide. Only thieves walk onto the van (3.1).
 */
export function passable(state: State, p: Point, mover: Mover): boolean {
  if (!WALKABLE[terrainAt(state.map, p)] || (inVan(state, p) && mover.type !== 'thief')) return false;
  return !fixturesAt(state, p).some((f) => fixtureDef(f.kind).blocksMove?.(state, f, mover) ?? false);
}

/**
 * Can this mover step onto p now? Nobody walks into a guard who is up or
 * into night staff, and guards and staff do not walk into thieves. Thieves
 * may pass each other (a move may not end on another thief outside the van;
 * see tileTaken). Subdued guards lie on the floor and block nobody.
 */
export function canEnter(state: State, p: Point, mover: Mover): boolean {
  if (!passable(state, p, mover)) return false;
  const guard = guardAt(state, p);
  if (guard && !(mover.type === 'guard' && mover.id === guard.id)) return false;
  const npc = npcAt(state, p);
  if (npc && !(mover.type === 'npc' && mover.id === npc.id)) return false;
  if (mover.type !== 'thief' && thiefAt(state, p)) return false;
  return true;
}

/**
 * True if p is a van tile: the crew's safe space (3.1). Only thieves enter it,
 * thieves may share its tiles, the target carried into it wins, the police
 * arrest nobody in it, and a body in it is hidden and never evidence (3.5).
 */
export function inVan(state: Pick<State, 'map'>, p: Point): boolean {
  return terrainAt(state.map, p) === 'van';
}

/** True if a move by this thief may not end on p: another thief stands there, outside the van (3.1). */
export function tileTaken(state: State, p: Point, kind: ThiefKind): boolean {
  return !inVan(state, p) && state.crew.some((t) => t.kind !== kind && same(t.pos, p));
}

/**
 * Why a thief standing at `from` cannot reach the target, or null: it must lie
 * next to the thief and nothing may seal it. `opens` is a fixture kind the
 * action opens itself, such as the case the Forger's swap opens.
 */
export function targetNextTo(state: State, from: Point, opens?: FixtureKind): string | null {
  const at = state.target.at;
  if (!at) return 'the target is already taken';
  if (manhattan(at, from) > 1) return 'not next to the target';
  if (targetSealed(state, opens)) return 'the target is sealed';
  return null;
}

/**
 * True while a fixture on the target's tile seals it, such as a closed display
 * case (its sealsTarget hook). `opens` is a fixture kind left out, as in targetNextTo.
 */
export function targetSealed(state: State, opens?: FixtureKind): boolean {
  const at = state.target.at;
  return !!at && fixturesAt(state, at).some((f) => f.kind !== opens && (fixtureDef(f.kind).sealsTarget?.(state, f) ?? false));
}

/** Shortest path for a mover from a to b by static passability, or null. Ties break N, E, S, W. */
export function pathTo(state: State, mover: Mover, a: Point, b: Point): Dir[] | null {
  return pathWhere(state, mover, a, (p) => same(p, b));
}

/**
 * Shortest path from a to the nearest tile where goal holds, by static
 * passability, going round night staff where they stand now (a goal tile
 * under staff stays reachable, so the walk stops next to them).
 */
export function pathWhere(
  state: State,
  mover: Mover,
  a: Point,
  goal: (p: Point) => boolean,
  open: (p: Point) => boolean = (p) => passable(state, p, mover),
): Dir[] | null {
  const { map } = state;
  const prev = new Map<number, { from: number; dir: Dir }>();
  const start = tileIndex(map, a);
  const seen = new Set([start]);
  for (const n of state.npcs) if (!(mover.type === 'npc' && mover.id === n.id) && !goal(n.pos)) seen.add(tileIndex(map, n.pos));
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
        if (!inBounds(map, q) || seen.has(qi) || !open(q)) continue;
        seen.add(qi);
        prev.set(qi, { from: tileIndex(map, p), dir: d });
        nextFrontier.push(q);
      }
    }
    frontier = nextFrontier;
  }
  return null;
}

/**
 * The getaway run (3.6): this thief's shortest sprint to a van tile, vaulting
 * hedges, if it is at most GETAWAY_RANGE steps; else null, and the police
 * have them. A thief already in the van needs no run: an empty path.
 */
export function runToVan(state: State, thief: Thief): Dir[] | null {
  const mover: Mover = { type: 'thief', kind: thief.kind };
  const path = pathWhere(state, mover, thief.pos, (p) => inVan(state, p), (p) => passable(state, p, mover) || terrainAt(state.map, p) === 'hedge');
  return path && path.length <= GETAWAY_RANGE ? path : null;
}

/**
 * Plan up to max steps round a loop of waypoints, as guards patrol and night
 * staff walk: from pos toward route[index], on to the next waypoint on each
 * arrival. heading[i] is the waypoint step i heads for, so a walker that is
 * stopped short keeps the index of the last tile it reached.
 */
export function routeSteps(state: State, mover: Mover, pos: Point, route: readonly Point[], index: number, max: number): { steps: Dir[]; heading: number[] } {
  const steps: Dir[] = [];
  const heading: number[] = [];
  let p = pos;
  while (steps.length < max) {
    if (same(p, route[index] as Point)) index = (index + 1) % route.length;
    const path = pathTo(state, mover, p, route[index] as Point);
    if (!path || path.length === 0) break;
    for (const d of path.slice(0, max - steps.length)) {
      steps.push(d);
      heading.push(index);
      p = add(p, d);
    }
  }
  return { steps, heading };
}

/** How this thief carries the target (3.8): 'full' speed, 'slow', or 'none' when the target is heavy; null when it is light. */
export function heavyCarry(state: State, kind: ThiefKind): 'full' | 'slow' | 'none' | null {
  return state.map.target.weight === 'heavy' ? thiefDef(kind).heavy : null;
}

/** Tiles this thief may move to in one move action now, after the hold-the-heavy-target rule (3.8). */
export function moveRange(state: State, thief: Thief): number {
  if (state.target.holder === thief.kind && heavyCarry(state, thief.kind) === 'slow') return HEAVY_CARRY_MOVE;
  return thiefDef(thief.kind).move;
}

export function opaque(state: State, p: Point): boolean {
  return OPAQUE[terrainAt(state.map, p)] || fixtureBlocksSight(state, p);
}

/** True if a fixture on p blocks sight now, such as a closed door. */
export function fixtureBlocksSight(state: State, p: Point): boolean {
  return fixturesAt(state, p).some((f) => fixtureDef(f.kind).blocksSight?.(state, f) ?? false);
}

/** What sight needs to know about a state, built once and shared by every sight line checked in it. */
export interface SightMap {
  width: number;
  /** Row-major: 1 where sight stops (walls, hedges, the van, closed doors). */
  opaque: Uint8Array;
  /** Fixtures that can give cover, by tile index. */
  cover: Map<number, Fixture[]>;
}

export function sightMap(state: State): SightMap {
  const { map } = state;
  const opaque = new Uint8Array(map.width * map.height);
  for (let i = 0; i < opaque.length; i++) opaque[i] = OPAQUE[map.terrain[i] as Terrain] ? 1 : 0;
  const cover = new Map<number, Fixture[]>();
  for (const f of state.fixtures) {
    const def = fixtureDef(f.kind);
    const i = tileIndex(map, f.pos);
    if (def.blocksSight?.(state, f)) opaque[i] = 1;
    if (def.covers) cover.set(i, [...(cover.get(i) ?? []), f]);
  }
  return { width: map.width, opaque, cover };
}

/**
 * Visit every tile strictly between a and b on grid.ts's Bresenham line from a
 * (between()), in order, without allocating. Stops and returns false as soon
 * as visit does. Sight and cover both walk lines through here, so they always
 * agree on which tiles a line crosses.
 */
function walkLine(a: Point, b: Point, visit: (x: number, y: number) => boolean): boolean {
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
    if (!visit(x, y)) return false;
  }
}

/** True if nothing opaque lies strictly between a and b on the line from a. */
function lineClear(sight: SightMap, a: Point, b: Point): boolean {
  return walkLine(a, b, (x, y) => sight.opaque[y * sight.width + x] === 0);
}

/**
 * The one line-of-sight rule every viewer uses (3.3, 3.10): nothing opaque
 * strictly between from and to, and no fixture giving cover from `from`,
 * asked of fixtures on `to` and on the last tile before it along the line
 * (so a fixture can hide whoever is behind it). Guards and cameras look
 * along the line from themselves. The crew's walls and doors are symmetric
 * (both): a thief at a sees past them to b exactly when a thief at b would
 * see a. Cover is not: it is always asked from `from`, so a far thief does
 * not see a teammate behind a bench while the teammate still sees them.
 */
export function sightLine(state: State, sight: SightMap, from: Point, to: Point, both = false): boolean {
  if (!lineClear(sight, from, to) && !(both && lineClear(sight, to, from))) return false;
  return coverOf(state, sight, from, to) === null;
}

/**
 * The fixture that gives `to` cover from a viewer at `from`, or null: asked
 * of fixtures on `to` and on the last tile before it along the line from
 * `from`, the same line sight walks (walkLine).
 */
function coverOf(state: State, sight: SightMap, from: Point, to: Point): Fixture | null {
  if (sight.cover.size === 0) return null;
  const at = (i: number) => sight.cover.get(i)?.find((f) => fixtureDef(f.kind).covers!(state, f, from, to)) ?? null;
  // The last tile before `to` on the line from `from`, or -1 when `to` is next to `from`.
  let before = -1;
  walkLine(from, to, (x, y) => ((before = y * sight.width + x), true));
  return at(to.y * sight.width + to.x) ?? at(before);
}

/**
 * Tiles a 90 degree cone sees from origin: in bounds, not wall, hedge or van, and in
 * sight (sightLine). A closed door's own tile is seen; what is behind it is not.
 */
export function visibleCone(state: State, origin: Point, facing: Dir, length: number, sight = sightMap(state)): Point[] {
  return coneWatch(state, '', origin, facing, length, sight).tiles;
}

/**
 * What watcher `by` sees with a cone from origin (visibleCone), plus the tiles
 * in its cone that only cover hides, with the fixture giving it (3.3).
 */
export function coneWatch(state: State, by: string, origin: Point, facing: Dir, length: number, sight = sightMap(state)): Watch {
  const tiles: Point[] = [];
  const covered: { at: Point; fixture: string }[] = [];
  for (const p of cone(origin, facing, length)) {
    if (!inBounds(state.map, p) || OPAQUE[terrainAt(state.map, p)] || !lineClear(sight, origin, p)) continue;
    const f = coverOf(state, sight, origin, p);
    if (f) covered.push({ at: p, fixture: f.id });
    else tiles.push(p);
  }
  return { by, tiles, covered };
}

export function allWatches(state: State): Watch[] {
  return allMechanics().flatMap((m) => m.watches?.(state) ?? []);
}

/** True if watcher `by` ignores this thief wherever it stands, as guards ignore a disguised Grifter (the concealed hook). */
export function concealedFrom(state: State, thief: Thief, by: string): boolean {
  return allMechanics().some((m) => m.concealed?.(state, thief, by));
}

/**
 * The way a mechanic holds this guard this security phase (the holds hook),
 * or null: the first answer in mechanic id order wins. guard.ts keeps a held
 * guard in place; the player's view marks it.
 */
export function heldFacing(state: State, g: Guard): Dir | null {
  for (const m of allMechanics()) {
    const facing = m.holds?.(state, g) ?? null;
    if (facing) return facing;
  }
  return null;
}

/** Id of the first watcher that sees this thief now, or null. */
export function watcherOf(state: State, thief: Thief, watches = allWatches(state)): string | null {
  for (const w of watches) {
    if (!w.tiles.some((p) => same(p, thief.pos))) continue;
    if (concealedFrom(state, thief, w.by)) continue;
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
  return !concealedFrom(state, thief, by);
}

/** Every tile watched now, as tile indices. */
export function watchedIndices(state: State): Set<number> {
  const out = new Set<number>();
  for (const w of allWatches(state)) for (const p of w.tiles) out.add(tileIndex(state.map, p));
  return out;
}

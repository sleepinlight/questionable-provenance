// Guards (section 5): patrol a loop of waypoints or stand a post, see a 90
// degree cone (3.3), walk to noises they hear or thieves they glimpse, look
// around for one turn, then return to patrol (3.3, 3.4). Once the alarm is on
// they hunt (3.6). What a guard does on seeing a thief is in step.ts.
//
// Museum header line: guard <id> <facing> <x,y> [<x,y> ...]
// The first waypoint is where the guard starts. One waypoint is a fixed post
// held facing <facing>; more are walked in a loop.

import { add, dist2, manhattan, parsePoint, same, turn } from '../grid.ts';
import { allMechanics, register, type Ctx } from '../registry.ts';
import { sweepGoals } from '../alarm.ts';
import { GUARD_HUNT_MOVE, GUARD_INVESTIGATE_MOVE, GUARD_PATROL_MOVE, GUARD_SIGHT } from '../tuning.ts';
import type { Dir, Guard, Point, State } from '../types.ts';
import { allWatches, passable, pathTo, pathWhere, sees, terrainAt, visibleCone } from '../world.ts';

const FACINGS = new Set<string>(['N', 'E', 'S', 'W']);

register({
  id: 'guard',
  parse: {
    guard(args, draft) {
      const [id = '', facing = '', ...points] = args.split(/\s+/);
      if (!id) throw new Error('guard needs an id');
      if (!FACINGS.has(facing)) throw new Error(`guard ${id}: facing must be N, E, S or W`);
      if (points.length === 0) throw new Error(`guard ${id} needs at least one waypoint`);
      if (draft.guards.some((g) => g.id === id)) throw new Error(`guard ${id} declared twice`);
      const route = points.map(parsePoint);
      for (const p of route) {
        const t = draft.map.terrain[p.y * draft.map.width + p.x];
        if (t === undefined || t === 'wall' || t === 'hedge' || t === 'van') throw new Error(`guard ${id}: waypoint ${p.x},${p.y} is not walkable`);
      }
      draft.guards.push({
        id,
        pos: { ...(route[0] as Point) },
        facing: facing as Dir,
        route,
        routeIndex: route.length > 1 ? 1 : 0,
        postFacing: facing as Dir,
        mode: 'patrol',
        investigate: null,
        subdued: false,
        doubted: false,
        sweep: 0,
      });
    },
  },

  watches(state) {
    return state.guards
      .filter((g) => !g.subdued)
      .map((g) => ({ by: g.id, tiles: visibleCone(state, g.pos, g.facing, GUARD_SIGHT) }));
  },

  // An unconscious guard is evidence (3.5). A body in the van is never seen, since nobody sees into the van.
  evidence: (state) => state.guards.filter((g) => g.subdued && terrainAt(state.map, g.pos) !== 'van').map((g) => ({ ...g.pos })),

  onNoise(ctx, noise) {
    const heard: string[] = [];
    for (const g of ctx.state.guards) {
      if (g.subdued || dist2(g.pos, noise.at) > noise.radius ** 2) continue;
      // A hunting guard keeps hunting but heads for the noise, so a knock can lure hunters (Chaya, after #6).
      if (g.mode !== 'hunt') g.mode = 'investigate';
      g.investigate = { ...noise.at };
      heard.push(g.id);
      ctx.emit({ type: 'guardAlerted', guard: g.id, toward: { ...noise.at } });
    }
    return heard;
  },

  securityPhase(ctx) {
    for (const g of ctx.state.guards) {
      if (ctx.over()) return;
      if (g.subdued) continue;
      if (held(ctx, g)) continue;
      if (g.mode === 'patrol') patrol(ctx, g);
      else if (g.mode === 'investigate') investigate(ctx, g);
      else if (g.mode === 'hunt') hunt(ctx, g);
      else lookAround(ctx, g);
    }
  },
});

/** True if a mechanic holds this guard in place this phase (registry holds hook): it faces the held way and does nothing else. */
function held(ctx: Ctx, g: Guard): boolean {
  let facing: Dir | null = null;
  for (const m of allMechanics()) {
    facing = m.holds?.(ctx.state, g) ?? null;
    if (facing) break;
  }
  if (!facing) return false;
  if (g.facing !== facing) {
    g.facing = facing;
    ctx.emit({ type: 'guardTurned', guard: g.id, facing });
    ctx.sweep();
  }
  return true;
}

function patrol(ctx: Ctx, g: Guard): void {
  const { state } = ctx;
  const mover = { type: 'guard', id: g.id } as const;
  if (g.route.length === 1) {
    const post = g.route[0] as Point;
    if (!same(g.pos, post)) {
      ctx.walk(mover, (pathTo(state, mover, g.pos, post) ?? []).slice(0, GUARD_PATROL_MOVE));
    } else if (g.facing !== g.postFacing) {
      g.facing = g.postFacing;
      ctx.emit({ type: 'guardTurned', guard: g.id, facing: g.facing });
      ctx.sweep();
    }
    return;
  }
  // Plan the whole move along the loop, recording which waypoint each step heads for.
  const steps: Dir[] = [];
  const heading: number[] = [];
  let p = g.pos;
  let index = g.routeIndex;
  while (steps.length < GUARD_PATROL_MOVE) {
    if (same(p, g.route[index] as Point)) index = (index + 1) % g.route.length;
    const path = pathTo(state, mover, p, g.route[index] as Point);
    if (!path || path.length === 0) break;
    for (const d of path.slice(0, GUARD_PATROL_MOVE - steps.length)) {
      steps.push(d);
      heading.push(index);
      p = add(p, d);
    }
  }
  const walked = ctx.walk(mover, steps);
  if (walked.length > 0) g.routeIndex = heading[walked.length - 1] as number;
}

function investigate(ctx: Ctx, g: Guard): void {
  const mover = { type: 'guard', id: g.id } as const;
  const path = pathToward(ctx.state, g, g.investigate as Point);
  if (!path || path.length === 0) {
    lookAround(ctx, g);
    return;
  }
  const source = g.investigate;
  const walked = ctx.walk(mover, path.slice(0, GUARD_INVESTIGATE_MOVE));
  // Arrived, unless what it saw on the way sent it somewhere else or started the alarm.
  if (walked.length === path.length && g.mode === 'investigate' && g.investigate === source) g.mode = 'look';
}

/** A path to p, or next to it when it cannot be stood on (a display case, a locked door). */
function pathToward(state: State, g: Guard, p: Point): Dir[] | null {
  const mover = { type: 'guard', id: g.id } as const;
  const exact = passable(state, p, mover);
  return pathWhere(state, mover, g.pos, (q) => (exact ? same(q, p) : manhattan(q, p) <= 1));
}

/** Arrest every thief next to this hunting guard that it can see (3.6). The van is never seen, so never arrested from. */
function arrestNear(ctx: Ctx, g: Guard): void {
  if (g.subdued || g.mode !== 'hunt') return;
  const watches = allWatches(ctx.state);
  for (const t of [...ctx.state.crew]) {
    if (manhattan(t.pos, g.pos) === 1 && sees(ctx.state, g.id, t, watches)) ctx.arrest(t.kind, g.id);
  }
}

/**
 * Hunt (3.6): walk GUARD_HUNT_MOVE tiles toward the goal, the latest sighting
 * or the next sweep goal, arresting on every step. On reaching a goal, take
 * the next sweep goal: the target, then each door to the outside, round again.
 */
function hunt(ctx: Ctx, g: Guard): void {
  const { state } = ctx;
  const goals = sweepGoals(state.map);
  let path: Dir[] | null = null;
  for (let tries = 0; tries <= goals.length; tries++) {
    path = pathToward(state, g, g.investigate ?? (goals[g.sweep] as Point));
    if (path && path.length > 0) break;
    // At the goal, or it cannot be reached: on to the next sweep goal.
    if (g.investigate && same(g.investigate, goals[g.sweep] as Point)) g.sweep = (g.sweep + 1) % goals.length;
    g.investigate = { ...(goals[g.sweep] as Point) };
    path = null;
  }
  if (!path) {
    // Nowhere to go, but still arrests a thief it can see next to it.
    arrestNear(ctx, g);
    return;
  }
  const planned = path.slice(0, GUARD_HUNT_MOVE);
  const walked = ctx.walk({ type: 'guard', id: g.id }, planned, () => arrestNear(ctx, g));
  // Stopped short, by a thief or another guard in the way: face the step it could not take.
  const blocked = planned[walked.length];
  if (blocked && !ctx.over() && g.facing !== blocked) {
    g.facing = blocked;
    ctx.emit({ type: 'guardTurned', guard: g.id, facing: g.facing });
    ctx.sweep();
  }
  arrestNear(ctx, g);
}

/** Turn a full circle, a quarter at a time, checking at each facing; then return to patrol. */
function lookAround(ctx: Ctx, g: Guard): void {
  const start = g.facing;
  const was = g.investigate;
  for (const q of [1, 2, 3, 4]) {
    if (ctx.over()) return;
    g.facing = turn(start, q);
    ctx.emit({ type: 'guardTurned', guard: g.id, facing: g.facing });
    ctx.sweep();
    // A glimpse while looking sends it off again; the alarm sets it hunting.
    if (g.mode === 'hunt' || g.investigate !== was) return;
  }
  g.mode = 'patrol';
  g.investigate = null;
  ctx.emit({ type: 'guardResumed', guard: g.id });
}

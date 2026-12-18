// Guards (section 5): patrol a loop of waypoints or stand a post, see a 90
// degree cone (3.3), and walk to noises they hear, look around for one turn,
// then return to patrol (3.4).
//
// Museum header line: guard <id> <facing> <x,y> [<x,y> ...]
// The first waypoint is where the guard starts. One waypoint is a fixed post
// held facing <facing>; more are walked in a loop.

import { add, dist2, manhattan, parsePoint, same, turn } from '../grid.ts';
import { register, type Ctx } from '../registry.ts';
import { GUARD_INVESTIGATE_MOVE, GUARD_PATROL_MOVE, GUARD_SIGHT } from '../tuning.ts';
import type { Dir, Guard, Point } from '../types.ts';
import { passable, pathTo, pathWhere, visibleCone } from '../world.ts';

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
      });
    },
  },

  watches(state) {
    return state.guards
      .filter((g) => !g.subdued)
      .map((g) => ({ by: g.id, tiles: visibleCone(state, g.pos, g.facing, GUARD_SIGHT) }));
  },

  onNoise(ctx, noise) {
    const heard: string[] = [];
    for (const g of ctx.state.guards) {
      if (g.subdued || dist2(g.pos, noise.at) > noise.radius ** 2) continue;
      g.mode = 'investigate';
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
      if (g.mode === 'patrol') patrol(ctx, g);
      else if (g.mode === 'investigate') investigate(ctx, g);
      else lookAround(ctx, g);
    }
  },
});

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
  const { state } = ctx;
  const mover = { type: 'guard', id: g.id } as const;
  const source = g.investigate as Point;
  // Walk to the source, or next to it when it cannot be stood on (a display case).
  const exact = passable(state, source, mover);
  const path = pathWhere(state, mover, g.pos, (p) => (exact ? same(p, source) : manhattan(p, source) <= 1));
  if (!path || path.length === 0) {
    lookAround(ctx, g);
    return;
  }
  const walked = ctx.walk(mover, path.slice(0, GUARD_INVESTIGATE_MOVE));
  if (walked.length === path.length) g.mode = 'look';
}

/** Turn a full circle, a quarter at a time, checking at each facing; then return to patrol. */
function lookAround(ctx: Ctx, g: Guard): void {
  const start = g.facing;
  for (const q of [1, 2, 3, 4]) {
    if (ctx.over()) return;
    g.facing = turn(start, q);
    ctx.emit({ type: 'guardTurned', guard: g.id, facing: g.facing });
    ctx.sweep();
  }
  g.mode = 'patrol';
  g.investigate = null;
  ctx.emit({ type: 'guardResumed', guard: g.id });
}

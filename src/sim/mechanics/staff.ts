// Night staff (section 5, issue #51): cleaners and maintenance workers who
// walk a fixed loop of waypoints at night, the way a guard patrols, and get in
// the way. They are movers, not fixtures: they walk through ctx.walk, so
// nobody can enter their tile and they stop rather than walk into a thief or
// guard (canEnter in world.ts), and guards plan their paths round them. The
// crew sees them like guards, only while a thief can see them, and hears their
// footsteps (3.10).
//
// In this first version they do nothing else: they watch no tiles, hear no
// noise, raise nothing and block no sight. Witnesses (#52) add a watches hook
// and an onSighting hook here; sightings.ts already ignores watchers that are
// not guards or cameras.
//
// Museum header line: staff <id> <cleaner|maintenance> <facing> <x,y> [<x,y> ...]
// The first waypoint is where they start. One waypoint keeps them working in
// place; more are walked in a loop.

import { parsePoint } from '../grid.ts';
import { register, type Ctx } from '../registry.ts';
import { STAFF_MOVE } from '../tuning.ts';
import type { Dir, Npc, Point } from '../types.ts';
import { routeSteps } from '../world.ts';

/** A night staff member's own fields: the loop they walk and the waypoint they are heading for. */
interface Shift {
  route: Point[];
  routeIndex: number;
}

declare module '../types.ts' {
  interface NpcKinds {
    cleaner: Shift;
    maintenance: Shift;
  }
}

const JOBS = new Set<string>(['cleaner', 'maintenance']);
const FACINGS = new Set<string>(['N', 'E', 'S', 'W']);

register({
  id: 'staff',
  parse: {
    staff(args, draft) {
      const [id = '', job = '', facing = '', ...points] = args.split(/\s+/);
      if (!id) throw new Error('staff needs an id');
      if (!JOBS.has(job)) throw new Error(`staff ${id}: job must be cleaner or maintenance`);
      if (!FACINGS.has(facing)) throw new Error(`staff ${id}: facing must be N, E, S or W`);
      if (points.length === 0) throw new Error(`staff ${id} needs at least one waypoint`);
      // Footsteps, forecasts and (with #52) sightings name people by id, so ids are shared with guards.
      if (draft.npcs.some((n) => n.id === id) || draft.guards.some((g) => g.id === id)) throw new Error(`staff ${id} declared twice`);
      const route = points.map(parsePoint);
      for (const p of route) {
        const t = draft.map.terrain[p.y * draft.map.width + p.x];
        if (t === undefined || t === 'wall' || t === 'hedge' || t === 'van') throw new Error(`staff ${id}: waypoint ${p.x},${p.y} is not walkable`);
      }
      draft.npcs.push({
        id,
        kind: job as Npc['kind'],
        pos: { ...(route[0] as Point) },
        facing: facing as Dir,
        route,
        routeIndex: route.length > 1 ? 1 : 0,
      });
    },
  },

  // Staff walk the same whether or not the alarm is on: they are not security.
  securityPhase(ctx) {
    for (const n of ctx.state.npcs) {
      if (ctx.over()) return;
      if (n.kind === 'cleaner' || n.kind === 'maintenance') walkShift(ctx, n);
    }
  },
});

/** Walk STAFF_MOVE tiles on round the loop. Stopped short by someone in the way, they wait and carry on next phase. */
function walkShift(ctx: Ctx, n: Extract<Npc, Shift>): void {
  if (n.route.length < 2) return;
  const mover = { type: 'npc', id: n.id } as const;
  const { steps, heading } = routeSteps(ctx.state, mover, n.pos, n.route, n.routeIndex, STAFF_MOVE);
  const walked = ctx.walk(mover, steps);
  if (walked.length > 0) n.routeIndex = heading[walked.length - 1] as number;
}

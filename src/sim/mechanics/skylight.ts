// Climb points and skylights (section 5, 6.2): a marked climb point on the
// grounds leads up to a skylight, and the Acrobat drops in through it to the
// tile below (acrobat.ts), or climbs back out the same way. Anyone walks over
// either tile.
//
// Museum header line: skylight <climb point x,y> <tile below x,y>
// The climb point is on the grounds; the tile below is floor inside.

import { parsePoint } from '../grid.ts';
import { fixture, register } from '../registry.ts';
import type { Point, State } from '../types.ts';
import { fixtureOf } from '../world.ts';

declare module '../types.ts' {
  interface FixtureKinds {
    /** A climb point on the grounds; `to` is the tile under its skylight. */
    climb: { to: Point };
    /** A skylight over this tile; `from` is its climb point. */
    skylight: { from: Point };
  }
}

/** Where a climb from `from` lands: the tile under the skylight from its climb point, the climb point from under its skylight, or null. */
export function climbTo(state: State, from: Point): Point | null {
  const up = fixtureOf(state, from, 'climb');
  if (up) return { ...up.to };
  const down = fixtureOf(state, from, 'skylight');
  return down ? { ...down.from } : null;
}

register({
  id: 'skylight',
  fixtures: [
    fixture({ kind: 'climb', glyphs: {}, glyph: () => '&' }),
    fixture({ kind: 'skylight', glyphs: {}, glyph: () => '0' }),
  ],
  parse: {
    skylight(args, draft) {
      const [up, down, ...more] = args.split(/\s+/).filter((s) => s !== '').map(parsePoint);
      if (!up || !down || more.length > 0) throw new Error('skylight needs a climb point and the tile below');
      const terrain = (p: Point) => draft.map.terrain[p.y * draft.map.width + p.x];
      if (terrain(up) !== 'ground') throw new Error(`climb point ${up.x},${up.y} is not on the grounds`);
      if (terrain(down) !== 'floor') throw new Error(`skylight ${down.x},${down.y} is not over the floor`);
      for (const p of [up, down]) {
        if (draft.fixtures.some((f) => f.pos.x === p.x && f.pos.y === p.y)) throw new Error(`skylight: ${p.x},${p.y} is on another fixture`);
      }
      draft.fixtures.push({ id: `climb-${up.x}-${up.y}`, kind: 'climb', pos: up, to: { ...down } });
      draft.fixtures.push({ id: `skylight-${down.x}-${down.y}`, kind: 'skylight', pos: down, from: { ...up } });
    },
  },
});

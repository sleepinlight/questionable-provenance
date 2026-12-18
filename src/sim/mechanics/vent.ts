// The vent network (section 5): openings in the floor joined by ducts. The
// Acrobat crawls from one opening to another on the same duct (acrobat.ts),
// which bypasses whatever lies between, such as an electronic door. Anyone
// walks over an opening.
//
// Museum header line: vent <x,y> <x,y> [<x,y> ...]
// One line is one duct joining the openings it lists.

import { parsePoint, same } from '../grid.ts';
import { fixture, register } from '../registry.ts';
import type { Point, State } from '../types.ts';
import { fixtureOf, terrainAt } from '../world.ts';

declare module '../types.ts' {
  interface FixtureKinds {
    vent: {
      /** Id of the duct's first opening, shared by every opening on the duct. */
      duct: string;
    };
  }
}

/** The other openings on the duct of the vent at `from`, in museum order; empty when there is no vent there. */
export function ventExits(state: State, from: Point): Point[] {
  const here = fixtureOf(state, from, 'vent');
  if (!here) return [];
  return state.fixtures.filter((f) => f.kind === 'vent' && f.duct === here.duct && f !== here).map((f) => ({ ...f.pos }));
}

register({
  id: 'vent',
  fixtures: [fixture({ kind: 'vent', glyphs: {}, glyph: () => '@', name: () => 'vent opening' })],
  parse: {
    vent(args, draft) {
      const tiles = args.split(/\s+/).filter((s) => s !== '').map(parsePoint);
      if (tiles.length < 2) throw new Error('a vent duct joins at least two openings');
      const duct = `vent-${tiles[0]!.x}-${tiles[0]!.y}`;
      for (const pos of tiles) {
        if (terrainAt(draft.map, pos) !== 'floor') throw new Error(`vent ${pos.x},${pos.y} is not on the floor`);
        if (draft.fixtures.some((f) => same(f.pos, pos))) throw new Error(`vent ${pos.x},${pos.y} is on another fixture`);
        draft.fixtures.push({ id: `vent-${pos.x}-${pos.y}`, kind: 'vent', pos, duct });
      }
    },
  },
});

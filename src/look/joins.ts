// Which neighbours a fixture joins: a known fixture of the same kind and look
// on the tile north, east, south or west of it. Both views draw a partition
// line, a long bench, a 2 by 2 sculpture or a rope ring as one piece this
// way, tile by tile, so a run grows as the crew learns more of it.

import type { Fixture } from '../sim/index.ts';

export interface Joins {
  n: boolean;
  e: boolean;
  s: boolean;
  w: boolean;
}

const lookOf = (f: Fixture): unknown => ('look' in f ? f.look : undefined);

export function joins(fixtures: readonly Fixture[], f: Fixture): Joins {
  const same = (dx: number, dy: number) =>
    fixtures.some((o) => o.kind === f.kind && o.pos.x === f.pos.x + dx && o.pos.y === f.pos.y + dy && lookOf(o) === lookOf(f));
  return { n: same(0, -1), e: same(1, 0), s: same(0, 1), w: same(-1, 0) };
}

// Hand-made museums 2 and 3 (SPEC.md 6.1, issue #101): the fairness rules of
// the Room features design on every hand-made museum, and checked-in wins.

import { describe, expect, it } from 'vitest';
import { add, DIRS, same } from '../grid.ts';
import { newState } from '../museum.ts';
import type { Mover } from '../registry.ts';
import type { Point, State } from '../types.ts';
import { passable, terrainAt } from '../world.ts';
import { handMadeIds, handMadeMuseum } from './index.ts';

const FEATURES = new Set(['tall', 'low', 'rope']);
const DOORS = new Set(['door', 'edoor']);

/** The museum's start with every door unlocked, so only walls and fixtures that never move stand in the way. */
function unlocked(id: string): State {
  const s = newState(handMadeMuseum(id), ['muscle', 'safecracker', 'forger'], id);
  for (const f of s.fixtures) {
    if (f.kind === 'door') f.locked = false;
    if (f.kind === 'edoor') f.resting = false;
  }
  return s;
}

/** Tiles a mover reaches from `from`, walking through every door. */
function reach(s: State, mover: Mover, from: Point): Set<string> {
  const key = (p: Point) => `${p.x},${p.y}`;
  const seen = new Set([key(from)]);
  const queue = [from];
  for (let p = queue.shift(); p; p = queue.shift()) {
    for (const d of DIRS) {
      const q = add(p, d);
      if (seen.has(key(q)) || !passable(s, q, mover)) continue;
      seen.add(key(q));
      queue.push(q);
    }
  }
  return seen;
}

describe('every hand-made museum keeps the Room features fairness rules', () => {
  it.each(handMadeIds)('%s has no room feature next to a door', (id) => {
    const s = unlocked(id);
    const doors = s.fixtures.filter((f) => DOORS.has(f.kind));
    const crowding = s.fixtures.filter((f) => FEATURES.has(f.kind) && doors.some((d) => DIRS.some((dir) => same(add(d.pos, dir), f.pos))));
    expect(crowding.map((f) => f.id)).toEqual([]);
  });

  it.each(handMadeIds)('%s lets thieves and guards reach every floor tile', (id) => {
    const s = unlocked(id);
    const street = s.crew[0]!.pos;
    const thief: Mover = { type: 'thief', kind: 'muscle' };
    // Guards never step on the van, so they start from the street beside it.
    const kerb = DIRS.map((d) => add(street, d)).find((p) => terrainAt(s.map, p) === 'street')!;
    const guard: Mover = { type: 'guard', id: s.guards[0]!.id };
    const byThief = reach(s, thief, street);
    const byGuard = reach(s, guard, kerb);
    const floor: string[] = [];
    for (let y = 0; y < s.map.height; y++) {
      for (let x = 0; x < s.map.width; x++) {
        const p = { x, y };
        if (terrainAt(s.map, p) === 'floor' && passable(s, p, thief)) floor.push(`${x},${y}`);
      }
    }
    expect(floor.filter((k) => !byThief.has(k) || !byGuard.has(k))).toEqual([]);
  });
});

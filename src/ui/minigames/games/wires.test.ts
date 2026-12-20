// "Route the signal" (#73): every puzzle comes from the challenge seed, starts
// unsolved and can always be solved.

import { describe, expect, it } from 'vitest';
import { hashValue } from '../../../sim/index.ts';
import { nextTurn, signal, wiring } from './wires.ts';

const seeds = Array.from({ length: 400 }, (_, i) => hashValue(['wires', i]));

describe('route the signal', () => {
  for (const level of [1, 2, 3]) {
    it(`at level ${level}, starts unsolved and is solved by turning the route's tiles`, () => {
      for (const seed of seeds) {
        const w = wiring(seed, level);
        expect(signal(w).done, seed).toBe(false);
        let clicks = 0;
        for (let at = nextTurn(w); at; at = nextTurn(w)) {
          const t = w.tiles[at.y * w.size + at.x]!;
          t.turns = (t.turns + 1) % 4;
          if (++clicks > 3 * w.tiles.length) throw new Error(`no solution for ${seed}`);
        }
        expect(signal(w).done, seed).toBe(true);
      }
    });
  }

  it('gives the same puzzle for the same seed, and different puzzles for different seeds', () => {
    expect(wiring(seeds[0]!, 2)).toEqual(wiring(seeds[0]!, 2));
    const shapes = new Set(seeds.map((s) => JSON.stringify(wiring(s, 2).tiles)));
    expect(shapes.size).toBeGreaterThan(seeds.length / 2);
  });

  it('makes harder levels longer: a 3 by 3 grid with a 7-tile route at normal, 4 by 4 on hard', () => {
    for (const seed of seeds.slice(0, 50)) {
      expect(wiring(seed, 1).route.length).toBeGreaterThanOrEqual(5);
      expect(wiring(seed, 2)).toMatchObject({ size: 3, route: { length: 7 } });
      const hard = wiring(seed, 3);
      expect(hard.size).toBe(4);
      expect(hard.route.length).toBeGreaterThanOrEqual(8);
    }
  });
});

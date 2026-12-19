// The generator's seeded randomness: one stream per seed, built on the
// simulation's own generator so the same seed always gives the same museum.

import { hashString, nextRandom } from '../sim/index.ts';

export interface Random {
  /** A number in [0, 1). */
  next(): number;
  /** A whole number from lo to hi, both included. */
  int(lo: number, hi: number): number;
  pick<T>(items: readonly T[]): T;
  chance(p: number): boolean;
  shuffle<T>(items: readonly T[]): T[];
}

export function makeRandom(seed: string): Random {
  let state = hashString(seed);
  const next = () => {
    const r = nextRandom(state);
    state = r.rng;
    return r.value;
  };
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  return {
    next,
    int,
    pick: (items) => items[Math.floor(next() * items.length)]!,
    chance: (p) => next() < p,
    shuffle(items) {
      const out = [...items];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j]!, out[i]!];
      }
      return out;
    },
  };
}

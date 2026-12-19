// Seeds (SPEC.md 6.3): the daily heist and random museums. Which museum a
// seed plays is the generator's answer (museumFor in src/gen): a hand-made id
// plays that museum, a random seed names its size and difficulty, and any
// other seed, the daily one included, plays the daily preset.

export { DIFFICULTIES, museumFor, SIZES } from '../gen/index.ts';

/** The first daily heist, number 1. */
const FIRST_DAY = Date.UTC(2026, 11, 18);
const DAY_MS = 86_400_000;

/** Today's daily seed, from the UTC date: the same museum for everyone. */
export function dailySeed(now = new Date()): string {
  return `daily-${now.toISOString().slice(0, 10)}`;
}

/** The daily heist's number for the share line, or null for a seed that is not a daily one. */
export function dailyNumber(seed: string): number | null {
  const m = /^daily-(\d{4})-(\d{2})-(\d{2})$/.exec(seed);
  if (!m) return null;
  return Math.round((Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - FIRST_DAY) / DAY_MS) + 1;
}

/** A new random seed with the chosen size and difficulty, such as "quick-normal-k3x9qa". */
export function randomSeed(size: string, difficulty: string, random = Math.random): string {
  const tag = Array.from({ length: 6 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(random() * 32)]).join('');
  return `${size.replace(/\s+/g, '')}-${difficulty}-${tag}`;
}

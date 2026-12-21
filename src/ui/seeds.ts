// Seeds (SPEC.md 6.3): the daily heist, random museums and the hand-made
// tutorials, and which museum a seed plays. Until the generator (#10) lands,
// every seed that is not a museum id plays a museum chosen from the seed. A
// random seed picks among the saved generated museums of its size and
// difficulty, such as "quick-hard-0", when there are any (#191); other seeds,
// the daily one included, pick among every hand-made and saved museum. #10 replaces
// museumFor with the generator call.

import { handMadeIds, handMadeMuseum, hashValue, savedIds, type Museum } from '../sim/index.ts';

/** Museum sizes and difficulties the title screen offers for a random museum (issue #11, 18 December). */
export const SIZES = ['quick', 'afternoon', 'game night'] as const;
export const DIFFICULTIES = ['easy', 'normal', 'hard'] as const;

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

export type Size = (typeof SIZES)[number];
export type Difficulty = (typeof DIFFICULTIES)[number];

/** The size and difficulty a seed names, the inverse of randomSeed: "gamenight-hard-k3x9qa" is game night, hard. Null for a seed that names none, such as "museum-1" or a daily seed. */
export function presetOf(seed: string): { size: Size; difficulty: Difficulty } | null {
  const [sizeTag, difficultyTag, tag, ...more] = seed.split('-');
  const size = SIZES.find((s) => s.replace(/\s+/g, '') === sizeTag);
  const difficulty = DIFFICULTIES.find((d) => d === difficultyTag);
  return size && difficulty && tag && more.length === 0 ? { size, difficulty } : null;
}

/** The museum a seed plays, or null if the seed cannot be read. */
export function museumFor(seed: string): Museum | null {
  if (!/^[a-z0-9-]+$/i.test(seed)) return null;
  const every = [...handMadeIds, ...savedIds];
  if (every.includes(seed)) return handMadeMuseum(seed);
  const preset = presetOf(seed);
  const matching = preset
    ? savedIds.filter((id) => {
        const p = presetOf(id);
        return p?.size === preset.size && p.difficulty === preset.difficulty;
      })
    : [];
  const ids = matching.length > 0 ? matching : every;
  if (ids.length === 0) return null;
  const pick = parseInt(hashValue(seed), 16) % ids.length;
  return handMadeMuseum(ids[pick]!);
}

/** The saved museums vetted for Andy's demo (#225); the title marks every other saved museum as beta. */
const VETTED: readonly string[] = ['afternoon-normal-0', 'quick-normal-3'];

export interface SavedMuseum {
  id: string;
  name: string;
  size: Size;
  difficulty: Difficulty;
  /** Not yet vetted: the title marks it as beta (#225). */
  beta: boolean;
}

/** The saved generated museums the title screen lists (#193), with the size and difficulty their seed names, smallest and easiest first. */
export function savedMuseums(): SavedMuseum[] {
  const rank = (m: SavedMuseum) => SIZES.indexOf(m.size) * DIFFICULTIES.length + DIFFICULTIES.indexOf(m.difficulty);
  return savedIds
    .flatMap((id) => {
      const preset = presetOf(id);
      return preset ? [{ id, name: handMadeMuseum(id).map.name, ...preset, beta: !VETTED.includes(id) }] : [];
    })
    .sort((a, b) => rank(a) - rank(b));
}

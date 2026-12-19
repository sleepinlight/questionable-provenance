// Museum generator and viability check (SPEC.md section 6.2), and which
// museum a seed plays (6.3).
//
// generate() draws attempts from the seed until one meets the layout rules
// (checks.ts) and the viability check (viability.ts), then writes it as
// museum text and parses it like a hand-made museum. The same seed, size and
// difficulty always give the same museum.

import { handMadeIds, handMadeMuseum, nightClock, parseMuseum, tuning } from '../sim/index.ts';
import type { Museum } from '../sim/index.ts';
import { doorsByRoom, draftMuseum, key, type DifficultyName } from './build.ts';
import { layoutProblems } from './checks.ts';
import { emitMuseum, makeFlip } from './emit.ts';
import type { SizeName } from './layout.ts';
import { makeRandom } from './random.ts';
import { viability, type Viability } from './viability.ts';

export type { DifficultyName } from './build.ts';
export type { SizeName } from './layout.ts';
export type { Viability } from './viability.ts';
export { viability } from './viability.ts';

/** Sizes and difficulties, in the order the title screen offers them. */
export const SIZES = Object.keys(tuning.MUSEUM_SIZES) as SizeName[];
export const DIFFICULTIES = Object.keys(tuning.DIFFICULTIES) as DifficultyName[];

/** Attempts before the generator gives up on a seed. Game night keeps about one draw in 150 (most fail cheaply at the floor plan), so 3000 leaves a seed with no museum about once in 10^8. */
const MAX_ATTEMPTS = 3000;

export interface Generated {
  museum: Museum;
  /** The museum as text, in the hand-made museum format. */
  text: string;
  /** Attempts drawn before this one was kept, this one included. */
  attempts: number;
  /** Why each rejected attempt was thrown away, one line each. */
  rejected: string[];
  viability: Viability;
}

/** Generate the museum for this seed, size and difficulty (6.2). */
export function generate(seed: string, size: SizeName, difficulty: DifficultyName): Generated {
  const rejected: string[] = [];
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const rnd = makeRandom(`${seed}/${attempt}`);
    const draft = draftMuseum(rnd, size, difficulty);
    if (typeof draft === 'string') {
      rejected.push(`plan: ${draft}`);
      continue;
    }
    const flip = makeFlip(rnd);
    // Checked unmirrored, in the draft's own coordinates; mirroring changes neither.
    const plain = parseMuseum(seed, emitMuseum(draft, seed, { x: false, y: false }, null));
    const problems = layoutProblems(draft, plain, doorsByRoom(draft.layout));
    if (problems.length > 0) {
      rejected.push(`layout: ${problems[0]}`);
      continue;
    }
    const { front, service } = draft.layout;
    const names = new Map([[key(front), 'front door'], [key(service), 'service door'], ...(draft.skylight ? [[key(draft.skylight.climb), 'skylight'] as [string, string]] : [])]);
    const v = viability(plain, names);
    if (v.problems.length > 0) {
      rejected.push(`viability: ${v.problems[0]}`);
      continue;
    }
    const clock = Math.max(1, Math.round(nightClock(plain.map) * tuning.DIFFICULTIES[difficulty].clock));
    const text = emitMuseum(draft, seed, flip, clock);
    return { museum: parseMuseum(seed, text), text, attempts: attempt, rejected, viability: v };
  }
  throw new Error(`no museum for seed ${seed} after ${MAX_ATTEMPTS} attempts: ${rejected.slice(-3).join('; ')}`);
}

/** The size and difficulty a seed asks for: a random museum's seed names them, such as "quick-hard-k3x9qa"; any other seed, the daily heist's included, plays the daily preset. */
export function presetOf(seed: string): { size: SizeName; difficulty: DifficultyName } {
  const [size, difficulty] = seed.split('-');
  const s = SIZES.find((x) => x.replace(/\s+/g, '') === size);
  const d = DIFFICULTIES.find((x) => x === difficulty);
  return s && d ? { size: s, difficulty: d } : { size: tuning.DAILY.size, difficulty: tuning.DAILY.difficulty };
}

const made = new Map<string, Museum>();

/** The museum a seed plays: a hand-made museum by its id, otherwise the generated one. Null if the seed cannot be read. */
export function museumFor(seed: string): Museum | null {
  if (!/^[a-z0-9-]+$/i.test(seed)) return null;
  if (handMadeIds.includes(seed)) return handMadeMuseum(seed);
  let museum = made.get(seed);
  if (!museum) {
    const { size, difficulty } = presetOf(seed);
    museum = generate(seed, size, difficulty).museum;
    made.set(seed, museum);
  }
  return museum;
}

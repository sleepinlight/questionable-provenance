// Best scores per team per museum seed (SPEC.md 3.9), in local storage.

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export const BEST_KEY = 'questionable-provenance.best.v1';

/** A team is its thieves as a set, so the same three in any order share a best. */
const team = (crew: readonly string[]) => [...crew].sort().join('+');

function load(store: Store): Record<string, Record<string, number>> {
  try {
    const parsed: unknown = JSON.parse(store.getItem(BEST_KEY) ?? '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, Record<string, number>>) : {};
  } catch {
    return {};
  }
}

/** This team's best score on this seed, or null. */
export function bestScore(store: Store, seed: string, crew: readonly string[]): number | null {
  const best = load(store)[seed]?.[team(crew)];
  return typeof best === 'number' ? best : null;
}

/** Record a score; returns the best before it, or null if this is the team's first win here. */
export function recordScore(store: Store, seed: string, crew: readonly string[], score: number): number | null {
  const all = load(store);
  const before = bestScore(store, seed, crew);
  all[seed] = { ...all[seed], [team(crew)]: Math.max(score, before ?? score) };
  store.setItem(BEST_KEY, JSON.stringify(all));
  return before;
}

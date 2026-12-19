// Site storage for saved settings, scores and the collection. The router
// makes one and hands it to every screen that saves or reads anything.

export type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Site storage, or one that keeps nothing when the browser blocks it: then even reading localStorage throws. */
export function siteStore(): Store {
  try {
    return localStorage;
  } catch {
    return { getItem: () => null, setItem: () => {} };
  }
}

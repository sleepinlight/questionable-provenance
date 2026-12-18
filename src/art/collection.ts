// The collection wall's store (SPEC.md section 8): stolen pieces kept in
// local storage, each with the facts its provenance line needs. The debrief
// screen calls addToCollection when a heist is won.

/** The stolen target's own label, as the museum names it. */
export interface PieceLabel {
  readonly title: string;
  readonly artist: string;
  readonly year: string;
  readonly note: string;
}

export interface Acquisition {
  /** The artwork seed; makeArtwork(seed) redraws the piece. */
  readonly seed: string;
  /** The wall shows this label. Pieces saved before #131 have none and show the generated one. */
  readonly label?: PieceLabel;
  readonly museum: string;
  readonly crew: readonly string[];
  readonly turns: number;
  readonly alarm: boolean;
  readonly arrested: number;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export const COLLECTION_KEY = 'questionable-provenance.collection.v1';

function isAcquisition(x: unknown): x is Acquisition {
  if (typeof x !== 'object' || x === null) return false;
  const a = x as Record<string, unknown>;
  const l = a.label as Record<string, unknown> | undefined;
  return (
    (l === undefined ||
      (typeof l === 'object' && l !== null && ['title', 'artist', 'year', 'note'].every((k) => typeof l[k] === 'string'))) &&
    typeof a.seed === 'string' &&
    typeof a.museum === 'string' &&
    Array.isArray(a.crew) &&
    a.crew.every((c) => typeof c === 'string') &&
    Number.isInteger(a.turns) &&
    typeof a.alarm === 'boolean' &&
    Number.isInteger(a.arrested)
  );
}

/** Newest first. Anything unreadable in storage is skipped, never thrown. */
export function loadCollection(store: Store): Acquisition[] {
  try {
    const parsed: unknown = JSON.parse(store.getItem(COLLECTION_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isAcquisition) : [];
  } catch {
    return [];
  }
}

/** Adds a piece to the front. Stealing the same piece again replaces the old entry. */
export function addToCollection(store: Store, piece: Acquisition): Acquisition[] {
  const next = [piece, ...loadCollection(store).filter((p) => p.seed !== piece.seed)];
  store.setItem(COLLECTION_KEY, JSON.stringify(next));
  return next;
}

function listOf(names: readonly string[]): string {
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

const COUNT = ['No', 'One', 'Two', 'Three'];

/** For example "Provenance: Halloran Gallery. Acquired in 14 turns by Muscle, Forger and Hacker. No witnesses." */
export function provenance(p: Acquisition): string {
  const turns = p.turns === 1 ? '1 turn' : `${p.turns} turns`;
  let outcome: string;
  if (p.arrested > 0) outcome = `${COUNT[p.arrested] ?? p.arrested} of the crew stayed behind.`;
  else if (p.alarm) outcome = 'Alarm raised. Nobody waited for it.';
  else outcome = 'No witnesses.';
  return `Provenance: ${p.museum}. Acquired in ${turns} by ${listOf(p.crew)}. ${outcome}`;
}

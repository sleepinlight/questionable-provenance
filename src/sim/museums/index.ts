// Hand-made museums (SPEC.md 6.1), one text file each in this folder, keyed by
// file name: museum-1.txt is "museum-1". Adding a museum adds a file and edits
// nothing else.

import { parseMuseum, type Museum } from '../museum.ts';

const files = import.meta.glob<string>('./*.txt', { eager: true, query: '?raw', import: 'default' });

const texts = new Map(Object.entries(files).map(([path, text]) => [path.replace(/^\.\/|\.txt$/g, ''), text]));

/** Ids of every hand-made museum, sorted. */
export const handMadeIds: readonly string[] = [...texts.keys()].sort();

/** Parse a hand-made museum by id, such as "museum-1". */
export function handMadeMuseum(id: string): Museum {
  const text = texts.get(id);
  if (text === undefined) throw new Error(`no hand-made museum ${id}`);
  return parseMuseum(id, text);
}

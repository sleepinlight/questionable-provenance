// Museums by id, one text file each, keyed by file name: museum-1.txt is
// "museum-1". The hand-made museums (SPEC.md 6.1) sit in this folder and are
// the title screen's tutorials. saved/ holds generated museums the bot has
// won, named after their seeds, kept while the generator (#10) is paused.
// Adding a museum adds a file and edits nothing else.

import { parseMuseum, type Museum } from '../museum.ts';

const handMade = import.meta.glob<string>('./*.txt', { eager: true, query: '?raw', import: 'default' });
const saved = import.meta.glob<string>('./saved/*.txt', { eager: true, query: '?raw', import: 'default' });

const byId = (files: Record<string, string>) => Object.entries(files).map(([path, text]) => [path.replace(/^.*\/|\.txt$/g, ''), text] as const);
const texts = new Map([...byId(handMade), ...byId(saved)]);

/** Ids of every hand-made museum, sorted. */
export const handMadeIds: readonly string[] = byId(handMade).map(([id]) => id).sort();

/** Ids of every saved generated museum, sorted, such as "quick-hard-0". */
export const savedIds: readonly string[] = byId(saved).map(([id]) => id).sort();

/** Parse a hand-made or saved museum by id, such as "museum-1". */
export function handMadeMuseum(id: string): Museum {
  const text = texts.get(id);
  if (text === undefined) throw new Error(`no museum ${id}`);
  return parseMuseum(id, text);
}

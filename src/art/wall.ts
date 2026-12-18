// The collection wall (SPEC.md section 8): every stolen piece, hung on the
// sheet with its label and provenance line. Read-only: it never writes the
// store, it only shows it.

import { artworkCanvas, makeArtwork } from './index.ts';
import { loadCollection, provenance, type Acquisition } from './collection.ts';
import './wall.css';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function card(piece: Acquisition): HTMLElement {
  const art = makeArtwork(piece.seed);
  const item = el('figure', 'wall-piece');
  const frame = el('div', `wall-frame wall-frame-${art.kind}`);
  frame.append(artworkCanvas(art, 150));
  const label = el('figcaption', 'wall-label');
  // The museum's label for the target wins over the generated one; its note
  // carries the medium, so there is no separate medium line.
  const named = piece.label;
  label.append(
    el('b', 'wall-title', named?.title ?? art.title),
    el('span', 'wall-artist', named ? `${named.artist}, ${named.year}` : `${art.artist}, ${art.year}`),
    ...(named ? [] : [el('span', 'wall-medium', art.medium)]),
    el('span', 'wall-note', named?.note ?? art.note),
    el('span', 'wall-provenance', provenance(piece)),
  );
  item.append(frame, label);
  return item;
}

/** Replaces the contents of root with the wall. */
export function showCollectionWall(root: HTMLElement, store: Pick<Storage, 'getItem' | 'setItem'>): void {
  const pieces = loadCollection(store);
  const wall = el('section', 'wall');
  wall.setAttribute('aria-label', 'Collection');
  const head = el('header', 'wall-head');
  head.append(
    el('h2', 'wall-heading', 'The collection'),
    el('span', 'wall-count', pieces.length === 1 ? '1 piece, privately held' : `${pieces.length} pieces, privately held`),
  );
  wall.append(head);
  if (pieces.length === 0) {
    wall.append(el('p', 'wall-empty', 'Nothing on the wall yet. Every collection starts with one bad decision.'));
  } else {
    const grid = el('div', 'wall-grid');
    grid.append(...pieces.map(card));
    wall.append(grid);
  }
  root.replaceChildren(wall);
}

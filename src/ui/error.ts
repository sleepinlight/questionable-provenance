// The error screen: what the router shows when the game trips over its own
// bug or a screen fails to load. It loads with the router, not on a chunk of
// its own, so it still shows when the chunks cannot load.

import './error.css';

export interface ErrorOptions {
  error: unknown;
  /** The page's address, which holds the replay of a heist so far: the link for a bug report. */
  link: string;
  /** Whether the link is a heist replay, so a reload picks the heist up again. */
  replay: boolean;
  reload: () => void;
  home: () => void;
}

/** Fills root with the error screen. */
export function showError(root: HTMLElement, o: ErrorOptions): void {
  const box = el('section', 'error-sheet');
  box.setAttribute('role', 'alert');
  const detail = o.error instanceof Error ? o.error.message : String(o.error);
  const share = el('div', 'error-share');
  const copy = el('button', 'error-button', 'Copy');
  copy.type = 'button';
  copy.addEventListener('click', () => {
    void navigator.clipboard?.writeText(o.link).then(
      () => (copy.textContent = 'Copied'),
      () => (copy.textContent = 'Select and copy'),
    );
  });
  share.append(el('code', 'error-link', o.link), copy);
  const reload = el('button', 'error-button', 'Reload');
  reload.type = 'button';
  reload.addEventListener('click', o.reload);
  const home = el('button', 'error-button', 'Back to title');
  home.type = 'button';
  home.addEventListener('click', o.home);
  const actions = el('nav', 'error-actions');
  actions.append(reload, home);
  box.append(
    el('h2', 'error-head', 'Something went wrong'),
    el('p', '', o.replay ? 'Not part of the plan. Reload to pick the heist up from the last move.' : 'Not part of the plan. Reload to try again.'),
    el('p', 'error-detail', detail),
    el('p', '', o.replay ? 'To report it, send this replay link:' : 'To report it, send this link:'),
    share,
    actions,
  );
  root.replaceChildren(box);
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

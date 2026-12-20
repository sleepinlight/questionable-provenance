// The mini-game switches screen (issue #209), at ?switches: the master switch
// for every mini-game and one switch per built game, so anyone can turn games
// on or off before a demo without remembering the address words. It is not
// linked from the title, because players are not meant to flip it.
//
// A flip here is the same as the address words in setting.ts: flipping the
// lock pick off saves exactly what ?minigame-pins=off would, through
// minigameFlags, so the title and heist screens obey it. One row per entry in
// GAMES, so a new game gets its switch with no edit here.

import type { Store } from '../store.ts';
import { GAMES } from './games.ts';
import { flagOn, minigameFlags, type MinigameFlags } from './setting.ts';
import './switches.css';

export interface SwitchesOptions {
  params: URLSearchParams;
  /** Where the switches are saved. */
  store: Store;
}

/** Shows the switches in root; returns a function that takes them down. */
export function showSwitches(root: HTMLElement, options: SwitchesOptions): () => void {
  let flags: MinigameFlags = minigameFlags(options.params, options.store);
  /** A row with on and off chips; param is the address word the chips set. */
  const row = (label: string, param: string, on: boolean, note = '') =>
    `<div class="switch-row${note ? ' switch-held' : ''}" role="group" aria-label="${label}">` +
    `<span class="switch-name">${label}${note ? `<em>${note}</em>` : ''}</span>` +
    ['on', 'off']
      .map((v) => {
        const pressed = (v === 'on') === on;
        return `<button type="button" class="switch-chip${pressed ? ' on' : ''}" data-param="${param}" data-value="${v}" aria-pressed="${pressed}">${v}</button>`;
      })
      .join('') +
    `</div>`;
  const render = () => {
    const games = Object.entries(GAMES);
    root.innerHTML =
      `<section class="switches-sheet">` +
      `<h2 class="switches-h">Mini-game switches</h2>` +
      `<p class="switches-note">Saved in this browser only, so flip them on the machine you play on.</p>` +
      row('All mini-games', 'minigames', flags.all) +
      `<div class="switches-games">` +
      (games.length
        ? games
            .map(([id, game]) =>
              row(game.name, `minigame-${id}`, flagOn({ ...flags, all: true }, id), flags.all ? '' : 'Off while all mini-games are off'),
            )
            .join('')
        : `<p class="switches-note">No mini-games are built yet. Each one gets a switch here when it lands.</p>`) +
      `</div>` +
      `<a class="switches-back" href="?">Back to the title</a>` +
      `</section>`;
  };
  root.className = 'switches';
  root.addEventListener('click', (e) => {
    const t = (e.target as Element).closest<HTMLElement>('button[data-param]');
    if (!t) return;
    flags = minigameFlags(new URLSearchParams({ [t.dataset.param!]: t.dataset.value! }), options.store);
    render();
    root.querySelector<HTMLElement>(`button[data-param="${t.dataset.param}"][data-value="${t.dataset.value}"]`)?.focus();
  });
  render();
  return () => root.replaceChildren();
}

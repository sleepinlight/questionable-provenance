// The title screen (SPEC.md section 7, issue #11): the daily heist, the saved
// museums with their size and difficulty (#193), the hand-made tutorial
// museums, and the collection wall. Every choice opens the case-the-joint
// screen. The random museum and its size and difficulty pickers are hidden
// while the generator (#10) is paused; GENERATOR brings them back. While the
// mini-games' master switch is on, the mini-game setting (3.11) sits under the museums.
// A small link at the foot opens the mini-game switches (#216).

import { handMadeIds, handMadeMuseum } from '../sim/index.ts';
import { minigameFlags, minigameSetting, saveMinigameSetting, SETTINGS } from './minigames/index.ts';
import { dailyNumber, dailySeed, DIFFICULTIES, randomSeed, savedMuseums, SIZES } from './seeds.ts';
import type { Store } from './store.ts';
import './title.css';

/** Whether the title offers a random museum with size and difficulty pickers: off until the generator (#10) is picked up again. */
const GENERATOR = false;

export interface TitleOptions {
  /** Open a screen with these URL parameters. */
  go: (params: URLSearchParams) => void;
  params: URLSearchParams;
  /** Saved settings: the mini-game setting. */
  store: Store;
}

/** What each mini-game setting means, beside its chip. */
const SETTING_NOTE: Record<(typeof SETTINGS)[number], string> = {
  on: 'Quiet skills open a short game of hand and eye.',
  relaxed: 'No timer, wider windows.',
  off: 'Every attempt is clean.',
};

/** Shows the title in root; returns a function that takes it down. */
export function showTitle(root: HTMLElement, options: TitleOptions): () => void {
  const daily = dailySeed();
  let size: string = SIZES[0];
  let difficulty: string = DIFFICULTIES[1];
  const minigames = minigameFlags(options.params, options.store).all;
  let setting = minigameSetting(options.store);
  const chips = (name: string, values: readonly string[], on: string) =>
    values
      .map((v) => `<button type="button" class="title-chip${v === on ? ' on' : ''}" data-${name}="${v}" aria-pressed="${v === on}">${v}</button>`)
      .join('');
  const render = () => {
    root.innerHTML =
      `<section class="title-sheet">` +
      `<p class="title-tag">a planner's guide to borrowing art</p>` +
      `<button type="button" class="title-big" data-seed="${daily}"><b>Daily heist #${dailyNumber(daily)}</b><span>The same museum for everyone today.</span></button>` +
      (GENERATOR
        ? `<div class="title-random"><button type="button" class="title-big" data-random><b>Random museum</b><span>A new building every time.</span></button>` +
          `<div class="title-pick"><span class="title-k">Size</span>${chips('size', SIZES, size)}</div>` +
          `<div class="title-pick"><span class="title-k">Difficulty</span>${chips('difficulty', DIFFICULTIES, difficulty)}</div></div>`
        : '') +
      `<h2 class="title-h">Museums</h2><div class="title-tutorials">${savedMuseums()
        .map((m) => `<button type="button" class="title-tut title-museum" data-seed="${m.id}">${m.name}<em>${m.beta ? '<i class="title-beta">beta</i>' : ''}${m.size} · ${m.difficulty}</em></button>`)
        .join('')}</div>` +
      `<h2 class="title-h">Tutorials</h2><div class="title-tutorials">${handMadeIds
        .map((id, i) => `<button type="button" class="title-tut" data-seed="${id}"><span>${i + 1}</span>${handMadeMuseum(id).map.name}</button>`)
        .join('')}</div>` +
      (minigames
        ? `<div class="title-pick title-minigames"><span class="title-k">Mini-games</span>${chips('minigames', SETTINGS, setting)}<em>${SETTING_NOTE[setting]}</em></div>`
        : '') +
      `<a class="title-wall" href="?collection">The collection</a>` +
      `<a class="title-wall title-switches" href="?switches">Mini-game switches</a>` +
      `</section>`;
  };
  root.className = 'title';
  root.addEventListener('click', (e) => {
    const t = (e.target as Element).closest<HTMLElement>('button');
    if (!t) return;
    if (t.dataset.size) size = t.dataset.size;
    else if (t.dataset.difficulty) difficulty = t.dataset.difficulty;
    else if (t.dataset.minigames) saveMinigameSetting(options.store, (setting = SETTINGS.find((s) => s === t.dataset.minigames) ?? setting));
    else if (t.dataset.seed) return options.go(new URLSearchParams({ seed: t.dataset.seed }));
    else if ('random' in t.dataset) return options.go(new URLSearchParams({ seed: randomSeed(size, difficulty) }));
    render();
  });
  render();
  return () => root.replaceChildren();
}

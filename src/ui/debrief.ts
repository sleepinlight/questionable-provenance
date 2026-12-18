// The debrief (SPEC.md section 7, issue #11): the score, how it went, how many
// other crews could pull this museum off, and a copyable share line. A won
// heist adds its piece to the collection (src/art) and records the team's best.
// Score, winnable crews and wording of the rules come from the simulation.

import { score, thiefDef, type State, type ThiefKind } from '../sim/index.ts';
import { addToCollection, artworkCanvas, makeArtwork } from '../art/index.ts';
import { CREW } from '../crew/index.ts';
import { recordScore } from './scores.ts';
import type { CrewsAnswer, CrewsQuestion } from './crews.worker.ts';
import { dailyNumber } from './seeds.ts';
import './debrief.css';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export interface DebriefOptions {
  /** The final state. */
  state: State;
  /** The crew as picked, arrested thieves included, in seat order. */
  crew: ThiefKind[];
  /** One or two sentences on how it went. */
  story: string;
  replay: string;
  /** The player played the heist's end here. A replay loaded from a link is shown but never recorded. */
  played: boolean;
  /** The ?view= the heist used, kept on links. */
  view: string | null;
  store: Store;
}

const role = (k: ThiefKind) => CREW[k]?.role ?? thiefDef(k).name;

/** The share line, for example "Questionable Provenance #12 · Muscle / Forger / Hacker · 14 turns · ghost". */
export function shareLine(state: State, crew: readonly ThiefKind[]): string {
  const n = dailyNumber(state.seed);
  const parts = [`Questionable Provenance ${n ? `#${n}` : state.seed}`, crew.map(role).join(' / ')];
  if (state.status === 'won') {
    parts.push(`${state.turn} turn${state.turn === 1 ? '' : 's'}`);
    if (!state.alarm) parts.push('ghost');
  } else parts.push('caught');
  return parts.join(' · ');
}

/** "N other crews can pull this off" (SPEC section 7), worded for when there is no other crew to pick. */
function othersLine(others: number, crews: number): string {
  if (crews <= 1) return 'Yours is the only crew there is to pick for now.';
  if (others === 0) return `None of the other ${crews - 1} crews could pull this off.`;
  return `${others} other crew${others === 1 ? '' : 's'} can pull this off.`;
}

/** Shows the debrief over the heist screen; returns a function that removes it. */
export function showDebrief(host: HTMLElement, o: DebriefOptions): () => void {
  const { state, crew } = o;
  const won = state.status === 'won';
  const points = score(state);
  let best: number | null = null;
  // Storage can be full or blocked; the win screen shows either way.
  let saved = true;
  if (won && points && o.played) {
    try {
      best = recordScore(o.store, state.seed, crew, points.total);
      const { title, artist, year, note } = state.map.target;
      addToCollection(o.store, {
        seed: state.map.id,
        label: { title, artist, year, note },
        museum: state.map.name,
        crew: crew.map(role),
        turns: state.turn,
        alarm: state.alarm !== null,
        arrested: state.arrested.length,
      });
    } catch {
      saved = false;
    }
  }
  const share = shareLine(state, crew);
  const link = (params: Record<string, string>) => {
    const p = new URLSearchParams(params);
    if (o.view) p.set('view', o.view);
    return `?${p}`;
  };

  const box = document.createElement('section');
  box.className = `debrief ${state.status}`;
  box.setAttribute('aria-label', 'Debrief');
  box.innerHTML =
    `<header class="debrief-head"><b>${won ? 'Clean getaway' : 'Caught'}</b><span>${state.map.name}</span></header>` +
    `<div class="debrief-body"><figure class="debrief-piece"></figure><div class="debrief-text">` +
    `<p class="debrief-story"></p>` +
    (points
      ? `<table class="debrief-score">${points.parts.map((p) => `<tr><td>${p.label}</td><td>${p.points > 0 ? '+' : ''}${p.points}</td></tr>`).join('')}` +
        `<tr class="total"><td>Score</td><td>${points.total}</td></tr></table>` +
        `<p class="debrief-best">${!o.played ? 'A replay: watched, not stolen. Nothing goes on your wall.' : !saved ? 'Could not save this win: the browser refused the storage.' : best === null ? 'First win for this crew here.' : best >= points.total ? `This crew's best here: ${best}.` : `New best for this crew. The old one was ${best}.`}</p>`
      : '') +
    `<p class="debrief-others" aria-busy="true">Counting the other crews…</p>` +
    `<div class="debrief-share"><code></code><button type="button" class="debrief-copy">Copy</button></div>` +
    `<nav class="debrief-links"><a href="${link({ seed: state.seed })}">Case it again</a><a href="./">Title</a>` +
    (won ? `<a href="?collection">The collection</a>` : '') +
    `</nav></div></div>`;
  box.querySelector('.debrief-story')!.textContent = o.story;
  box.querySelector('.debrief-share code')!.textContent = share;
  const art = makeArtwork(state.map.id);
  const fig = box.querySelector('.debrief-piece')!;
  fig.append(artworkCanvas(art, 180));
  const cap = document.createElement('figcaption');
  cap.textContent = `${state.map.target.title}, ${state.map.target.artist}`;
  fig.append(cap);
  const copy = box.querySelector<HTMLButtonElement>('.debrief-copy')!;
  copy.addEventListener('click', () => {
    void navigator.clipboard?.writeText(share).then(
      () => (copy.textContent = 'Copied'),
      () => (copy.textContent = 'Select and copy'),
    );
  });
  host.append(box);
  // Judging every crew takes a second or more, so a worker does it and the line fills in.
  const others = box.querySelector<HTMLElement>('.debrief-others')!;
  const worker = new Worker(new URL('./crews.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent<CrewsAnswer>) => {
    others.textContent = e.data ? othersLine(e.data.others, e.data.crews) : '';
    others.removeAttribute('aria-busy');
    worker.terminate();
  };
  worker.postMessage({ seed: state.seed, crew } satisfies CrewsQuestion);
  return () => {
    worker.terminate();
    box.remove();
  };
}

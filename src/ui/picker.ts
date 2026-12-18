// The crew picker (issue #66): all six thieves before the heist. The player
// picks one to as many as the museum's van holds, then starts the heist with
// that crew. A stand-in for the crew pick on the case-the-joint screen (#11),
// which adds the floor plan and the van choice.
//
// Which thieves can be picked is the simulation's registry: a thief without a
// mechanic yet shows as "not built yet" and unlocks when its mechanic lands.

import { allThieves, handMadeIds, handMadeMuseum, tuning, type ThiefKind } from '../sim/index.ts';
import { thiefColour } from '../look/index.ts';
import { CREW, CREW_ORDER, portrait } from '../crew/index.ts';
import './picker.css';

export interface PickerOptions {
  params: URLSearchParams;
  /** Open the heist with these URL parameters. */
  go: (params: URLSearchParams) => void;
}

/** The longest move range on the crew: the length of each card's move scale. */
const MOST_MOVE = Math.max(...Object.values(tuning.MOVE));

export function showCrewPicker(root: HTMLElement, options: PickerOptions): void {
  const seed = options.params.get('seed') ?? handMadeIds[0] ?? 'museum-1';
  if (!handMadeIds.includes(seed)) {
    root.className = 'heist-error';
    root.textContent = `No museum called ${seed} yet.`;
    return;
  }
  const museum = handMadeMuseum(seed);
  const seats = museum.start.length;
  const built = new Map(allThieves().map((t) => [t.kind, t]));
  const picked: ThiefKind[] = [];
  let focus: ThiefKind = CREW_ORDER.find((k) => built.has(k)) ?? CREW_ORDER[0]!;

  const moveOf = (kind: ThiefKind) => built.get(kind)?.move ?? (tuning.MOVE as Record<string, number>)[kind] ?? 0;
  const dots = (n: number) =>
    `<span class="pick-dots">${Array.from({ length: MOST_MOVE }, (_, i) => `<i${i < n ? '' : ' class="off"'}></i>`).join('')}</span>`;

  function start(): void {
    if (picked.length === 0) return;
    const params = new URLSearchParams({ seed, crew: picked.map((k) => built.get(k)!.letter).join('') });
    const view = options.params.get('view');
    if (view) params.set('view', view);
    options.go(params);
  }

  function toggle(kind: ThiefKind): void {
    focus = kind;
    if (!built.has(kind)) return;
    const i = picked.indexOf(kind);
    if (i >= 0) picked.splice(i, 1);
    else if (picked.length < seats) picked.push(kind);
  }

  const seat = (k: ThiefKind) => picked.indexOf(k) + 1;

  /** The strip that explains the focused thief. */
  function detail(): string {
    const who = CREW[focus]!;
    const why = !built.has(focus)
      ? `Not built yet: the ${who.role} arrives with their own issue.`
      : seat(focus)
        ? `In the crew, seat ${seat(focus)}. Click again to drop.`
        : picked.length >= seats
          ? `The van holds ${seats}. Drop someone first.`
          : 'Click to add to the crew.';
    const blocked = !built.has(focus) || (!seat(focus) && picked.length >= seats);
    return (
      `<div class="pick-h"><b>${who.name}</b><span>${who.role} · move ${moveOf(focus)}</span></div>` +
      `<span class="${blocked ? 'pick-why' : ''}">${why}</span><span class="pick-watch">&#9651; ${who.watch}</span>`
    );
  }

  function render(focusSel?: string): void {
    root.innerHTML =
      `<header class="pick-head"><b>${museum.map.name}</b><span>Pick your crew</span>` +
      `<span class="pick-count">${picked.length} of ${seats}</span>` +
      `<span class="pick-piece">Target: ${museum.map.target.title}, ${museum.map.target.artist}</span></header>` +
      `<p class="pick-note">who do we bring?</p>` +
      `<div class="pick-roster">${CREW_ORDER.map((k) => {
        const c = CREW[k]!;
        const can = built.has(k);
        return (
          `<button type="button" class="pick-card${seat(k) ? ' on' : ''}${can ? '' : ' locked'}${k === focus ? ' focus' : ''}" data-thief="${k}" ` +
          `aria-pressed="${seat(k) > 0}" aria-label="${c.name}, ${c.role}${can ? '' : ', not built yet'}"${can ? '' : ' aria-disabled="true"'}>` +
          `<span class="pick-fig">${portrait(k, 'full')}</span>` +
          (seat(k) ? `<span class="pick-seat">${seat(k)}</span>` : '') +
          (can ? '' : '<span class="pick-stamp">Not built yet</span>') +
          `<span class="pick-txt"><span class="pick-name">${c.name}</span>` +
          `<span class="pick-role"><span class="pick-chip" style="background:${thiefColour(k)}"></span>${c.role}</span>` +
          `<span class="pick-tag">${c.tagline}</span>` +
          `<span class="pick-move">Move ${dots(moveOf(k))} ${moveOf(k)}</span></span></button>`
        );
      }).join('')}</div>` +
      `<footer class="pick-dock">` +
      `<section class="pick-detail">${detail()}</section>` +
      `<section class="pick-crew"><span class="pick-k">Tonight's crew</span><div class="pick-slots">${Array.from({ length: seats }, (_, i) => {
        const k = picked[i];
        return k ? `<span class="pick-slot full">${portrait(k, 'mini')}${CREW[k]!.role}</span>` : `<span class="pick-slot">Empty seat</span>`;
      }).join('')}</div>` +
      `<button type="button" class="pick-go"${picked.length ? '' : ' disabled'}>${picked.length ? `Start the heist with ${picked.length}` : 'Pick a thief'}</button>` +
      `</section></footer>`;
    if (focusSel) root.querySelector<HTMLElement>(focusSel)?.focus();
  }

  root.className = 'pick';
  root.addEventListener('click', (e) => {
    const card = (e.target as Element).closest<HTMLElement>('[data-thief]');
    if (card) {
      toggle(card.dataset.thief!);
      render(`[data-thief="${card.dataset.thief}"]`);
    } else if ((e.target as Element).closest('.pick-go')) start();
  });
  root.addEventListener('pointerover', (e) => {
    const kind = (e.target as Element).closest<HTMLElement>('[data-thief]')?.dataset.thief;
    if (!kind || kind === focus) return;
    // Only the highlight and the strip change, so the card under the pointer stays put for a click.
    focus = kind;
    root.querySelectorAll('[data-thief]').forEach((c) => c.classList.toggle('focus', (c as HTMLElement).dataset.thief === kind));
    root.querySelector('.pick-detail')!.innerHTML = detail();
  });
  render();
}

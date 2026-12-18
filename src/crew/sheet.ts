// The crew sheet at ?crew-sheet: all six thieves as full figures, the crew bar
// at actual size and each info card with no heist behind it, as the crew-pick
// screen (#11) will show them. It is where the crew's look is reviewed, since
// the heist can only seat the thieves the simulation has built so far.

import { tuning } from '../sim/index.ts';
import { crewButton, infoCard } from './card.ts';
import { portrait } from './portrait.ts';
import { CREW, CREW_ORDER } from './roster.ts';
import './crew.css';

const { AP_PER_TURN } = tuning;

export function showCrewSheet(root: HTMLElement): void {
  root.className = 'crew-sheet';
  root.innerHTML =
    `<h2>The crew</h2>` +
    `<div class="crew-lineup">${CREW_ORDER.map(
      (kind) => `<figure data-portrait="${kind}">${portrait(kind, 'full')}<figcaption>${CREW[kind]!.name}<small>${CREW[kind]!.role}</small></figcaption></figure>`,
    ).join('')}</div>` +
    `<h3>Crew bar, actual size</h3>` +
    `<div class="crew-bar crew-sheet-bar">${CREW_ORDER.map((kind, i) => crewButton(kind, i + 1, i === 0 ? 1 : AP_PER_TURN, i === 0, false)).join('')}</div>` +
    `<h3>Info cards</h3>` +
    CREW_ORDER.map((kind) => `<section class="info-card" data-card="${kind}">${infoCard(kind, null, null)}</section>`).join('');
}

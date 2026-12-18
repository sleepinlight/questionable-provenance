import { createFlatView } from './render2d/index.ts';
import { SHEET_NAVY, startHeist } from './ui/index.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#sheet');
if (!canvas) throw new Error('missing #sheet canvas');
const sheet: HTMLCanvasElement = canvas;

function paint(): void {
  const ratio = window.devicePixelRatio || 1;
  sheet.width = Math.round(window.innerWidth * ratio);
  sheet.height = Math.round(window.innerHeight * ratio);
  const ctx = sheet.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = SHEET_NAVY;
  ctx.fillRect(0, 0, sheet.width, sheet.height);
}

paint();
window.addEventListener('resize', paint);

const params = new URLSearchParams(location.search);

// The collection wall opens at ?collection until the title screen (#11) links it.
if (params.has('collection')) {
  void import('./art/wall.ts').then(({ showCollectionWall }) =>
    showCollectionWall(document.body.appendChild(document.createElement('div')), localStorage),
  );
} else if (params.has('crew-sheet')) {
  // The six thieves' portraits and info cards, for review until the crew-pick screen (#11) shows them.
  document.querySelector('h1')?.remove();
  void import('./crew/sheet.ts').then(({ showCrewSheet }) => showCrewSheet(document.body.appendChild(document.createElement('div'))));
} else if (params.has('seed') || params.has('crew') || params.has('replay')) {
  // The heist screen. The flat view is the default until the three.js view
  // plays a heist as clearly (SPEC.md 2); ?view=3d opens the three.js view,
  // loaded only then. ?view=2d will keep forcing the flat one after the switch.
  document.querySelector('h1')?.remove();
  const root = document.body.appendChild(document.createElement('div'));
  if (params.get('view') === '3d') {
    void import('./render3d/index.ts').then(({ boardViewFor }) => startHeist(root, { params, createView: boardViewFor(params) }));
  } else startHeist(root, { params, createView: createFlatView });
} else {
  // Until the title screen (#11) exists, link the one playable museum.
  const play = document.createElement('a');
  play.className = 'title-play';
  play.href = '?seed=museum-1&crew=MS';
  play.textContent = 'Case the Halloran Annexe';
  document.body.append(play);
}

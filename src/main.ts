import { createFlatView } from './render2d/index.ts';
import { SHEET_NAVY } from './look/index.ts';
import { startHeist } from './ui/index.ts';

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
} else if (params.has('seed') && !params.has('crew') && !params.has('replay')) {
  // A museum with no crew yet: pick one (#66), then reload with ?crew=.
  document.querySelector('h1')?.remove();
  void import('./ui/picker.ts').then(({ showCrewPicker }) =>
    showCrewPicker(document.body.appendChild(document.createElement('div')), { params, go: (next) => location.assign(`?${next}`) }),
  );
} else if (params.has('crew') || params.has('replay')) {
  // The heist screen plays in the three.js view, loaded on its own chunk;
  // ?view=2d forces the flat one (SPEC.md 9).
  document.querySelector('h1')?.remove();
  const root = document.body.appendChild(document.createElement('div'));
  if (params.get('view') === '2d') startHeist(root, { params, createView: createFlatView });
  else void import('./render3d/index.ts').then(({ createBoardView }) => startHeist(root, { params, createView: createBoardView }));
} else {
  // Until the title screen (#11) exists, link the one playable museum.
  const play = document.createElement('a');
  play.className = 'title-play';
  play.href = '?seed=museum-1';
  play.textContent = 'Case the Halloran Annexe';
  document.body.append(play);
}

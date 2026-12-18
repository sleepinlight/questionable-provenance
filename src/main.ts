import { SHEET_NAVY } from './look/index.ts';
import type { CreateBoardView } from './board-view.ts';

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

/** Takes down the screen on show. */
let close: (() => void) | null = null;
/** Counts screens shown, so a slow lazy load for an old screen does not show. */
let shown = 0;

/** Open the screen for these parameters in this page: the old one is taken down first. */
const go = (next: URLSearchParams) => {
  history.pushState(null, '', `?${next.toString().replace(/%7E/g, '~')}`);
  show(next);
};
window.addEventListener('popstate', () => show(new URLSearchParams(location.search)));

/** The board view: the three.js one by default, the flat one at ?view=2d (SPEC.md 9). Each loads on its own chunk. */
function boardView(params: URLSearchParams): Promise<CreateBoardView> {
  return params.get('view') === '2d'
    ? import('./render2d/index.ts').then((m) => m.createFlatView)
    : import('./render3d/index.ts').then((m) => m.createBoardView);
}

// Screens (SPEC.md section 7): ?collection the wall, ?crew-sheet the six
// cards for review, ?seed alone case the joint, ?seed with ?crew or ?replay
// the heist (which shows the debrief when it ends), nothing the title.
function show(params: URLSearchParams): void {
  close?.();
  close = null;
  const id = ++shown;
  const root = document.body.appendChild(document.createElement('div'));
  const mount = (open: () => () => void) => {
    if (id === shown) close = open();
    else root.remove();
  };
  document.querySelector('h1')!.hidden = params.size > 0;
  if (params.has('collection')) {
    void import('./art/wall.ts').then(({ showCollectionWall }) =>
      mount(() => (showCollectionWall(root, localStorage), () => root.remove())),
    );
  } else if (params.has('crew-sheet')) {
    void import('./crew/sheet.ts').then(({ showCrewSheet }) => mount(() => (showCrewSheet(root), () => root.remove())));
  } else if (params.has('crew') || params.has('replay')) {
    void Promise.all([import('./ui/heist.ts'), boardView(params)]).then(([{ startHeist }, createView]) =>
      mount(() => {
        const stop = startHeist(root, { params, createView });
        return () => (stop(), root.remove());
      }),
    );
  } else if (params.has('seed')) {
    void Promise.all([import('./ui/case.ts'), boardView(params)]).then(([{ showCaseTheJoint }, createView]) =>
      mount(() => {
        const stop = showCaseTheJoint(root, { params, createView, go });
        return () => (stop(), root.remove());
      }),
    );
  } else {
    void import('./ui/title.ts').then(({ showTitle }) =>
      mount(() => {
        const stop = showTitle(root, { go });
        return () => (stop(), root.remove());
      }),
    );
  }
}

show(new URLSearchParams(location.search));

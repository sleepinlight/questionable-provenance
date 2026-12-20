import { SHEET_NAVY } from './look/index.ts';
import type { CreateBoardView } from './board-view.ts';
import { showError } from './ui/error.ts';
import { siteStore } from './ui/store.ts';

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

/** Saved settings, scores and the collection, made once; it keeps nothing when the browser blocks storage. */
const store = siteStore();

/** Takes down the screen on show. */
let close: (() => void) | null = null;
/** Counts screens shown, so a slow lazy load for an old screen does not show. */
let shown = 0;
/** The router's one-line note under the screen, such as why the board is flat. */
const note = document.body.appendChild(document.createElement('p'));
note.className = 'view-note';
note.hidden = true;

/** Open the screen for these parameters in this page: the old one is taken down first. */
const go = (next: URLSearchParams) => {
  history.pushState(null, '', `?${query(next)}`);
  show(next);
};
window.addEventListener('popstate', () => show(new URLSearchParams(location.search)));

const query = (params: URLSearchParams) => params.toString().replace(/%7E/g, '~');

/** The 3D view could not make its renderer: the screen reopens on the flat view instead. */
class No3d extends Error {}

/** The board view: the three.js one by default, the flat one at ?view=2d (SPEC.md 9). Each loads on its own chunk. */
function boardView(params: URLSearchParams): Promise<CreateBoardView> {
  return params.get('view') === '2d'
    ? import('./render2d/index.ts').then((m) => m.createFlatView)
    : import('./render3d/index.ts').then((m) => (container) => {
        try {
          return m.createBoardView(container);
        } catch (e) {
          throw new No3d(e instanceof Error ? e.message : String(e), { cause: e });
        }
      });
}

/** Reopen this screen on the flat view, keeping the address (and so a heist's replay), with a note saying why. */
function toFlat(why: string): void {
  const next = new URLSearchParams(location.search);
  next.set('view', '2d');
  history.replaceState(null, '', `?${query(next)}`);
  show(next);
  note.textContent = why;
  note.hidden = false;
}

/** A bug or a failed load anywhere: a 3D failure falls back to the flat view; anything else gets the error screen, once. */
function fail(error: unknown): void {
  console.error(error);
  if (error instanceof No3d) return toFlat('No 3D on this browser, so the board is drawn flat.');
  if (document.querySelector('.error-sheet')) return;
  takeDown();
  ++shown;
  document.querySelector('h1')!.hidden = true;
  const root = document.body.appendChild(document.createElement('div'));
  close = () => root.remove();
  const params = new URLSearchParams(location.search);
  showError(root, {
    error,
    link: location.href,
    replay: params.has('replay'),
    reload: () => location.reload(),
    home: () => go(new URLSearchParams()),
  });
}

window.addEventListener('error', (e) => {
  // Events without an error, such as a ResizeObserver loop notice, are not bugs.
  if (e.error != null) fail(e.error);
});
window.addEventListener('unhandledrejection', (e) => fail(e.reason));

/** Take the current screen down, even if its own teardown fails. */
function takeDown(): void {
  const stop = close;
  close = null;
  note.hidden = true;
  try {
    stop?.();
  } catch (e) {
    console.error(e);
  }
}

// Screens (SPEC.md section 7): ?collection the wall, ?switches the mini-game
// switches, ?crew-sheet the six cards for review, ?seed alone case the joint,
// ?seed with ?crew or ?replay the heist (which shows the debrief when it
// ends), nothing the title.
function show(params: URLSearchParams): void {
  takeDown();
  const id = ++shown;
  const root = document.body.appendChild(document.createElement('div'));
  /** Show a screen once its chunks load, unless another screen was asked for meanwhile; a failed load or start shows the error. */
  const mount = (load: Promise<() => () => void>) =>
    load
      .then((open) => {
        if (id !== shown) return root.remove();
        close = open();
      })
      .catch((e) => {
        root.remove();
        if (id === shown) fail(e);
      });
  document.querySelector('h1')!.hidden = params.size > 0;
  if (params.get('view') !== '2d') {
    // A lost WebGL context leaves the 3D board blank for good: switch to the flat view.
    root.addEventListener('webglcontextlost', () => id === shown && toFlat('The 3D view lost its graphics, so the board is drawn flat.'), true);
  }
  if (params.has('collection')) {
    void mount(import('./art/wall.ts').then(({ showCollectionWall }) => () => (showCollectionWall(root, store), () => root.remove())));
  } else if (params.has('switches')) {
    void mount(
      import('./ui/minigames/switches.ts').then(({ showSwitches }) => () => {
        const stop = showSwitches(root, { params, store });
        return () => (stop(), root.remove());
      }),
    );
  } else if (params.has('crew-sheet')) {
    void mount(import('./crew/sheet.ts').then(({ showCrewSheet }) => () => (showCrewSheet(root), () => root.remove())));
  } else if (params.has('crew') || params.has('replay')) {
    void mount(
      Promise.all([import('./ui/heist.ts'), boardView(params)]).then(([{ startHeist }, createView]) => () => {
        const stop = startHeist(root, { params, createView, store });
        return () => (stop(), root.remove());
      }),
    );
  } else if (params.has('seed')) {
    void mount(
      Promise.all([import('./ui/case.ts'), boardView(params)]).then(([{ showCaseTheJoint }, createView]) => () => {
        const stop = showCaseTheJoint(root, { params, createView, go });
        return () => (stop(), root.remove());
      }),
    );
  } else {
    void mount(
      import('./ui/title.ts').then(({ showTitle }) => () => {
        const stop = showTitle(root, { go, params, store });
        return () => (stop(), root.remove());
      }),
    );
  }
}

show(new URLSearchParams(location.search));

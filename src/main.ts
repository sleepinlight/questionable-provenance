import { SHEET_NAVY } from './ui/index.ts';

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

// The collection wall opens at ?collection until the title screen (#11) links it.
if (new URLSearchParams(location.search).has('collection')) {
  void import('./art/wall.ts').then(({ showCollectionWall }) =>
    showCollectionWall(document.body.appendChild(document.createElement('div')), localStorage),
  );
}

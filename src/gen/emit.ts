// A drafted museum as museum text (src/sim/museum.ts describes the format),
// mirrored as the seed says so the street can run along the top or the
// bottom and the service end can sit on either side. The target's whole
// label comes from the artwork generator, so the label always describes the
// picture (Andy, #148).

import { makeArtwork } from '../art/index.ts';
import type { Dir, Point } from '../sim/index.ts';
import { key, type Draft } from './build.ts';
import type { Random } from './random.ts';

/** How the finished museum is mirrored. */
export interface Flip {
  x: boolean;
  y: boolean;
}

export function makeFlip(rnd: Random): Flip {
  return { x: rnd.chance(0.5), y: rnd.chance(0.5) };
}

export function emitMuseum(draft: Draft, seed: string, flip: Flip, clock: number | null): string {
  const { layout } = draft;
  const W = layout.width;
  const H = layout.height;
  const grid: string[][] = [];
  for (let y = 0; y < H; y++) grid.push(Array.from({ length: W }, () => (y >= layout.streetY ? '=' : ',')));
  const b = layout.building;
  for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) grid[y]![x] = '#';
  const letter = (id: number) => String.fromCharCode(97 + id);
  for (const r of layout.rooms) for (let y = r.rect.y0; y <= r.rect.y1; y++) for (let x = r.rect.x0; x <= r.rect.x1; x++) grid[y]![x] = letter(r.id);
  // The notch: its floor and every wall that no room floor touches become grounds.
  for (const n of layout.notches) for (let y = n.y0; y <= n.y1; y++) for (let x = n.x0; x <= n.x1; x++) grid[y]![x] = ',';
  const floor = (x: number, y: number) => /[a-z]/.test(grid[y]?.[x] ?? '');
  for (let y = b.y0; y <= b.y1; y++) {
    for (let x = b.x0; x <= b.x1; x++) {
      if (grid[y]![x] !== '#') continue;
      let touches = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (floor(x + dx, y + dy)) touches = true;
      if (!touches) grid[y]![x] = ',';
    }
  }
  for (const v of draft.vans) for (const p of v) grid[p.y]![p.x] = 'V';
  for (const p of draft.hedges) grid[p.y]![p.x] = '%';
  for (const [k, g] of draft.glyphs) {
    const [x, y] = k.split(',').map(Number) as [number, number];
    grid[y]![x] = g;
  }

  const fx = (p: Point): Point => ({ x: flip.x ? W - 1 - p.x : p.x, y: flip.y ? H - 1 - p.y : p.y });
  const fd = (d: Dir): Dir => (flip.x && (d === 'E' || d === 'W') ? (d === 'E' ? 'W' : 'E') : flip.y && (d === 'N' || d === 'S') ? (d === 'N' ? 'S' : 'N') : d);
  const pt = (p: Point) => {
    const q = fx(p);
    return `${q.x},${q.y}`;
  };
  const rows = (flip.y ? [...grid].reverse() : grid).map((row) => (flip.x ? [...row].reverse() : row).join(''));

  const art = makeArtwork(seed);
  const header = [
    `// Generated museum ${seed} (SPEC.md 6.2).`,
    `name ${draft.name}`,
    `target ${art.kind === 'sculpture' ? 'heavy' : 'light'} ${[art.title, art.artist, String(art.year), art.note].map((s) => s.replace(/[|\n]/g, ' ')).join(' | ')}`,
    ...(clock === null ? [] : [`clock ${clock}`]),
    ...layout.rooms.map((r) => `room ${letter(r.id)} ${r.name}`),
    ...(draft.offPlan.length ? [`offplan ${draft.offPlan.flat().map(pt).join(' ')}`] : []),
    ...draft.cameras.map((c) => `camera ${pt(c.at)} ${c.facings.map(fd).join(' ')}`),
    ...draft.lasers.map((l) => `laser lit ${l.on} ${l.off} ${l.tiles.map(pt).join(' ')}`),
    ...draft.vents.map((v) => `vent ${v.map(pt).join(' ')}`),
    ...(draft.skylight ? [`skylight ${pt(draft.skylight.climb)} ${pt(draft.skylight.below)}`] : []),
    ...(draft.wired.length ? [`wire ${pt(draft.terminal)} ${draft.wired.map(pt).join(' ')}`] : []),
    ...draft.guards.map((g) => `guard ${g.id} ${fd(g.facing)} ${g.route.map(pt).join(' ')}`),
  ];
  return [...header, '---', ...rows].join('\n') + '\n';
}

// Check the fake: the Forger's swap (SPEC.md 3.11, issue #74). The museum's
// target and her fake hang side by side, both drawn by the artwork generator;
// the fake has three seeded differences, and the player clicks each one, on
// either picture. Arrow keys and Space play it from the keyboard. The puzzle
// comes from the challenge seed alone, so a swap is the same puzzle for
// everyone, and a click is judged where it lands: skill only, no roll.
//
// A miss holds the next click back for a moment, so clicking everywhere is
// slower than looking. What a level means in pixels and milliseconds lives
// here (the level itself comes from tuning.ts through the challenge).

import { drawArtwork, makeArtwork, type Artwork } from '../../../art/index.ts';
import { PALETTE, ink } from '../../../look/index.ts';
import { seeded, type At, type GameDef, type GameRun, type GameStart } from '../game.ts';

/** The fake's grid: each difference sits at the centre of its own cell, never next to another's. */
const COLS = 5;
const ROWS = 4;
/** Share of the picture kept clear of differences along each edge. */
const EDGE = 0.12;
/** Differences to find. */
const DIFFS = 3;
/** Milliseconds a miss holds the next click back. */
const MISS_MS = 700;
/** Per fumble: more time and a wider hit, for up to WIDEN_MAX fumbles. */
const MORE_MS = 2000;
const WIDEN = 3;
const WIDEN_MAX = 2;
/** Relaxed: no timer and a wider hit. */
const RELAXED_HIT = 1.3;

/** Each level: time allowed, how far from a difference a click still finds it (drawing units), and how big a difference is (share of the picture's shorter side). */
const LEVELS: Record<number, { budget: number; hit: number; size: number }> = {
  1: { budget: 12_000, hit: 20, size: 0.065 },
  2: { budget: 10_000, hit: 16, size: 0.052 },
  3: { budget: 8_000, hit: 13, size: 0.042 },
};

type Mark = 'spot' | 'bar' | 'block';
const MARKS: readonly Mark[] = ['spot', 'bar', 'block'];

export interface Difference {
  col: number;
  row: number;
  /** The centre, as a share of the picture's width and height. */
  u: number;
  v: number;
  mark: Mark;
  /** Turn of a bar, in radians. */
  angle: number;
}

export interface FakePuzzle {
  diffs: Difference[];
  /** Radius of a difference, as a share of the picture's shorter side. */
  size: number;
  /** How far from a difference a click finds it, in drawing units. */
  hit: number;
  /** Time allowed, ms, or null for none (Relaxed). */
  budget: number | null;
}

/** The puzzle for this swap: the same seed and level always give the same differences; fumbles only add time and widen the hit. */
export function fakePuzzle(o: Pick<GameStart, 'seed' | 'level' | 'fumbles' | 'relaxed'>): FakePuzzle {
  const lv = LEVELS[o.level] ?? LEVELS[2]!;
  const random = seeded(o.seed);
  const cells = Array.from({ length: COLS * ROWS }, (_, i) => i);
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cells[i], cells[j]] = [cells[j]!, cells[i]!];
  }
  const diffs: Difference[] = [];
  for (const cell of cells) {
    const col = cell % COLS;
    const row = Math.floor(cell / COLS);
    if (diffs.some((d) => Math.abs(d.col - col) < 2 && Math.abs(d.row - row) < 2)) continue;
    diffs.push({ col, row, u: centre(col, COLS), v: centre(row, ROWS), mark: MARKS[diffs.length % MARKS.length]!, angle: random() * Math.PI });
    if (diffs.length === DIFFS) break;
  }
  const widen = Math.min(o.fumbles, WIDEN_MAX);
  return {
    diffs,
    size: lv.size,
    hit: (lv.hit + WIDEN * widen) * (o.relaxed ? RELAXED_HIT : 1),
    budget: o.relaxed ? null : lv.budget + MORE_MS * widen,
  };
}

function centre(i: number, n: number): number {
  return EDGE + ((i + 0.5) * (1 - 2 * EDGE)) / n;
}

// The stage: the piece on the left, the fake on the right, each fitted into its box.
const BOX = { y: 22, w: 198, h: 192 };
const LEFT_X = 6;
const RIGHT_X = 216;

interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where a picture of this aspect sits in the box starting at x. */
function frame(x: number, aspect: number): Frame {
  const w = Math.min(BOX.w, BOX.h * aspect);
  const h = w / aspect;
  return { x: x + (BOX.w - w) / 2, y: BOX.y + (BOX.h - h) / 2, w, h };
}

/** A difference's centre in drawing units, on the picture in frame f. */
function spot(f: Frame, d: Difference): At {
  return { x: f.x + d.u * f.w, y: f.y + d.v * f.h };
}

const fake: GameDef = {
  name: 'Check the fake',
  how: 'Click the three places where her fake differs from the piece, on either picture. Arrow keys and Space work too.',
  start(svg, o): GameRun {
    const p = fakePuzzle(o);
    const art = makeArtwork(o.target);
    const { real, copy } = pictures(art, p);
    const frames = [frame(LEFT_X, art.aspect), frame(RIGHT_X, art.aspect)];
    const found = p.diffs.map(() => false);
    const cursor = { col: Math.floor(COLS / 2), row: Math.floor(ROWS / 2) };
    let held = -Infinity;
    const marks = build(svg, frames, real, copy);

    const find = (i: number, t: number): boolean => {
      if (i >= 0 && !found[i]) {
        found[i] = true;
        run.note = '';
      } else if (i < 0) {
        held = t + MISS_MS;
        run.note = 'Nothing different there.';
      }
      return found.every(Boolean);
    };
    const run: GameRun = {
      budget: p.budget,
      note: '',
      press(t, at) {
        if (t < held) return false;
        if (!at) return find(p.diffs.findIndex((d) => d.col === cursor.col && d.row === cursor.row), t);
        // A click on a difference already found does nothing, as Space on its cell does.
        const i = p.diffs.findIndex((d) => frames.some((f) => near(spot(f, d), at, p.hit)));
        return find(i, t);
      },
      key(_t, key) {
        const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
        if (step) {
          cursor.col = Math.max(0, Math.min(COLS - 1, cursor.col + step[0]!));
          cursor.row = Math.max(0, Math.min(ROWS - 1, cursor.row + step[1]!));
        }
        return false;
      },
      solve() {
        const i = found.indexOf(false);
        return i < 0 ? 0 : spot(frames[1]!, p.diffs[i]!);
      },
      draw(_t, active) {
        const parts: string[] = [];
        p.diffs.forEach((d, i) => {
          if (!found[i]) return;
          // Found: an amber ring with a tick, so it reads by shape as well as colour.
          for (const f of frames) {
            const c = spot(f, d);
            parts.push(
              `<circle cx="${c.x}" cy="${c.y}" r="${p.hit}" fill="none" stroke="${PALETTE.note}" stroke-width="2"/>`,
              `<path d="M${c.x - 5} ${c.y} l4 4 l7 -8" fill="none" stroke="${PALETTE.note}" stroke-width="2"/>`,
            );
          }
        });
        if (active) {
          const f = frames[1]!;
          const cw = (f.w * (1 - 2 * EDGE)) / COLS;
          const ch = (f.h * (1 - 2 * EDGE)) / ROWS;
          const x = f.x + f.w * EDGE + cursor.col * cw;
          const y = f.y + f.h * EDGE + cursor.row * ch;
          // A dark line under a light dashed one, so the cursor reads on light and dark pieces alike.
          const cell = `x="${x}" y="${y}" width="${cw}" height="${ch}" fill="none"`;
          parts.push(`<rect ${cell} stroke="${PALETTE.outline}" stroke-width="2"/>`, `<rect ${cell} stroke="${ink(1)}" stroke-dasharray="3 3"/>`);
        }
        const left = found.filter((x) => !x).length;
        parts.push(`<text x="414" y="13" fill="${ink(0.8)}" font-size="9" text-anchor="end">${left ? `${DIFFS - left} OF ${DIFFS} FOUND` : 'ALL FOUND'}</text>`);
        marks.innerHTML = parts.join('');
      },
    };
    return run;
  },
};

function near(a: At, b: At, r: number): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) <= r;
}

/** Lay out the two pictures once per go; returns the group the marks are drawn into each frame. */
function build(svg: SVGSVGElement, frames: Frame[], real: string, copy: string): SVGGElement {
  const label = (f: Frame, text: string) => `<text x="${f.x}" y="13" fill="${ink(0.8)}" font-size="9" letter-spacing="1.5">${text}</text>`;
  const picture = (f: Frame, href: string) =>
    `<image href="${href}" x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" preserveAspectRatio="none"/>` +
    `<rect x="${f.x - 0.5}" y="${f.y - 0.5}" width="${f.w + 1}" height="${f.h + 1}" fill="none" stroke="${ink(0.4)}"/>`;
  svg.innerHTML = label(frames[0]!, 'THE PIECE') + label(frames[1]!, 'HER FAKE') + picture(frames[0]!, real) + picture(frames[1]!, copy) + '<g class="fake-marks"></g>';
  return svg.querySelector<SVGGElement>('.fake-marks')!;
}

/** Pixels per drawing unit in the pictures, so they stay sharp on high-density screens. */
const SHARP = 2;

const cache = new Map<string, { real: string; copy: string }>();

/** The piece and the fake as image URLs: the fake is the same drawing with the differences painted on. A retry reuses them. */
function pictures(art: Artwork, p: FakePuzzle): { real: string; copy: string } {
  const key = `${art.seed}|${p.diffs.map((d) => `${d.col}${d.row}${d.mark}${d.angle}`).join()}|${p.size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const f = frame(0, art.aspect);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(f.w * SHARP);
  canvas.height = Math.round(f.h * SHARP);
  const g = canvas.getContext('2d')!;
  drawArtwork(g, art, canvas.width, canvas.height);
  const real = canvas.toDataURL();
  const r = Math.min(canvas.width, canvas.height) * p.size;
  for (const d of p.diffs) paint(g, art, d, d.u * canvas.width, d.v * canvas.height, r);
  const out = { real, copy: canvas.toDataURL() };
  cache.set(key, out);
  return out;
}

/** Paint one difference at x, y in whichever of the piece's own paints (its ground and three colours) stands out most from what is there. */
function paint(g: CanvasRenderingContext2D, art: Artwork, d: Difference, x: number, y: number, r: number): void {
  const px = g.getImageData(Math.max(0, x - r), Math.max(0, y - r), Math.ceil(r * 2), Math.ceil(r * 2)).data;
  const mean = [0, 0, 0];
  for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) mean[k]! += px[i + k]!;
  const n = px.length / 4 || 1;
  const choices = [art.palette.ground, ...art.palette.colours].map((s) => s.hex);
  const far = (hex: string) => {
    const v = parseInt(hex.slice(1), 16);
    return Math.hypot(((v >> 16) & 255) - mean[0]! / n, ((v >> 8) & 255) - mean[1]! / n, (v & 255) - mean[2]! / n);
  };
  g.save();
  g.fillStyle = choices.reduce((a, b) => (far(b) > far(a) ? b : a));
  g.translate(x, y);
  g.rotate(d.angle);
  g.beginPath();
  if (d.mark === 'spot') g.arc(0, 0, r, 0, Math.PI * 2);
  else if (d.mark === 'bar') g.rect(-r * 1.3, -r * 0.4, r * 2.6, r * 0.8);
  else g.rect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7);
  g.fill();
  g.restore();
}

export default fake;

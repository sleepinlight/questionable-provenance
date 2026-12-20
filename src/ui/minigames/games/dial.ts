// "Work the dial" (SPEC.md 3.11): opening a display case. Drag the dial round,
// or turn it with the arrow keys; a tick at the index glows within GLOW
// numbers of the right one, and grows as you close in. Release, or press
// Space, to set the number. Each number is turned to in the opposite direction
// to the one before, starting to the right (clockwise).
//
// Letting go away from the glow is only a new grip. Setting inside the glow
// but off the number misses, and the last number set slips. The combination
// comes from the challenge's seed, so the same case is the same dial for
// everyone. What a level means here: how many numbers, how close a set must
// be, and how long a go lasts.

import { PALETTE, ink } from '../../../look/index.ts';
import { seeded, type At, type GameDef, type GameRun, type GameStart } from '../game.ts';

const NUMBERS = 40;
/** Numbers either side of the right one at which the tick glows. */
const GLOW = 2;
/** Fewest numbers between one number of the combination and the next, so each one takes a real turn. */
const APART = 8;
/** Per level: numbers in the combination, how far off a set may be, and the time allowed. */
const LEVELS: Record<number, { count: number; tol: number; ms: number }> = {
  1: { count: 3, tol: 2, ms: 10000 },
  2: { count: 3, tol: 1, ms: 10000 },
  3: { count: 4, tol: 0, ms: 10000 },
};
/** Each fumble adds this much time to the next go; it also widens a set by one number, up to the glow. */
const FUMBLE_MS = 2500;
/** Numbers the solver turns between pointer moves: well under half a turn, so each move reads the right way round. */
const SOLVE_STEP = 8;

const CX = 120;
const CY = 122;
const R = 82;

const dial: GameDef = {
  name: 'Work the dial',
  how: 'Drag the dial round, or use the arrow keys, until the tick glows brightest, then let go or press Space. Alternate right and left.',
  start(svg: SVGSVGElement, o: GameStart): GameRun {
    const lv = LEVELS[Math.min(3, Math.max(1, o.level))]!;
    const tol = o.relaxed ? GLOW : Math.min(GLOW, lv.tol + o.fumbles);
    const combo = combination(o.seed, lv.count);
    /** Number under the index, as a float while dragging. Turning right (clockwise) lowers it. */
    let pos = 0;
    /** Numbers turned since the last set, right positive. */
    let travel = 0;
    let set = 0;
    /** Dragging: the pointer is down, at this angle round the dial (null near the middle). */
    let held = false;
    let grip: number | null = null;

    const current = () => mod(Math.round(pos), NUMBERS);
    const off = () => circular(current(), combo[set]!);
    const right = () => set % 2 === 0;
    const turn = (n: number) => {
      pos -= n;
      travel += n;
    };

    const attempt = (fromGrip: boolean): boolean => {
      run.note = '';
      const d = off();
      if (d > GLOW) {
        if (!fromGrip) run.note = 'No glow there.';
        return false;
      }
      if (right() ? travel <= 0 : travel >= 0) {
        run.note = `Turn it ${right() ? 'right' : 'left'} for this number.`;
        return false;
      }
      if (d > tol) {
        run.note = set > 0 ? 'Missed. The last number slipped.' : 'Missed.';
        if (set > 0) set -= 1;
        travel = 0;
        return false;
      }
      set += 1;
      travel = 0;
      pos = Math.round(pos);
      return set === combo.length;
    };

    const run: GameRun = {
      budget: o.relaxed ? null : lv.ms + o.fumbles * FUMBLE_MS,
      note: '',
      draw(_t, active) {
        draw(svg, { pos, combo, set, right: right(), glow: active ? GLOW - Math.min(GLOW + 1, off()) : -1 });
      },
      press(_t, at) {
        if (!at) return attempt(false);
        held = true;
        grip = angle(at);
        return false;
      },
      key(_t, key) {
        if (key === 'ArrowRight') turn(1);
        else if (key === 'ArrowLeft') turn(-1);
        return false;
      },
      drag(_t, at, phase) {
        if (!held) return false;
        const a = angle(at);
        if (a !== null) {
          // Degrees turned clockwise since the last event, the short way round.
          if (grip !== null) turn((mod(a - grip + 180, 360) - 180) / (360 / NUMBERS));
          grip = a;
        }
        if (phase === 'move') return false;
        held = false;
        grip = null;
        return attempt(true);
      },
      // Grip the dial at the top and turn it the way this number wants, a few numbers a step, letting go on it.
      solve() {
        const target = combo[set]!;
        const sign = right() ? 1 : -1;
        const n = mod(sign * (current() - target), NUMBERS) || NUMBERS;
        const path: At[] = [];
        for (let i = 0; i < n + SOLVE_STEP; i += SOLVE_STEP) {
          const a = (sign * Math.min(i, n) * 2 * Math.PI) / NUMBERS;
          path.push({ x: CX + (R - 15) * Math.sin(a), y: CY - (R - 15) * Math.cos(a) });
        }
        return path;
      },
    };
    return run;
  },
};

/** The combination: count numbers from the seed, each at least APART from the one before and from 0. */
function combination(seed: string, count: number): number[] {
  const roll = seeded(seed);
  const out: number[] = [];
  let last = 0;
  while (out.length < count) {
    const n = Math.floor(roll() * NUMBERS);
    if (circular(n, last) < APART) continue;
    out.push(n);
    last = n;
  }
  return out;
}

/** Pointer angle around the dial in degrees clockwise from the top, or null too near the middle to tell. */
function angle({ x, y }: At): number | null {
  if (Math.hypot(x - CX, y - CY) < 12) return null;
  return mod((Math.atan2(x - CX, -(y - CY)) * 180) / Math.PI, 360);
}

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

function circular(a: number, b: number): number {
  const d = mod(a - b, NUMBERS);
  return Math.min(d, NUMBERS - d);
}

interface Look {
  pos: number;
  combo: number[];
  set: number;
  right: boolean;
  /** How strongly the index glows, 0 to GLOW, or -1 for not at all. */
  glow: number;
}

const NS = 'http://www.w3.org/2000/svg';
function el(tag: string, attrs: Record<string, string | number>, text?: string): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  if (text !== undefined) e.textContent = text;
  return e;
}

function draw(svg: SVGSVGElement, s: Look): void {
  const INK = ink(1);
  const DIM = ink(0.45);
  const FAINT = ink(0.16);
  const AMBER = PALETTE.note;
  const parts: SVGElement[] = [];

  // The dial face turns; the index at the top stays.
  const face = el('g', { transform: `rotate(${(-s.pos * 360) / NUMBERS} ${CX} ${CY})` });
  face.append(el('circle', { cx: CX, cy: CY, r: R, fill: 'none', stroke: INK, 'stroke-width': 1.5 }));
  face.append(el('circle', { cx: CX, cy: CY, r: R - 30, fill: 'none', stroke: FAINT }));
  for (let n = 0; n < NUMBERS; n++) {
    const big = n % 5 === 0;
    const g = el('g', { transform: `rotate(${(n * 360) / NUMBERS} ${CX} ${CY})` });
    g.append(el('line', { x1: CX, x2: CX, y1: CY - R, y2: CY - R + (big ? 10 : 5), stroke: big ? INK : DIM, 'stroke-width': big ? 1.5 : 1 }));
    if (big) g.append(el('text', { x: CX, y: CY - R + 22, fill: DIM, 'font-size': 10, 'text-anchor': 'middle' }, String(n)));
    face.append(g);
  }
  face.append(el('line', { x1: CX, x2: CX, y1: CY - R + 32, y2: CY - 8, stroke: DIM, 'stroke-width': 2 }));
  parts.push(face);
  parts.push(el('circle', { cx: CX, cy: CY, r: 8, fill: 'none', stroke: INK }));

  // The index, and the glow: an amber bar that grows as the dial nears the number.
  parts.push(el('path', { d: `M${CX - 6} ${CY - R - 14} L${CX + 6} ${CY - R - 14} L${CX} ${CY - R - 4} Z`, fill: INK }));
  if (s.glow >= 0) {
    const len = 8 + s.glow * 7;
    parts.push(el('rect', { x: CX - 3, y: CY - R - 18 - len, width: 6, height: len, fill: AMBER, 'data-glow': s.glow }));
  }

  // The combination so far, with the way to turn for each number.
  const X = 250;
  parts.push(el('text', { x: X, y: 44, fill: DIM, 'font-size': 10 }, 'COMBINATION'));
  s.combo.forEach((n, i) => {
    const y = 70 + i * 26;
    const now = i === s.set;
    const done = i < s.set;
    parts.push(el('rect', { x: X - 4, y: y - 14, width: 150, height: 20, fill: 'none', stroke: now ? AMBER : FAINT, 'stroke-width': now ? 1.5 : 1 }));
    parts.push(arrow(X + 10, y - 4, i % 2 === 0, now ? AMBER : DIM));
    parts.push(el('text', { x: X + 24, y, fill: now ? INK : DIM, 'font-size': 10 }, i % 2 === 0 ? 'RIGHT' : 'LEFT'));
    parts.push(el('text', { x: X + 140, y, fill: done ? INK : DIM, 'font-size': 12, 'text-anchor': 'end' }, done ? pad(n) : '--'));
  });
  parts.push(el('text', { x: X, y: 202, fill: DIM, 'font-size': 10 }, `DIAL AT ${pad(mod(Math.round(s.pos), NUMBERS))}`));

  svg.replaceChildren(...parts);
  svg.dataset.dial = String(mod(Math.round(s.pos), NUMBERS));
  svg.dataset.set = String(s.set);
  // For tests: the same case always shows the same combination.
  svg.dataset.puzzle = s.combo.join('-');
}

/** A small turning arrow: clockwise for right, anticlockwise for left. */
function arrow(cx: number, cy: number, clockwise: boolean, colour: string): SVGElement {
  const g = el('g', { transform: clockwise ? '' : `translate(${2 * cx} 0) scale(-1 1)` });
  g.append(el('path', { d: `M${cx - 5} ${cy + 3} A6 6 0 1 1 ${cx + 5} ${cy + 3}`, fill: 'none', stroke: colour, 'stroke-width': 1.5 }));
  g.append(el('path', { d: `M${cx + 5} ${cy + 3} l3 -4 M${cx + 5} ${cy + 3} l-4 -2`, stroke: colour, 'stroke-width': 1.5 }));
  return g;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export default dial;

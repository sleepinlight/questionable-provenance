// Set the pins: the Safecracker's lock pick (SPEC.md 3.11). Pins bob at fixed
// rhythms; click, or press Space, as the lit pin's gap crosses the amber
// shear line. A miss drops the last pin set. The puzzle comes from the
// challenge seed alone, so a lock is the same puzzle for everyone, and a
// press is judged at the moment it is made: skill only, no roll.
//
// What a level means in pixels and milliseconds lives here (the level itself
// comes from tuning.ts through the challenge).

import { PALETTE, ink } from '../../../look/index.ts';
import { seeded, type GameDef, type GameRun, type GameStart } from '../game.ts';

/** How far a gap swings either side of the shear line, in drawing units. */
const SWING = 48;
/** Widening of the window per fumble, and the most fumbles that widen it. */
const WIDEN = 3;
const WIDEN_MAX = 2;
/** Relaxed: wider windows and slower pins, with no timer. */
const RELAXED = { window: 1.5, slower: 1.4 };
/** Positions per swing when motion is reduced: the gap steps between them and rests on the line twice a swing. */
const STEPS = 16;

/** Each level: pins, the half-height of the window, the time allowed, and the range of swing periods in ms. */
const LEVELS: Record<number, { pins: number; window: number; budget: number; period: [number, number] }> = {
  1: { pins: 4, window: 11, budget: 10_000, period: [1500, 2200] },
  2: { pins: 4, window: 8, budget: 8_000, period: [1100, 1800] },
  3: { pins: 5, window: 6, budget: 6_500, period: [900, 1500] },
};

export interface PinsPuzzle {
  /** Swing period of each pin, ms. */
  period: number[];
  /** Starting angle of each pin's swing. */
  phase: number[];
  /** Half-height of the window around the shear line a press must land in. */
  window: number;
  /** Time allowed, ms, or null for none (Relaxed). */
  budget: number | null;
  /** Reduced motion: the gap steps instead of gliding. */
  still: boolean;
}

/** The puzzle for this lock: the same seed and level always give the same pins; fumbles only widen the window. */
export function pinsPuzzle(o: Pick<GameStart, 'seed' | 'level' | 'fumbles' | 'relaxed' | 'still'>): PinsPuzzle {
  const lv = LEVELS[o.level] ?? LEVELS[2]!;
  const random = seeded(o.seed);
  const slower = o.relaxed ? RELAXED.slower : 1;
  const period: number[] = [];
  const phase: number[] = [];
  for (let i = 0; i < lv.pins; i++) {
    period.push((lv.period[0] + random() * (lv.period[1] - lv.period[0])) * slower);
    phase.push(random() * Math.PI * 2);
  }
  const window = (lv.window + WIDEN * Math.min(o.fumbles, WIDEN_MAX)) * (o.relaxed ? RELAXED.window : 1);
  return { period, phase, window, budget: o.relaxed ? null : lv.budget, still: o.still };
}

/** Where pin i's gap is at time t (ms into the run), as an offset from the shear line. */
export function gapAt(p: PinsPuzzle, i: number, t: number): number {
  let angle = (2 * Math.PI * t) / p.period[i]! + p.phase[i]!;
  if (p.still) angle = Math.round(angle / ((2 * Math.PI) / STEPS)) * ((2 * Math.PI) / STEPS);
  return SWING * Math.sin(angle);
}

/** The solver: the first time at or after t when pin i's gap sits on the shear line. */
export function nextHit(p: PinsPuzzle, i: number, t: number): number {
  const half = p.period[i]! / 2;
  // The gap crosses the line when the angle is a whole number of half turns.
  const k = Math.ceil(((2 * Math.PI * t) / p.period[i]! + p.phase[i]!) / Math.PI);
  return (k * Math.PI - p.phase[i]!) * (half / Math.PI);
}

const pins: GameDef = {
  name: 'Set the pins',
  how: 'Click, or press Space, as the lit pin’s gap crosses the amber shear line. A miss drops the last pin you set.',
  start(svg, o): GameRun {
    const p = pinsPuzzle(o);
    const set = p.period.map(() => false);
    const lit = () => set.indexOf(false);
    const run: GameRun = {
      budget: p.budget,
      note: '',
      press(t) {
        const i = lit();
        if (i < 0) return true;
        if (Math.abs(gapAt(p, i, t)) <= p.window) {
          set[i] = true;
          run.note = '';
        } else {
          const last = set.lastIndexOf(true);
          if (last >= 0) set[last] = false;
          run.note = last >= 0 ? 'Missed. The last pin dropped.' : 'Missed.';
        }
        return lit() < 0;
      },
      solve(t) {
        const i = lit();
        // Aim a little after now, so the press never lands before the solver's own moment.
        return i < 0 ? 0 : nextHit(p, i, t + 30) - t;
      },
      draw(t, active) {
        draw(svg, p, set, active ? lit() : -1, t);
      },
    };
    return run;
  },
};

const SHEAR = 110;
const LEFT = 60;
const WIDTH = 300;

function draw(svg: SVGSVGElement, p: PinsPuzzle, set: boolean[], lit: number, t: number): void {
  const amber = PALETTE.note;
  const n = set.length;
  const step = WIDTH / n;
  const parts: string[] = [
    `<rect x="${LEFT}" y="${SHEAR - p.window}" width="${WIDTH}" height="${p.window * 2}" fill="${amber}" fill-opacity="0.2"/>`,
    `<line x1="${LEFT}" x2="${LEFT + WIDTH}" y1="${SHEAR}" y2="${SHEAR}" stroke="${amber}" stroke-dasharray="4 3"/>`,
    `<text x="${LEFT + WIDTH + 6}" y="${SHEAR + 3}" fill="${amber}" font-size="9">SHEAR</text>`,
  ];
  for (let i = 0; i < n; i++) {
    const cx = LEFT + step * (i + 0.5);
    const g = SHEAR + (set[i] ? 0 : gapAt(p, i, t));
    const on = i === lit;
    const col = set[i] || on ? ink(1) : ink(0.4);
    parts.push(
      `<rect x="${cx - 16}" y="40" width="32" height="160" fill="none" stroke="${on ? amber : ink(0.16)}" stroke-width="${on ? 1.5 : 1}"/>`,
      // Driver pin above the gap, key pin below it.
      `<rect x="${cx - 9}" y="44" width="18" height="${Math.max(0, g - 47)}" fill="none" stroke="${col}" stroke-width="1.5"/>`,
      `<rect x="${cx - 9}" y="${g + 3}" width="18" height="${Math.max(0, 193 - g)}" fill="${col}" fill-opacity="${set[i] ? 0.9 : 0.5}"/>`,
    );
    // The lit pin carries a shape as well as a colour: a pointer on the shear line.
    if (on) parts.push(`<path d="M${cx - 26} ${SHEAR - 6} L${cx - 19} ${SHEAR} L${cx - 26} ${SHEAR + 6} Z" fill="${amber}"/>`);
    if (set[i]) parts.push(`<text x="${cx}" y="214" fill="${ink(1)}" font-size="10" text-anchor="middle">SET</text>`);
  }
  svg.innerHTML = parts.join('');
}

export default pins;

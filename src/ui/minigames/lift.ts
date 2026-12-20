// "Lift it level" (SPEC.md 3.11): taking the target. Drag the piece straight up
// off its hooks, or raise it with the arrow keys, while keeping the bubble of a
// spirit level between two amber marks. The piece pulls to one side as it
// rises, along a curve from the challenge's seed; moving your hand sideways
// (or Left and Right) tilts it back. The same piece pulls the same way for
// everyone. If the bubble leaves the marks the piece tips back onto its hooks;
// letting go sets it down there too. What a level means here: how far apart
// the marks are and how long a go lasts. The rules pick the level, so a heavy
// piece gives the Muscle wide marks and anyone else narrow ones.

import { PALETTE, ink } from '../../look/index.ts';
import { seeded, type At, type GameDef, type GameRun, type GameStart } from './game.ts';

/** How far the piece rises to clear its hooks, in stage units. */
const H = 60;
/** How hard the piece pulls sideways, in bubble units at its strongest. */
const PULL = 14;
/** Bubble units one stage unit of sideways hand moves the bubble. */
const HAND = 0.5;
/** Half the gap between the marks, in bubble units, at level 0; each level narrows it by STEP_W. */
const WIDE = 28;
const STEP_W = 5;
const NARROWEST = 6;
/** Each fumble widens the marks by this much; Relaxed by RELAXED_W. */
const FUMBLE_W = 3;
const RELAXED_W = 6;
/** Time allowed per go, shorter from level 3, and the time each fumble adds. */
const MS = 6000;
const HARD_MS = 4500;
const FUMBLE_MS = 1500;
/** Stage units one arrow key raises the piece, or moves the hand. */
const KEY_UP = 2;
const KEY_SIDE = 2;
/** Stage units the solver lifts in each stroke of its drag. */
const SOLVE_UP = 6;

export const lift: GameDef = {
  name: 'Lift it level',
  how: 'Drag the piece straight up, or hold the Up arrow, and steer with your hand, or Left and Right, to keep the bubble between the amber marks.',
  start(svg: SVGSVGElement, o: GameStart): GameRun {
    const marks = Math.max(NARROWEST, WIDE - STEP_W * o.level) + (o.relaxed ? RELAXED_W : FUMBLE_W * o.fumbles);
    const pull = pullCurve(o.seed);
    const puzzle = [1, 2, 3, 4, 5, 6].map((i) => pull((i * H) / 6).toFixed(2)).join(' ');
    /** How far the piece is off its hooks, and how far the hand is to the side. */
    let h = 0;
    let hand = 0;
    let grip: { x: number; y: number } | null = null;
    const bubble = (at = h, side = hand) => pull(at) + HAND * side;

    /**
     * Move the piece; true once it clears the hooks level. The bubble is
     * checked at every unit of height on the way, so a flick faster than the
     * pointer reports cannot jump past the pull.
     */
    const to = (nh: number, side: number): boolean => {
      nh = Math.min(H, Math.max(0, nh));
      run.note = '';
      const steps = Math.max(1, Math.ceil(Math.abs(nh - h)));
      for (let i = 1; i <= steps; i++) {
        const at = h + ((nh - h) * i) / steps;
        if (at > 0 && Math.abs(bubble(at, hand + ((side - hand) * i) / steps)) > marks) {
          drop('It tipped off level. Back on the hooks.');
          return false;
        }
      }
      h = nh;
      hand = side;
      return h >= H;
    };
    const drop = (note: string) => {
      h = 0;
      hand = 0;
      grip = null;
      run.note = note;
    };

    const run: GameRun = {
      budget: o.relaxed ? null : (o.level >= 3 ? HARD_MS : MS) + o.fumbles * FUMBLE_MS,
      note: '',
      draw() {
        draw(svg, { h, bubble: bubble(), marks, held: grip !== null, puzzle });
      },
      press(_t, at) {
        if (!at) {
          run.note = 'Drag it up, or use the arrow keys.';
          return false;
        }
        grip = { x: at.x - hand, y: at.y + h };
        return false;
      },
      key(_t, key) {
        if (key === 'ArrowUp') return to(h + KEY_UP, hand);
        if (key === 'ArrowDown') return to(h - KEY_UP, hand);
        if (key === 'ArrowLeft') return to(h, hand - KEY_SIDE);
        if (key === 'ArrowRight') return to(h, hand + KEY_SIDE);
        return false;
      },
      drag(_t, at, phase) {
        if (!grip) return false;
        const won = to(grip.y - at.y, at.x - grip.x);
        if (phase === 'up') {
          if (!won && h > 0) drop('Set down on the hooks.');
          grip = null;
        }
        return won;
      },
      // Grip the middle of the piece and lift it in a few strokes, steering each so the bubble ends dead level.
      solve() {
        const from = { x: MID, y: HOOK_Y + 8 - h + FH / 2 };
        const path: At[] = [from];
        for (let up = SOLVE_UP; up < H + SOLVE_UP; up += SOLVE_UP) {
          const at = Math.min(H, h + up);
          path.push({ x: from.x - pull(at) / HAND - hand, y: from.y - (at - h) });
        }
        return path;
      },
    };
    return run;
  },
};

/** How far the piece pulls the bubble at each height: two seeded waves, level on the hooks. */
function pullCurve(seed: string): (h: number) => number {
  const r = seeded(seed);
  const a1 = (2 * Math.PI * (1 + 0.4 * r())) / H;
  const a2 = (2 * Math.PI * (1.8 + 0.6 * r())) / H;
  const p1 = 2 * Math.PI * r();
  const p2 = 2 * Math.PI * r();
  const wave = (h: number) => 0.65 * Math.sin(a1 * h + p1) + 0.35 * Math.sin(a2 * h + p2);
  return (h) => PULL * (wave(h) - wave(0));
}

interface Look {
  h: number;
  bubble: number;
  marks: number;
  held: boolean;
  /** The pull along the lift, as text: tests check the same piece always pulls the same way. */
  puzzle: string;
}

const NS = 'http://www.w3.org/2000/svg';
function el(tag: string, attrs: Record<string, string | number>, text?: string): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Stage pixels per bubble unit on the level. */
const SCALE = 3;
const MID = 210;
/** Where the hooks hold the wire, and the frame's size. */
const HOOK_Y = 128;
const FW = 150;
const FH = 64;

function draw(svg: SVGSVGElement, s: Look): void {
  const INK = ink(1);
  const DIM = ink(0.45);
  const FAINT = ink(0.16);
  const AMBER = PALETTE.note;
  const parts: SVGElement[] = [];

  // The spirit level: amber marks with end ticks, and the bubble.
  const half = 104;
  parts.push(el('rect', { x: MID - half, y: 18, width: half * 2, height: 16, rx: 8, fill: 'none', stroke: INK }));
  for (const side of [-1, 1]) {
    const x = MID + side * Math.min(half - 4, s.marks * SCALE);
    parts.push(el('line', { x1: x, x2: x, y1: 14, y2: 38, stroke: AMBER, 'stroke-width': 2 }));
    parts.push(el('path', { d: `M${x} 11 l${-side * 6} -4 l0 8 Z`, fill: AMBER }));
  }
  const level = Math.abs(s.bubble) <= s.marks;
  const bx = MID + Math.max(-half + 8, Math.min(half - 8, s.bubble * SCALE));
  parts.push(el('circle', { cx: bx, cy: 26, r: 6, fill: level ? INK : 'none', stroke: INK, 'stroke-width': 1.5 }));

  // The goal: the wire clears the hooks at this line.
  const clear = HOOK_Y + 5 - H;
  parts.push(el('line', { x1: 60, x2: 360, y1: clear, y2: clear, stroke: AMBER, 'stroke-dasharray': '4 3' }));
  parts.push(el('text', { x: 366, y: clear + 3, fill: AMBER, 'font-size': 9 }, 'CLEAR'));

  // The hooks stay on the wall.
  for (const x of [MID - 36, MID + 36]) {
    parts.push(el('path', { d: `M${x} ${HOOK_Y - 12} L${x} ${HOOK_Y} q0 5 5 5 q5 0 5 -5`, fill: 'none', stroke: DIM, 'stroke-width': 2 }));
  }

  // The piece and its wire rise and tilt together.
  const top = HOOK_Y + 8 - s.h;
  const piece = el('g', { transform: `rotate(${s.bubble * 0.6} ${MID} ${top + FH / 2})` });
  const L = MID - FW / 2;
  piece.append(el('polyline', { points: `${L + 18},${top} ${MID - 31},${top - 3} ${MID + 41},${top - 3} ${L + FW - 18},${top}`, fill: 'none', stroke: DIM }));
  piece.append(el('rect', { x: L, y: top, width: FW, height: FH, fill: 'none', stroke: INK, 'stroke-width': 2 }));
  piece.append(el('rect', { x: L + 8, y: top + 8, width: FW - 16, height: FH - 16, fill: 'none', stroke: FAINT }));
  piece.append(el('path', { d: `M${L + 20} ${top + FH - 14} L${MID - 10} ${top + 22} L${MID + 12} ${top + 40} L${L + FW - 22} ${top + 16}`, fill: 'none', stroke: DIM }));
  if (s.held) piece.append(el('circle', { cx: MID, cy: top + FH / 2, r: 5, fill: 'none', stroke: AMBER, 'stroke-width': 1.5 }));
  parts.push(piece);

  parts.push(el('text', { x: 20, y: 212, fill: DIM, 'font-size': 10 }, `LIFTED ${Math.round((s.h / H) * 100)}%`));

  svg.replaceChildren(...parts);
  svg.dataset.lift = String(Math.round(s.h));
  svg.dataset.marks = String(s.marks);
  svg.dataset.puzzle = s.puzzle;
}

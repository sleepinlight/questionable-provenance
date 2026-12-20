// "Run for the van" (SPEC.md 3.6, issue #76): the getaway chase. The thief
// sprints left to right across the yard at a steady pace. Press (click, Space
// or Enter) as they reach each hedge or bollard to vault it, then once more
// at the van to dive in. A press too early or too late, or no press at all,
// is a stumble: the thief goes down and the police close in, and since the
// chase has no retry the overlay ends the run when the time is up. Relaxed
// has no timer, so a stumble only costs a moment: the next press gets them up.
//
// Skill only: where the obstacles stand comes from the challenge seed, so the
// same sprint is the same course every time.

import { ink, PALETTE } from '../../../look/index.ts';
import { seeded, type GameDef, type GameRun } from '../game.ts';

const NS = 'http://www.w3.org/2000/svg';

/** Where the sprint starts and where the van's door is, in the drawing's units. */
const START = 30;
const DOOR = 372;
const GROUND = 168;
/** Sprint time from the start to the van's door, in ms, by level. About 5 seconds (the design). */
const SPRINT_MS = [5200, 4800, 4300];
/** Obstacles before the van, by level. */
const OBSTACLES = [2, 3, 4];
/** Half the window to press in, in drawing units either side of the take-off point, by level; Relaxed widens it. */
const WINDOW = [26, 19, 14];
const RELAXED_WINDOW = 1.6;
/** Time allowed after the sprint: the last press can come a little late, and a stumble runs the clock out. */
const SLACK_MS = 700;
/** Take-off comes this far before an obstacle. */
const LEAD = 16;
/** Closest two obstacles may stand. */
const GAP = 52;
/** With reduced motion the runner steps this far instead of gliding. */
const STEP = 14;

interface Hurdle {
  x: number;
  kind: 'hedge' | 'bollard' | 'van';
}

/** The course for a seed and level: obstacles at seeded places, spaced out, then the van. */
export function course(seed: string, level: number): Hurdle[] {
  const random = seeded(seed);
  const n = OBSTACLES[level - 1] ?? OBSTACLES[1]!;
  const lo = START + 60;
  const hi = DOOR - 50;
  // Even slots with a seeded jitter, so obstacles never bunch and never sit on the start or the van.
  const slot = (hi - lo) / n;
  const out: Hurdle[] = [];
  for (let i = 0; i < n; i++) {
    const x = Math.round(lo + slot * i + (slot - GAP) * random() * 0.9 + GAP / 2);
    out.push({ x, kind: random() < 0.5 ? 'hedge' : 'bollard' });
  }
  out.push({ x: DOOR + LEAD, kind: 'van' });
  return out;
}

const run: GameDef = {
  name: 'Run for the van',
  how: 'Press as you reach each hedge or bollard to vault it, then once more at the van to dive in. One go.',
  start(svg, o): GameRun {
    const level = Math.min(3, Math.max(1, o.level));
    const hurdles = course(o.seed, level);
    const sprint = SPRINT_MS[level - 1]!;
    const speed = (DOOR - START) / sprint;
    const window = WINDOW[level - 1]! * (o.relaxed ? RELAXED_WINDOW : 1);
    // The runner's leg: from x0 at t0 at speed, until a stumble stops them at `down`.
    let x0 = START;
    let t0 = 0;
    let down: number | null = null;
    let cleared = 0;
    /** When the last vault took off, for its lift. */
    let vault: number | null = null;
    /** The last time drawn during the go: between and after goes the runner stays where it was. */
    let last = 0;
    let note = '';

    const xAt = (t: number) => (down !== null ? down : x0 + speed * Math.max(0, t - t0));
    const takeoff = (h: Hurdle) => h.x - LEAD;
    const fall = (x: number, why: string) => {
      down = x;
      note = o.relaxed ? `${why} Press to get up.` : `${why} Caught.`;
    };
    /** A runner who reached the next obstacle without vaulting it goes down at its foot. */
    const crash = (t: number) => {
      const h = hurdles[cleared];
      if (down === null && h && x0 + speed * (t - t0) > takeoff(h) + window) fall(takeoff(h) + window, h.kind === 'van' ? 'Ran past the van.' : `Into the ${h.kind}.`);
    };

    svg.replaceChildren();
    const g = (attrs: Record<string, string | number>, tag = 'g') => {
      const node = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
      return node;
    };
    // The yard: the ground line, a dashed run line, the van at the right.
    svg.append(
      g({ x1: 10, y1: GROUND, x2: 410, y2: GROUND, stroke: ink(0.7), 'stroke-width': 1.5 }, 'line'),
      g({ x1: START, y1: GROUND + 14, x2: DOOR, y2: GROUND + 14, stroke: ink(0.25), 'stroke-dasharray': '3 5' }, 'line'),
      g({ x: DOOR, y: GROUND - 62, width: 44, height: 62, fill: 'none', stroke: ink(0.9), 'stroke-width': 1.5 }, 'rect'),
      g({ x: DOOR + 4, y: GROUND - 56, width: 16, height: 52, fill: 'none', stroke: ink(0.6) }, 'rect'),
      g({ x: DOOR + 22, y: GROUND - 74, 'font-size': 10, fill: ink(0.8), 'text-anchor': 'middle' }, 'text'),
    );
    (svg.lastChild as SVGTextElement).textContent = 'VAN';
    const marks = hurdles.slice(0, -1).map((h) => {
      const shape =
        h.kind === 'hedge'
          ? g({ d: `M${h.x - 11},${GROUND} q0,-26 11,-26 q11,0 11,26 z`, fill: PALETTE.hedge, stroke: ink(0.85), 'stroke-width': 1.2 }, 'path')
          : g({ x: h.x - 4, y: GROUND - 24, width: 8, height: 24, rx: 3, fill: 'none', stroke: ink(0.85), 'stroke-width': 1.5 }, 'rect');
      svg.append(shape);
      return shape;
    });
    // The take-off zone of the next obstacle: an amber bracket under the ground line, a shape as well as a colour.
    const zone = g({ fill: 'none', stroke: PALETTE.note, 'stroke-width': 2 }, 'path');
    // Police lights behind the runner, closing in as time runs out.
    const police = g({ r: 6, cy: GROUND - 40, fill: PALETTE.alarm }, 'circle');
    const runner = g({});
    runner.append(
      g({ r: 6, cx: 0, cy: -34, fill: 'none', stroke: ink(1), 'stroke-width': 2 }, 'circle'),
      g({ d: 'M0,-28 L0,-12 M0,-12 L-7,0 M0,-12 L7,0 M0,-22 L-8,-16 M0,-22 L8,-17', stroke: ink(1), 'stroke-width': 2, fill: 'none' }, 'path'),
    );
    svg.append(zone, police, runner);

    return {
      budget: o.relaxed ? null : sprint + SLACK_MS,
      get note() {
        return note;
      },
      draw(now, active) {
        if (active) {
          last = now;
          crash(now);
        }
        const t = last;
        let x = xAt(t);
        if (o.still) x = START + Math.floor((x - START) / STEP) * STEP;
        // A vault lifts the runner for a moment.
        const lift = vault !== null && t - vault < 260 ? Math.sin(((t - vault) / 260) * Math.PI) * 26 : 0;
        const fallen = down !== null;
        runner.setAttribute('transform', `translate(${x},${GROUND - (o.still ? 0 : lift)})${fallen ? ' rotate(80)' : ''}`);
        const h = hurdles[cleared];
        zone.setAttribute('d', h ? `M${takeoff(h) - window},${GROUND + 6} v6 h${2 * window} v-6` : '');
        zone.setAttribute('visibility', h && !fallen ? 'visible' : 'hidden');
        marks.forEach((m, i) => m.setAttribute('opacity', i < cleared ? '0.45' : '1'));
        const behind = START - 20 + Math.min(1, t / (sprint + SLACK_MS)) * (fallen ? x - START + 10 : 10);
        police.setAttribute('cx', String(behind));
        police.setAttribute('opacity', Math.floor(t / 250) % 2 ? '0.4' : '1');
      },
      press(t) {
        crash(t);
        if (down !== null) {
          if (!o.relaxed) return false;
          // Relaxed: up again, a few steps back from the obstacle they fell at, to have another go at it.
          x0 = Math.max(START, Math.min(down, takeoff(hurdles[cleared]!) - window - 30));
          t0 = t;
          down = null;
          note = '';
          return false;
        }
        const h = hurdles[cleared]!;
        const x = xAt(t);
        if (Math.abs(x - takeoff(h)) > window) {
          fall(x, x < takeoff(h) ? 'Jumped too soon.' : 'Too late.');
          return false;
        }
        cleared += 1;
        vault = t;
        note = h.kind === 'van' ? 'In the van.' : 'Over.';
        return h.kind === 'van';
      },
      solve(t) {
        if (down !== null) return 0;
        const h = hurdles[cleared]!;
        return t0 + (takeoff(h) - x0) / speed - t;
      },
    };
  },
};

export default run;

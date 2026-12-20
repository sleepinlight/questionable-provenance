// "Route the signal" (SPEC.md 3.11, issue #73): the Hacker's log-in, the first
// time she works a terminal each time she sits down. A grid of wire tiles lies
// between the terminal on the left and the network on the right; click a tile,
// or move the cursor with the arrow keys and press Space, to turn it a quarter
// turn until one wire runs from the terminal to the network. Pure reasoning,
// no reflexes: the time limit is the only pressure.
//
// The puzzle comes from the challenge seed alone: one route through the grid
// is chosen, its tiles are turned off true, and every other tile is a decoy,
// so the same terminal is the same puzzle for everyone and is always
// solvable. A fumble keeps the puzzle and adds time.

import { ink, PALETTE } from '../../../look/index.ts';
import { seeded, type At, type GameDef, type GameRun } from '../game.ts';

type Side = 'N' | 'E' | 'S' | 'W';
type Kind = 'straight' | 'corner';

/** Sides in clockwise order: a quarter turn moves each side one place along. */
const CLOCKWISE: Side[] = ['N', 'E', 'S', 'W'];
const STEP: Record<Side, At> = { N: { x: 0, y: -1 }, E: { x: 1, y: 0 }, S: { x: 0, y: 1 }, W: { x: -1, y: 0 } };
const OPPOSITE: Record<Side, Side> = { N: 'S', E: 'W', S: 'N', W: 'E' };
/** The sides a tile joins before any turn. */
const BASE: Record<Kind, Side[]> = { straight: ['W', 'E'], corner: ['N', 'E'] };

/**
 * Each level's grid and time. size: tiles a side. route: the fewest tiles the
 * signal's route crosses. ms: time for a go. The signal enters the grid on
 * row `from` and leaves it on row `to`.
 */
const LEVELS: Record<number, { size: number; route: number; ms: number; from: number; to: number }> = {
  1: { size: 3, route: 5, ms: 15_000, from: 1, to: 1 },
  2: { size: 3, route: 7, ms: 12_000, from: 1, to: 1 },
  3: { size: 4, route: 8, ms: 16_000, from: 1, to: 2 },
};
/** Time each fumble adds to the next go. */
const FUMBLE_MS = 4_000;
/** A tile glides through a quarter turn in this long, unless motion is reduced. */
const TURN_MS = 110;

export interface Tile {
  x: number;
  y: number;
  kind: Kind;
  /** Quarter turns clockwise from BASE. */
  turns: number;
}

/** A puzzle: the grid, where the signal enters and leaves, and the route the seed chose. */
export interface Wiring {
  size: number;
  from: number;
  to: number;
  tiles: Tile[];
  /** The chosen route, in order: a way to win, though not always the only one. */
  route: { x: number; y: number; turns: number[] }[];
}

/** The sides a tile joins as it is turned now. */
export function sides(t: Pick<Tile, 'kind' | 'turns'>): Side[] {
  return BASE[t.kind].map((s) => CLOCKWISE[(CLOCKWISE.indexOf(s) + t.turns) % 4]!);
}

const tileAt = (w: Wiring, x: number, y: number) => w.tiles[y * w.size + x];

/** The puzzle for a seed and level: always solvable, never already solved. */
export function wiring(seed: string, level: number): Wiring {
  const { size, route: shortest, from, to } = LEVELS[level] ?? LEVELS[2]!;
  const next = seeded(seed);
  const pick = <T>(xs: T[]): T => xs[Math.floor(next() * xs.length)]!;

  // Every route from the entry tile to the exit tile that visits no tile
  // twice; one at least `shortest` tiles long is the puzzle's.
  const routes: At[][] = [];
  const walk = (path: At[]) => {
    const here = path[path.length - 1]!;
    if (here.x === size - 1 && here.y === to) return void routes.push([...path]);
    for (const s of CLOCKWISE) {
      const p = { x: here.x + STEP[s].x, y: here.y + STEP[s].y };
      if (p.x < 0 || p.y < 0 || p.x >= size || p.y >= size || path.some((q) => q.x === p.x && q.y === p.y)) continue;
      walk([...path, p]);
    }
  };
  walk([{ x: 0, y: from }]);
  const long = routes.filter((r) => r.length >= shortest);
  const path = pick(long.length ? long : routes);

  const side = (a: At, b: At) => CLOCKWISE.find((s) => a.x + STEP[s].x === b.x && a.y + STEP[s].y === b.y)!;
  const route = path.map((p, i) => {
    const ends = [i === 0 ? 'W' : side(p, path[i - 1]!), i === path.length - 1 ? 'E' : side(p, path[i + 1]!)] as Side[];
    const kind: Kind = ends[0] === OPPOSITE[ends[1]!] ? 'straight' : 'corner';
    const turns = [0, 1, 2, 3].filter((n) => sides({ kind, turns: n }).every((s) => ends.includes(s)));
    return { ...p, kind, turns };
  });

  const tiles: Tile[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const on = route.find((r) => r.x === x && r.y === y);
      // A route tile starts off true; any other tile is a decoy at any angle.
      const turns = on ? pick([0, 1, 2, 3].filter((n) => !on.turns.includes(n))) : Math.floor(next() * 4);
      tiles.push({ x, y, kind: on ? on.kind : next() < 0.5 ? 'straight' : 'corner', turns });
    }
  }
  const w: Wiring = { size, from, to, tiles, route: route.map(({ x, y, turns }) => ({ x, y, turns })) };
  // Decoys can line up into a route of their own; turn the first route tile
  // on until they do not. Its wrong angles never complete the chosen route.
  const first = tileAt(w, path[0]!.x, path[0]!.y)!;
  for (let i = 0; i < 4 && signal(w).done; i++) {
    first.turns = (first.turns + 1) % 4;
    if (route[0]!.turns.includes(first.turns)) first.turns = (first.turns + 1) % 4;
  }
  return w;
}

/** Tiles the signal reaches from the terminal, by index, and whether it reaches the network. */
export function signal(w: Wiring): { on: Set<number>; done: boolean } {
  const on = new Set<number>();
  let at: At = { x: 0, y: w.from };
  let enter: Side = 'W';
  for (;;) {
    if (at.x < 0 || at.y < 0 || at.x >= w.size || at.y >= w.size) return { on, done: false };
    const i = at.y * w.size + at.x;
    const t = w.tiles[i]!;
    const s = sides(t);
    if (on.has(i) || !s.includes(enter)) return { on, done: false };
    on.add(i);
    const out = s.find((x) => x !== enter)!;
    if (at.x === w.size - 1 && at.y === w.to && out === 'E') return { on, done: true };
    at = { x: at.x + STEP[out].x, y: at.y + STEP[out].y };
    enter = OPPOSITE[out];
  }
}

/** The next tile to click to win: the first route tile still off true, or null when the route is done. */
export function nextTurn(w: Wiring): At | null {
  const r = w.route.find((r) => !r.turns.includes(tileAt(w, r.x, r.y)!.turns));
  return r ? { x: r.x, y: r.y } : null;
}

const SVG = 'http://www.w3.org/2000/svg';
const AMBER = PALETTE.note;
const LINE = ink(0.9);
const DIM = ink(0.45);
const FAINT = ink(0.14);

function shape(tag: string, attrs: Record<string, string | number>, text?: string): SVGElement {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
}

const wires: GameDef = {
  name: 'Route the signal',
  how: 'Click a tile to turn it until one wire runs from the terminal to the network. Arrow keys and Space work too.',
  start(svg, o): GameRun {
    const level = LEVELS[o.level] ?? LEVELS[2]!;
    const w = wiring(o.seed, o.level);
    const cell = w.size === 3 ? 56 : 44;
    const left = (420 - w.size * cell) / 2;
    const top = (220 - w.size * cell) / 2;
    const centre = (x: number, y: number) => ({ x: left + (x + 0.5) * cell, y: top + (y + 0.5) * cell });
    /** Each tile's drawn angle while it glides: from, to, and when it started. */
    const glide = w.tiles.map((t) => ({ from: t.turns * 90, to: t.turns * 90, at: 0 }));
    const cursor = { x: 0, y: w.from };
    let keys = false;
    let done = false;
    /** The wiring stays hidden until the first go starts, so nobody solves it with the clock stopped. A retry shows it at once. */
    let shown = o.fumbles > 0;
    const root = shape('g', {});
    svg.replaceChildren(root);

    const angle = (i: number, t: number, active: boolean) => {
      const g = glide[i]!;
      const p = o.still || !active ? 1 : Math.min(1, Math.max(0, (t - g.at) / TURN_MS));
      return g.from + (g.to - g.from) * (1 - (1 - p) * (1 - p));
    };
    const turn = (x: number, y: number, t: number) => {
      const i = y * w.size + x;
      const tile = w.tiles[i]!;
      glide[i] = { from: angle(i, t, true), to: glide[i]!.to + 90, at: t };
      tile.turns = (tile.turns + 1) % 4;
      done = signal(w).done;
      return done;
    };

    const box = (x: number, y: number, label: string, lit: boolean) => {
      root.append(shape('rect', { x, y: y - 16, width: 80, height: 32, fill: 'none', stroke: lit ? AMBER : LINE, 'stroke-width': lit ? 2 : 1 }));
      // Lit: a second outline, so the win reads by shape as well as colour.
      if (lit) root.append(shape('rect', { x: x + 4, y: y - 12, width: 72, height: 24, fill: 'none', stroke: AMBER, 'stroke-width': 1 }));
      root.append(shape('text', { x: x + 40, y: y + 4, fill: lit ? AMBER : LINE, 'font-size': 10, 'text-anchor': 'middle', 'letter-spacing': '0.12em' }, label));
    };

    return {
      budget: o.relaxed ? null : level.ms + o.fumbles * FUMBLE_MS,
      note: '',
      draw(t, active) {
        root.replaceChildren();
        const { on } = signal(w);
        const inY = centre(0, w.from).y;
        const outY = centre(0, w.to).y;
        box(left - 106, inY, 'TERMINAL', false);
        root.append(shape('line', { x1: left - 26, x2: left, y1: inY, y2: inY, stroke: AMBER, 'stroke-width': 4 }));
        root.append(shape('line', { x1: left + w.size * cell, x2: left + w.size * cell + 26, y1: outY, y2: outY, stroke: done ? AMBER : DIM, 'stroke-width': done ? 4 : 3 }));
        box(left + w.size * cell + 26, outY, done ? 'ONLINE' : 'NETWORK', done);
        shown ||= active;
        w.tiles.forEach((tile, i) => {
          const c = centre(tile.x, tile.y);
          const lit = on.has(i);
          root.append(shape('rect', { x: c.x - cell / 2 + 2, y: c.y - cell / 2 + 2, width: cell - 4, height: cell - 4, fill: ink(0.04), stroke: FAINT }));
          if (!shown) return;
          const g = shape('g', { transform: `rotate(${angle(i, t, active)} ${c.x} ${c.y})` });
          for (const s of BASE[tile.kind]) {
            const d = STEP[s];
            g.append(shape('line', { x1: c.x, y1: c.y, x2: c.x + (d.x * cell) / 2, y2: c.y + (d.y * cell) / 2, stroke: lit ? AMBER : LINE, 'stroke-width': lit ? 5 : 3, 'stroke-linecap': 'square' }));
          }
          root.append(g);
          // A live tile has a solid joint; a dead one, a hollow ring.
          root.append(shape('circle', { cx: c.x, cy: c.y, r: lit ? 4 : 3, fill: lit ? AMBER : 'none', stroke: lit ? AMBER : LINE, 'stroke-width': 1.5 }));
        });
        if (active && keys) {
          const c = centre(cursor.x, cursor.y);
          const h = cell / 2 - 1;
          const k = 9;
          const corners = [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ];
          for (const [sx, sy] of corners) {
            const x = c.x + sx! * h;
            const y = c.y + sy! * h;
            root.append(shape('path', { d: `M${x - sx! * k} ${y} H${x} V${y - sy! * k}`, fill: 'none', stroke: AMBER, 'stroke-width': 2 }));
          }
        }
      },
      press(t, at) {
        if (done) return true;
        if (!at) return turn(cursor.x, cursor.y, t);
        const x = Math.floor((at.x - left) / cell);
        const y = Math.floor((at.y - top) / cell);
        if (x < 0 || y < 0 || x >= w.size || y >= w.size) return false;
        cursor.x = x;
        cursor.y = y;
        return turn(x, y, t);
      },
      key(_t, key) {
        const s = ({ ArrowUp: 'N', ArrowRight: 'E', ArrowDown: 'S', ArrowLeft: 'W' } as Record<string, Side>)[key];
        if (!s) return done;
        keys = true;
        cursor.x = Math.min(w.size - 1, Math.max(0, cursor.x + STEP[s].x));
        cursor.y = Math.min(w.size - 1, Math.max(0, cursor.y + STEP[s].y));
        return done;
      },
      solve() {
        const n = nextTurn(w);
        return n ? centre(n.x, n.y) : 0;
      },
    };
  },
};

export default wires;

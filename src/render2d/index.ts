// The flat top-down view (SPEC.md section 9): the agents' test surface and the
// fallback for the three.js view. Canvas 2D, one tile per grid square. It
// draws only the PlayerView and the overlay it is handed, tweens pieces along
// the paths in events, and reports pointer input in tiles.

import type { BoardInput, BoardOverlay, BoardView, CreateBoardView } from '../board-view.ts';
import { same, thiefDef, type Dir, type Fixture, type PlayerView, type Point, type SimEvent } from '../sim/index.ts';
import { crowdOffsets, ink, MOTION, PALETTE, PANELS, thiefColour, walkMs, walkProgress } from '../look/index.ts';
import { lookOf } from './fixtures/index.ts';

const MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
/** Milliseconds for a guard turning in place. Walks follow MOTION in src/look/motion.ts. */
const TURN_MS = MOTION.turnMs;
const RING_MS = 700;
const FLASH_MS = 600;
/** Pointer travel in pixels before a press becomes a pan. */
const DRAG_PX = 5;

const ANGLE: Record<Dir, number> = { N: -Math.PI / 2, E: 0, S: Math.PI / 2, W: Math.PI };

const EMPTY_OVERLAY: BoardOverlay = { selected: null, reachable: [], path: null, actions: [], nextTurn: null, hover: null };

/** A piece's place in tiles (fractional while tweening) and facing in radians. */
interface Pose {
  x: number;
  y: number;
  angle: number;
}

/** One scheduled animation, in milliseconds from the start of play(). */
type Tween =
  | { kind: 'walk'; actor: string; start: number; path: Point[]; from: Point; facing: boolean }
  | { kind: 'turn'; actor: string; start: number; to: number }
  | { kind: 'ring'; start: number; at: Point; radius: number; colour: string }
  | { kind: 'flash'; start: number; at: Point; colour: string };

interface Playing {
  tweens: Tween[];
  end: number;
  t0: number;
  next: PlayerView;
  resolve: () => void;
}

declare global {
  interface Window {
    /** Test hook: the client pixel at the centre of a tile in the flat view. */
    flatView?: { tileCenter(tile: Point): { x: number; y: number } };
  }
}

export const createFlatView: CreateBoardView = (container) => new FlatView(container);

class FlatView implements BoardView {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private view: PlayerView | null = null;
  private overlay: BoardOverlay = EMPTY_OVERLAY;
  private handler: (input: BoardInput) => void = () => {};
  /** Tile size and the pixel of tile 0,0's corner, in CSS pixels. */
  private cam = { ts: 32, ox: 0, oy: 0 };
  /** Refit the map on resize until the player pans or zooms. */
  private auto = true;
  private fitted = false;
  private poses = new Map<string, Pose>();
  private playing: Playing | null = null;
  private frame = 0;
  private hoverTile: Point | null = null;
  private press: { x: number; y: number; ox: number; oy: number; dragging: boolean } | null = null;
  private readonly cleanup: (() => void)[] = [];

  constructor(private readonly container: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'flat-board';
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;';
    container.append(this.canvas);
    const g = this.canvas.getContext('2d');
    if (!g) throw new Error('no 2D canvas');
    this.g = g;
    this.listen();
    window.flatView = { tileCenter: (p) => this.tileCenter(p) };
  }

  show(view: PlayerView): void {
    this.finish();
    this.view = view;
    this.poses = posesOf(view);
    if (!this.fitted) this.fit();
    this.draw();
  }

  play(events: readonly SimEvent[], view: PlayerView): Promise<void> {
    this.finish();
    if (!this.view) {
      this.show(view);
      return Promise.resolve();
    }
    const { tweens, end } = schedule(events, this.poses);
    if (tweens.length === 0) {
      this.show(view);
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.playing = { tweens, end, t0: performance.now(), next: view, resolve };
      const tick = (): void => {
        if (!this.playing) return;
        if (performance.now() - this.playing.t0 >= this.playing.end) {
          this.finish();
          return;
        }
        this.draw();
        this.frame = requestAnimationFrame(tick);
      };
      this.frame = requestAnimationFrame(tick);
    });
  }

  skip(): void {
    this.finish();
  }

  setOverlay(overlay: BoardOverlay): void {
    this.overlay = overlay;
    this.draw();
  }

  focus(tile: Point): void {
    const { left, top, right, bottom } = this.clear();
    const c = this.tileCenter(tile, false);
    const margin = Math.min(right - left, bottom - top) * 0.15;
    // Pan only as far as it takes to bring the tile inside the margin, so the rest of the map stays put.
    const dx = Math.max(left + margin - c.x, Math.min(0, right - margin - c.x));
    const dy = Math.max(top + margin - c.y, Math.min(0, bottom - margin - c.y));
    if (dx === 0 && dy === 0) return;
    this.cam.ox += dx;
    this.cam.oy += dy;
    this.auto = false;
    this.draw();
  }

  onInput(handler: (input: BoardInput) => void): void {
    this.handler = handler;
  }

  destroy(): void {
    this.finish();
    for (const off of this.cleanup) off();
    this.canvas.remove();
    if (window.flatView?.tileCenter) delete window.flatView;
  }

  /** End any running play() on its final view. */
  private finish(): void {
    const p = this.playing;
    if (!p) return;
    this.playing = null;
    cancelAnimationFrame(this.frame);
    this.view = p.next;
    this.poses = posesOf(p.next);
    this.draw();
    p.resolve();
  }

  // ---- camera and input --------------------------------------------------

  private size(): { width: number; height: number } {
    const r = this.container.getBoundingClientRect();
    return { width: r.width, height: r.height };
  }

  /** The part of the board the heist screen's panels leave uncovered, in CSS pixels. */
  private clear(): { left: number; top: number; right: number; bottom: number } {
    const { width, height } = this.size();
    return { left: PANELS.left, top: PANELS.top, right: width - PANELS.right, bottom: height - PANELS.bottom };
  }

  /** Fit the whole map in the uncovered part of the board. */
  private fit(): void {
    if (!this.view) return;
    const { width, height } = this.size();
    if (width === 0 || height === 0) return;
    const { map } = this.view;
    const { left, top, right, bottom } = this.clear();
    const ts = Math.floor(Math.min((right - left - 30) / map.width, (bottom - top - 20) / map.height));
    this.cam.ts = Math.max(12, Math.min(48, ts));
    this.cam.ox = Math.round(left + (right - left - map.width * this.cam.ts) / 2);
    this.cam.oy = Math.round(top + (bottom - top - map.height * this.cam.ts) / 2);
    this.fitted = true;
  }

  private tileCenter(p: Point, client = true): { x: number; y: number } {
    const r = client ? this.canvas.getBoundingClientRect() : { left: 0, top: 0 };
    return {
      x: r.left + this.cam.ox + (p.x + 0.5) * this.cam.ts,
      y: r.top + this.cam.oy + (p.y + 0.5) * this.cam.ts,
    };
  }

  private tileAt(e: { clientX: number; clientY: number }): Point {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: Math.floor((e.clientX - r.left - this.cam.ox) / this.cam.ts),
      y: Math.floor((e.clientY - r.top - this.cam.oy) / this.cam.ts),
    };
  }

  private listen(): void {
    const on = <K extends keyof HTMLElementEventMap>(target: HTMLElement | Window, type: K, fn: (e: HTMLElementEventMap[K]) => void) => {
      target.addEventListener(type, fn as EventListener);
      this.cleanup.push(() => target.removeEventListener(type, fn as EventListener));
    };
    const c = this.canvas;
    on(c, 'contextmenu', (e) => e.preventDefault());
    on(c, 'pointerdown', (e) => {
      this.press = { x: e.clientX, y: e.clientY, ox: this.cam.ox, oy: this.cam.oy, dragging: false };
      c.setPointerCapture(e.pointerId);
    });
    on(c, 'pointermove', (e) => {
      const p = this.press;
      if (p) {
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        if (!p.dragging && Math.hypot(dx, dy) > DRAG_PX) p.dragging = true;
        if (p.dragging) {
          this.auto = false;
          this.cam.ox = p.ox + dx;
          this.cam.oy = p.oy + dy;
          this.draw();
          return;
        }
      }
      this.hover(this.tileAt(e));
    });
    on(c, 'pointerup', (e) => {
      const p = this.press;
      this.press = null;
      if (!p || p.dragging) return;
      this.handler({ type: 'click', tile: this.tileAt(e), button: e.button === 2 ? 'right' : 'left', shift: e.shiftKey });
    });
    on(c, 'pointerleave', () => {
      if (!this.press) this.hover(null);
    });
    on(c, 'wheel', (e) => {
      e.preventDefault();
      const r = c.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      const ts = Math.max(10, Math.min(96, this.cam.ts * Math.exp(-e.deltaY * 0.0015)));
      const k = ts / this.cam.ts;
      this.cam.ox = mx - (mx - this.cam.ox) * k;
      this.cam.oy = my - (my - this.cam.oy) * k;
      this.cam.ts = ts;
      this.auto = false;
      this.draw();
    });
    on(window, 'keydown', (e) => {
      const pan: Record<string, [number, number]> = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
      const d = pan[e.key];
      if (!d) return;
      e.preventDefault();
      this.cam.ox += d[0] * this.cam.ts * 3;
      this.cam.oy += d[1] * this.cam.ts * 3;
      this.auto = false;
      this.draw();
    });
    on(window, 'resize', () => {
      if (this.auto) this.fit();
      this.draw();
    });
  }

  private hover(tile: Point | null): void {
    const was = this.hoverTile;
    if (was === tile || (was && tile && was.x === tile.x && was.y === tile.y)) return;
    this.hoverTile = tile;
    this.handler({ type: 'hover', tile });
  }

  // ---- drawing ----------------------------------------------------------

  private draw(): void {
    const { width, height } = this.size();
    const ratio = window.devicePixelRatio || 1;
    const w = Math.round(width * ratio);
    const h = Math.round(height * ratio);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const g = this.g;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.fillStyle = PALETTE.sheet;
    g.fillRect(0, 0, width, height);
    drawGrid(g, width, height, this.cam);
    const view = this.view;
    if (!view) return;

    const now = this.playing ? performance.now() - this.playing.t0 : 0;
    const poses = this.playing ? posesAt(this.poses, this.playing.tweens, now) : this.poses;
    g.save();
    g.translate(this.cam.ox, this.cam.oy);
    const ts = this.cam.ts;
    drawTerrain(g, view, ts);
    const occupied = new Set([...poses.values()].map((p) => `${Math.round(p.x)},${Math.round(p.y)}`));
    for (const f of view.fixtures) drawFixture(g, f, view, ts, occupied.has(`${f.pos.x},${f.pos.y}`));
    drawRoomNames(g, view, ts);
    if (!this.playing) {
      for (const p of view.watched) tint(g, p, ts, 'rgba(245,165,36,0.42)');
      for (const c of view.covered) coverMark(g, c.at, ts);
      drawOverlay(g, view, this.overlay, ts);
    }
    drawTarget(g, view, ts);
    drawMarks(g, view, ts);
    drawPieces(g, view, poses, ts, this.playing ? null : this.overlay.selected);
    if (this.playing) drawEffects(g, this.playing.tweens, now, ts);
    else drawNotes(g, view, this.overlay, ts);
    g.restore();
  }
}

// ---- animation ------------------------------------------------------------

function posesOf(view: PlayerView): Map<string, Pose> {
  const out = new Map<string, Pose>();
  // Thieves sharing a tile (the van) stand apart instead of on top of each other.
  const crowd = crowdOffsets(view.crew);
  for (const t of view.crew) {
    const o = crowd.get(t.kind)!;
    out.set(`t:${t.kind}`, { x: t.pos.x + o.dx, y: t.pos.y + o.dy, angle: 0 });
  }
  for (const g of view.guards) out.set(`g:${g.id}`, { x: g.pos.x, y: g.pos.y, angle: ANGLE[g.facing] });
  for (const n of view.npcs) out.set(`n:${n.id}`, { x: n.pos.x, y: n.pos.y, angle: ANGLE[n.facing] });
  return out;
}

/**
 * Give each event a start time. Each piece is its own lane, so guards walk at
 * the same time in the security phase (3.2) while one piece's events stay in
 * order. Events about the whole board (noise, seen, the end) wait for every
 * lane, and everything after them waits for them.
 */
function schedule(events: readonly SimEvent[], poses: Map<string, Pose>): { tweens: Tween[]; end: number } {
  const lanes = new Map<string, number>();
  let floor = 0;
  const tweens: Tween[] = [];
  const laneStart = (actor: string) => Math.max(floor, lanes.get(actor) ?? 0);
  const barrier = (): number => Math.max(floor, ...lanes.values());
  for (const e of events) {
    switch (e.type) {
      case 'moved':
      case 'guardMoved':
      case 'npcMoved': {
        const actor = e.type === 'guardMoved' ? `g:${e.guard}` : e.type === 'npcMoved' ? `n:${e.npc}` : `t:${e.thief}`;
        if (!poses.has(actor)) break;
        const start = laneStart(actor);
        tweens.push({ kind: 'walk', actor, start, path: e.path, from: e.from, facing: e.type !== 'moved' });
        lanes.set(actor, start + walkMs(e.path.length));
        break;
      }
      case 'guardTurned': {
        const actor = `g:${e.guard}`;
        if (!poses.has(actor)) break;
        const start = laneStart(actor);
        tweens.push({ kind: 'turn', actor, start, to: ANGLE[e.facing] });
        lanes.set(actor, start + TURN_MS);
        break;
      }
      case 'noise': {
        const start = barrier();
        tweens.push({ kind: 'ring', start, at: e.at, radius: e.radius, colour: PALETTE.note });
        floor = start + RING_MS * 0.6;
        break;
      }
      case 'seen': {
        const start = barrier();
        tweens.push({ kind: 'flash', start, at: e.at, colour: PALETTE.alarm });
        floor = start + FLASH_MS;
        break;
      }
      case 'knocked':
        // The noise ring shows it.
        break;
      case 'turnEnded':
        floor = barrier();
        break;
      default: {
        // Mechanics' events, read by their fields rather than their names.
        const m = e as { thief?: string; guard?: string; at?: Point; from?: Point; path?: Point[] };
        if (m.guard && m.from && m.path) {
          // A guard moved by someone else, such as a body dragged by the Muscle: no turning.
          const actor = `g:${m.guard}`;
          if (!poses.has(actor)) break;
          const start = laneStart(actor);
          tweens.push({ kind: 'walk', actor, start, path: m.path, from: m.from, facing: false });
          lanes.set(actor, start + walkMs(m.path.length));
        } else if (m.thief && m.at) {
          // A thief acted on a tile: a lock picked, a case smashed, the piece taken. Amber if it made a noise there.
          const at = m.at;
          const start = barrier();
          const loud = events.some((n) => n.type === 'noise' && n.at.x === at.x && n.at.y === at.y);
          tweens.push({ kind: 'flash', start, at, colour: loud ? PALETTE.note : `rgb(${PALETTE.ink})` });
          floor = start + FLASH_MS * 0.5;
        }
        break;
      }
    }
  }
  const ends = tweens.map((t) =>
    t.kind === 'walk' ? t.start + walkMs(t.path.length) : t.kind === 'turn' ? t.start + TURN_MS : t.start + (t.kind === 'ring' ? RING_MS : FLASH_MS),
  );
  return { tweens, end: Math.max(0, ...ends) };
}

/** Where every piece is `now` ms into the animation. */
function posesAt(base: Map<string, Pose>, tweens: Tween[], now: number): Map<string, Pose> {
  const out = new Map([...base].map(([k, p]) => [k, { ...p }]));
  for (const t of tweens) {
    if (t.kind !== 'walk' && t.kind !== 'turn') continue;
    if (t.start > now) continue;
    const pose = out.get(t.actor);
    if (!pose) continue;
    if (t.kind === 'turn') {
      const k = Math.min(1, (now - t.start) / TURN_MS);
      pose.angle = k >= 1 ? t.to : lerpAngle(pose.angle, t.to, k);
      continue;
    }
    const n = t.path.length;
    const u = walkProgress(now - t.start, n);
    const i = Math.min(Math.floor(u), n - 1);
    const a = i === 0 ? t.from : (t.path[i - 1] as Point);
    const b = t.path[i] as Point;
    const k = u - i;
    pose.x = a.x + (b.x - a.x) * k;
    pose.y = a.y + (b.y - a.y) * k;
    if (t.facing) {
      // Turn toward each tile's heading over turnMs at a corner, not in one snap.
      const before = i === 0 ? pose.angle : headingOf(i === 1 ? t.from : (t.path[i - 2] as Point), a);
      const into = Math.min(1, (k * MOTION.stepMs) / MOTION.turnMs);
      pose.angle = lerpAngle(before, headingOf(a, b), into);
    }
  }
  return out;
}

function headingOf(a: Point, b: Point): number {
  return Math.atan2(b.y - a.y, b.x - a.x);
}

function lerpAngle(a: number, b: number, k: number): number {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * k;
}

// ---- drawing helpers ------------------------------------------------------

function drawGrid(g: CanvasRenderingContext2D, width: number, height: number, cam: { ts: number; ox: number; oy: number }): void {
  g.strokeStyle = ink(0.05);
  g.lineWidth = 1;
  g.beginPath();
  const step = cam.ts;
  for (let x = ((cam.ox % step) + step) % step; x < width; x += step) {
    g.moveTo(Math.round(x) + 0.5, 0);
    g.lineTo(Math.round(x) + 0.5, height);
  }
  for (let y = ((cam.oy % step) + step) % step; y < height; y += step) {
    g.moveTo(0, Math.round(y) + 0.5);
    g.lineTo(width, Math.round(y) + 0.5);
  }
  g.stroke();
}

function tint(g: CanvasRenderingContext2D, p: Point, ts: number, colour: string): void {
  g.fillStyle = colour;
  g.fillRect(p.x * ts, p.y * ts, ts, ts);
}

function drawTerrain(g: CanvasRenderingContext2D, view: PlayerView, ts: number): void {
  const { map } = view;
  const surveyed = new Set(view.surveyed);
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const i = y * map.width + x;
      const t = map.terrain[i];
      const px = x * ts;
      const py = y * ts;
      if (t === 'floor') {
        const room = map.roomOf[i] ?? -1;
        g.fillStyle = room < 0 || surveyed.has(room) ? PALETTE.seen : PALETTE.sheet;
        g.fillRect(px, py, ts, ts);
      } else if (t === 'street') {
        g.fillStyle = '#0b1830';
        g.fillRect(px, py, ts, ts);
      } else if (t === 'ground') {
        g.fillStyle = ink(0.12);
        g.fillRect(px + ts * 0.48, py + ts * 0.48, ts * 0.06, ts * 0.06);
      } else if (t === 'van') {
        g.fillStyle = '#0b1830';
        g.fillRect(px, py, ts, ts);
      }
    }
  }
  drawHedges(g, view, ts);
  // Walls: a pale poché with off-white outlines, the strongest linework on the sheet.
  const wall = (x: number, y: number) =>
    x < 0 || y < 0 || x >= map.width || y >= map.height || map.terrain[y * map.width + x] === 'wall';
  g.fillStyle = ink(0.3);
  g.strokeStyle = ink(0.95);
  g.lineWidth = 2;
  g.beginPath();
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (map.terrain[y * map.width + x] !== 'wall') continue;
      g.fillRect(x * ts, y * ts, ts, ts);
      const px = x * ts;
      const py = y * ts;
      if (!wall(x, y - 1)) (g.moveTo(px, py), g.lineTo(px + ts, py));
      if (!wall(x, y + 1)) (g.moveTo(px, py + ts), g.lineTo(px + ts, py + ts));
      if (!wall(x - 1, y)) (g.moveTo(px, py), g.lineTo(px, py + ts));
      if (!wall(x + 1, y)) (g.moveTo(px + ts, py), g.lineTo(px + ts, py + ts));
    }
  }
  g.stroke();
  // The van: one outline around all its tiles.
  const van = map.terrain.flatMap((t, i) => (t === 'van' ? [{ x: i % map.width, y: Math.floor(i / map.width) }] : []));
  if (van.length > 0) {
    const x0 = Math.min(...van.map((p) => p.x));
    const x1 = Math.max(...van.map((p) => p.x)) + 1;
    const y0 = Math.min(...van.map((p) => p.y));
    const y1 = Math.max(...van.map((p) => p.y)) + 1;
    g.strokeStyle = ink(0.8);
    g.lineWidth = 2;
    g.strokeRect(x0 * ts + 2, y0 * ts + 2, (x1 - x0) * ts - 4, (y1 - y0) * ts - 4);
    label(g, 'VAN · EXIT', ((x0 + x1) / 2) * ts, y0 * ts - 4, ts, ink(0.8), 'center', 'bottom');
  }
}

/** Lobes of foliage in each hedge tile, as fractions of a tile: x, y, radius. */
const LEAVES = [
  [0.28, 0.42, 0.3],
  [0.72, 0.4, 0.3],
  [0.5, 0.66, 0.32],
  [0.5, 0.3, 0.24],
] as const;

/**
 * Hedges are cover (sight stops at them), so they are drawn solid: one
 * clump of foliage per run of hedge tiles, with an ink outline round the
 * whole clump, and a margin note under it.
 */
function drawHedges(g: CanvasRenderingContext2D, view: PlayerView, ts: number): void {
  const { map } = view;
  const tiles = map.terrain.flatMap((t, i) => (t === 'hedge' ? [{ x: i % map.width, y: Math.floor(i / map.width) }] : []));
  if (tiles.length === 0) return;
  const lobes = (grow: number) => {
    g.beginPath();
    for (const p of tiles) {
      for (const [lx, ly, r] of LEAVES) {
        const cx = (p.x + lx) * ts;
        const cy = (p.y + ly) * ts;
        g.moveTo(cx + r * ts + grow, cy);
        g.arc(cx, cy, r * ts + grow, 0, Math.PI * 2);
      }
    }
  };
  // The outline is the clump grown by a line's width, then the clump on top.
  g.fillStyle = ink(0.75);
  lobes(1.5);
  g.fill();
  g.fillStyle = PALETTE.hedge;
  lobes(0);
  g.fill();
  // Leaf ticks so it reads as planting, not a blob.
  g.strokeStyle = ink(0.35);
  g.lineWidth = 1;
  g.beginPath();
  for (const p of tiles) {
    for (const [lx, ly] of [[0.3, 0.38], [0.66, 0.5], [0.46, 0.68]] as const) {
      const cx = (p.x + lx) * ts;
      const cy = (p.y + ly) * ts;
      g.moveTo(cx - ts * 0.08, cy + ts * 0.04);
      g.quadraticCurveTo(cx, cy - ts * 0.06, cx + ts * 0.08, cy + ts * 0.04);
    }
  }
  g.stroke();
  // One note under each run of hedge in a row.
  const at = new Set(tiles.map((p) => `${p.x},${p.y}`));
  for (const p of tiles) {
    if (at.has(`${p.x - 1},${p.y}`)) continue;
    let end = p.x;
    while (at.has(`${end + 1},${p.y}`)) end++;
    label(g, 'HEDGE · COVER', ((p.x + end + 1) / 2) * ts, (p.y + 1) * ts + 2, ts, ink(0.6), 'center', 'top');
  }
}

function drawFixture(g: CanvasRenderingContext2D, f: Fixture, view: PlayerView, ts: number, occupied: boolean): void {
  const px = f.pos.x * ts;
  const py = f.pos.y * ts;
  const look = lookOf(f.kind);
  if (look) {
    look.draw(g, f, { px, py, ts, view, occupied });
    return;
  }
  // A fixture with no look in fixtures/ yet: a plain marked tile.
  g.strokeStyle = ink(0.5);
  g.lineWidth = 1;
  g.strokeRect(px + 4, py + 4, ts - 8, ts - 8);
}

function drawRoomNames(g: CanvasRenderingContext2D, view: PlayerView, ts: number): void {
  const { map } = view;
  const surveyed = new Set(view.surveyed);
  for (const room of map.rooms) {
    let sx = 0;
    let n = 0;
    const rows = new Map<number, number>();
    map.roomOf.forEach((r, i) => {
      if (r !== room.id) return;
      const y = Math.floor(i / map.width);
      sx += i % map.width;
      n += 1;
      rows.set(y, (rows.get(y) ?? 0) + 1);
    });
    if (n === 0) continue;
    const text = surveyed.has(room.id) ? room.name.toUpperCase() : `${room.name.toUpperCase()} · NOT SURVEYED`;
    const at = namePlace(view, room.id, [...rows].filter(([, count]) => count > 1).map(([y]) => y).sort((a, b) => a - b), text, ts, g);
    label(g, text, at?.x ?? (sx / n + 0.5) * ts, (at?.y ?? Math.min(...rows.keys())) * ts + 3, ts, ink(0.55), 'center', 'top');
  }
}

/**
 * Where a room's name fits: the first full row from the top with a run of
 * clear tiles as wide as the name, centred on that run. Clear means no
 * fixture, no target and not the target's label below it, so the name never
 * covers what the player has to find. Null when no row has room; the caller
 * then centres it on the top row as before.
 */
function namePlace(view: PlayerView, room: number, rows: number[], text: string, ts: number, g: CanvasRenderingContext2D): { x: number; y: number } | null {
  const { map } = view;
  const busy = new Set(view.fixtures.map((f) => `${f.pos.x},${f.pos.y}`));
  const t = view.target.at;
  if (t) busy.add(`${t.x},${t.y}`).add(`${t.x},${t.y + 1}`);
  g.font = labelFont(ts);
  const need = g.measureText(text).width + 6;
  for (const y of rows) {
    let start = -1;
    let best: { x: number; w: number } | null = null;
    for (let x = 0; x <= map.width; x++) {
      const free = x < map.width && map.roomOf[y * map.width + x] === room && !busy.has(`${x},${y}`);
      if (free && start < 0) start = x;
      if (!free && start >= 0) {
        if (!best || x - start > best.w) best = { x: start, w: x - start };
        start = -1;
      }
    }
    if (best && best.w * ts >= need) return { x: (best.x + best.w / 2) * ts, y };
  }
  return null;
}

function drawTarget(g: CanvasRenderingContext2D, view: PlayerView, ts: number): void {
  const at = view.target.at;
  if (!at) return;
  const px = at.x * ts;
  const py = at.y * ts;
  // The piece: a small framed panel, the one saturated thing in the room.
  g.fillStyle = '#c8553d';
  g.fillRect(px + ts * 0.3, py + ts * 0.28, ts * 0.4, ts * 0.44);
  g.fillStyle = '#e9b44c';
  g.fillRect(px + ts * 0.36, py + ts * 0.34, ts * 0.12, ts * 0.32);
  g.strokeStyle = ink(0.95);
  g.lineWidth = 1.5;
  g.strokeRect(px + ts * 0.3, py + ts * 0.28, ts * 0.4, ts * 0.44);
  label(g, 'TARGET', px + ts / 2, py + ts + 2, ts, PALETTE.note, 'center', 'top');
}

function drawMarks(g: CanvasRenderingContext2D, view: PlayerView, ts: number): void {
  for (const s of view.lastSeen) {
    g.strokeStyle = 'rgba(90,108,152,0.9)';
    g.setLineDash([3, 3]);
    g.beginPath();
    g.arc((s.pos.x + 0.5) * ts, (s.pos.y + 0.5) * ts, ts * 0.32, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    label(g, 'LAST SEEN', (s.pos.x + 0.5) * ts, (s.pos.y + 1) * ts, ts, ink(0.7), 'center', 'top');
  }
  for (const p of view.footsteps) {
    g.strokeStyle = ink(0.6);
    for (const r of [0.18, 0.32, 0.46]) {
      g.beginPath();
      g.arc((p.x + 0.5) * ts, (p.y + 0.5) * ts, ts * r, 0, Math.PI * 2);
      g.stroke();
    }
  }
  // A suspicious guard is marked with the tile it is heading for (3.3).
  for (const gd of view.guards) {
    if (!gd.investigate || gd.subdued) continue;
    const to = gd.investigate;
    g.strokeStyle = PALETTE.note;
    g.setLineDash([4, 4]);
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo((gd.pos.x + 0.5) * ts, (gd.pos.y + 0.5) * ts);
    g.lineTo((to.x + 0.5) * ts, (to.y + 0.5) * ts);
    g.stroke();
    g.setLineDash([]);
    g.strokeRect(to.x * ts + 3, to.y * ts + 3, ts - 6, ts - 6);
    label(g, 'GOING TO LOOK', (to.x + 0.5) * ts, to.y * ts - 2, ts, PALETTE.note, 'center', 'bottom');
  }
}

function drawPieces(g: CanvasRenderingContext2D, view: PlayerView, poses: Map<string, Pose>, ts: number, selected: string | null): void {
  // Night staff: a plain grey disc, neither slate like a guard nor coloured like the crew. They watch nothing, so no wedge.
  for (const n of view.npcs) {
    const pose = poses.get(`n:${n.id}`);
    if (!pose) continue;
    g.fillStyle = ink(0.45);
    g.strokeStyle = PALETTE.outline;
    g.lineWidth = 2;
    g.beginPath();
    g.arc((pose.x + 0.5) * ts, (pose.y + 0.5) * ts, ts * 0.3, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  for (const gd of view.guards) {
    const pose = poses.get(`g:${gd.id}`);
    if (!pose) continue;
    const cx = (pose.x + 0.5) * ts;
    const cy = (pose.y + 0.5) * ts;
    if (gd.subdued) {
      g.strokeStyle = PALETTE.guard;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(cx - ts * 0.3, cy);
      g.lineTo(cx + ts * 0.3, cy);
      g.stroke();
      label(g, 'SUBDUED', cx, cy + ts * 0.2, ts, ink(0.7), 'center', 'top');
      continue;
    }
    // Facing wedge: which way the cone points.
    g.fillStyle = 'rgba(245,165,36,0.85)';
    g.beginPath();
    g.moveTo(cx + Math.cos(pose.angle) * ts * 0.62, cy + Math.sin(pose.angle) * ts * 0.62);
    g.lineTo(cx + Math.cos(pose.angle + 0.6) * ts * 0.34, cy + Math.sin(pose.angle + 0.6) * ts * 0.34);
    g.lineTo(cx + Math.cos(pose.angle - 0.6) * ts * 0.34, cy + Math.sin(pose.angle - 0.6) * ts * 0.34);
    g.closePath();
    g.fill();
    g.fillStyle = PALETTE.guard;
    g.strokeStyle = PALETTE.outline;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(cx, cy, ts * 0.33, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    // Cap brim toward the facing.
    g.fillStyle = PALETTE.outline;
    g.beginPath();
    g.arc(cx, cy, ts * 0.17, pose.angle - 1.2, pose.angle + 1.2);
    g.lineTo(cx, cy);
    g.fill();
    if (gd.mode !== 'patrol') label(g, '?', cx + ts * 0.3, cy - ts * 0.3, ts * 1.4, PALETTE.note, 'center', 'bottom');
  }
  for (const t of view.crew) {
    const pose = poses.get(`t:${t.kind}`);
    if (!pose) continue;
    const cx = (pose.x + 0.5) * ts;
    const cy = (pose.y + 0.5) * ts;
    const shared = view.crew.some((o) => o !== t && o.pos.x === t.pos.x && o.pos.y === t.pos.y);
    const r = shared ? 0.22 : 0.33;
    if (t.kind === selected) {
      g.strokeStyle = ink(0.95);
      g.lineWidth = 2;
      g.beginPath();
      g.arc(cx, cy, ts * (r + 0.1), 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = thiefColour(t.kind);
    g.strokeStyle = PALETTE.outline;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(cx, cy, ts * r, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.outline;
    g.font = `700 ${Math.round(ts * r * 1.1)}px ${MONO}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(letterOf(t.kind), cx, cy + 1);
    if (view.target.holder === t.kind) {
      g.fillStyle = '#c8553d';
      g.fillRect(cx + ts * 0.14, cy - ts * 0.44, ts * 0.22, ts * 0.26);
      g.strokeStyle = ink(0.95);
      g.lineWidth = 1;
      g.strokeRect(cx + ts * 0.14, cy - ts * 0.44, ts * 0.22, ts * 0.26);
    }
  }
}

function letterOf(kind: string): string {
  return thiefDef(kind).letter;
}

function drawOverlay(g: CanvasRenderingContext2D, view: PlayerView, o: BoardOverlay, ts: number): void {
  if (o.nextTurn) {
    // Next-turn toggle: hatching on every tile watched during the next security phase.
    g.save();
    g.strokeStyle = 'rgba(245,165,36,0.7)';
    g.lineWidth = 1.2;
    for (const p of o.nextTurn.watched) {
      g.save();
      g.beginPath();
      g.rect(p.x * ts, p.y * ts, ts, ts);
      g.clip();
      g.beginPath();
      for (let k = -ts; k < ts; k += ts / 4) {
        g.moveTo(p.x * ts + k, p.y * ts + ts);
        g.lineTo(p.x * ts + k + ts, p.y * ts);
      }
      g.stroke();
      g.restore();
    }
    for (const gp of o.nextTurn.guardPaths) {
      const gd = view.guards.find((x) => x.id === gp.guard);
      if (!gd || gp.path.length === 0) continue;
      const pts = [gd.pos, ...gp.path];
      polyline(g, pts, ts, 'rgba(160,178,222,0.95)', [5, 4], 2);
      const end = gp.path[gp.path.length - 1] as Point;
      g.strokeStyle = 'rgba(160,178,222,0.95)';
      g.setLineDash([3, 3]);
      g.beginPath();
      g.arc((end.x + 0.5) * ts, (end.y + 0.5) * ts, ts * 0.33, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      label(g, 'NEXT', (end.x + 0.5) * ts, (end.y + 1) * ts, ts, 'rgba(160,178,222,0.95)', 'center', 'top');
    }
    g.restore();
  }
  for (const r of o.reachable) {
    const px = r.tile.x * ts;
    const py = r.tile.y * ts;
    // Tiles two moves away are fainter; the hovered one shows its number of moves.
    const far = r.moves > 1 ? 0.5 : 1;
    g.fillStyle = r.exposed ? `rgba(245,165,36,${0.18 * far})` : ink(0.1 * far);
    g.fillRect(px + 2, py + 2, ts - 4, ts - 4);
    g.strokeStyle = r.exposed ? PALETTE.note : ink(0.45 * far);
    g.lineWidth = 1;
    g.strokeRect(px + 2.5, py + 2.5, ts - 5, ts - 5);
    const hovered = o.hover && same(o.hover, r.tile);
    const mark = hovered ? String(r.moves) : r.exposed ? '!' : '';
    if (mark) label(g, mark, px + ts / 2, py + ts / 2, ts * 1.2, r.exposed ? PALETTE.note : ink(0.95), 'center', 'middle');
  }
  for (const a of o.actions) {
    const px = a.tile.x * ts;
    const py = a.tile.y * ts;
    g.strokeStyle = ink(0.95);
    g.lineWidth = 2;
    g.setLineDash([4, 3]);
    g.strokeRect(px + 1, py + 1, ts - 2, ts - 2);
    g.setLineDash([]);
  }
  if (o.path && o.selected) {
    const thief = view.crew.find((t) => t.kind === o.selected);
    if (thief) {
      const colour = o.path.exposed ? PALETTE.note : ink(0.95);
      const pts = [thief.pos, ...o.path.tiles];
      polyline(g, pts, ts, colour, [], 3);
      const end = o.path.tiles[o.path.tiles.length - 1];
      const dir = o.path.dirs[o.path.dirs.length - 1];
      if (end && dir) arrowHead(g, end, ANGLE[dir], ts, colour);
    }
  }
  if (o.hover) {
    g.strokeStyle = ink(0.9);
    g.lineWidth = 1.5;
    g.strokeRect(o.hover.x * ts + 0.5, o.hover.y * ts + 0.5, ts - 1, ts - 1);
  }
}

/** Margin notes: what a click on the hovered tile does, and caveats on the forecast. */
function drawNotes(g: CanvasRenderingContext2D, view: PlayerView, o: BoardOverlay, ts: number): void {
  if (o.nextTurn) {
    for (const f of view.fixtures) {
      const lines = lookOf(f.kind)?.forecastNote?.(f, view);
      if (lines) note(g, lines, f.pos, ts);
    }
  }
  const h = o.hover;
  if (!h) return;
  const action = o.actions.find((a) => a.tile.x === h.x && a.tile.y === h.y);
  if (action) {
    note(g, action.label.toUpperCase().split('\n'), h, ts);
    return;
  }
  const lines: string[] = [];
  if (o.path) {
    lines.push(`MOVE ${o.path.tiles.length} · ${o.path.cost} AP`);
    if (o.path.exposed) lines.push(`SEEN ON ${o.path.exposed} TILE${o.path.exposed > 1 ? 'S' : ''}`);
  }
  const cover = view.covered.find((c) => c.at.x === h.x && c.at.y === h.y);
  if (cover) lines.push(cover.note.toUpperCase());
  if (lines.length > 0) note(g, lines, h, ts);
}

/** A closed eye on a tile only cover hides from the guards and cameras in view (3.3). */
function coverMark(g: CanvasRenderingContext2D, at: Point, ts: number): void {
  const cx = (at.x + 0.5) * ts, cy = (at.y + 0.38) * ts, r = ts * 0.22;
  g.strokeStyle = ink(0.85);
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(cx, cy, r, Math.PI * 0.2, Math.PI * 0.8);
  for (const k of [-1, 0, 1]) {
    const a = Math.PI / 2 + k * 0.42;
    g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    g.lineTo(cx + Math.cos(a) * r * 1.4, cy + Math.sin(a) * r * 1.4);
  }
  g.stroke();
}

function note(g: CanvasRenderingContext2D, lines: string[], at: Point, ts: number): void {
  const size = Math.max(10, Math.round(ts * 0.34));
  g.font = `600 ${size}px ${MONO}`;
  const w = Math.max(...lines.map((l) => g.measureText(l).width)) + 12;
  const h = lines.length * (size + 4) + 8;
  const x = (at.x + 1) * ts + 6;
  const y = at.y * ts - h / 2 + ts / 2;
  g.fillStyle = 'rgba(7,13,28,0.88)';
  g.fillRect(x, y, w, h);
  g.strokeStyle = PALETTE.note;
  g.lineWidth = 1;
  g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  g.fillStyle = PALETTE.note;
  g.textAlign = 'left';
  g.textBaseline = 'top';
  lines.forEach((l, i) => g.fillText(l, x + 6, y + 5 + i * (size + 4)));
}

function drawEffects(g: CanvasRenderingContext2D, tweens: Tween[], now: number, ts: number): void {
  for (const t of tweens) {
    if (t.kind !== 'ring' && t.kind !== 'flash') continue;
    const dur = t.kind === 'ring' ? RING_MS : FLASH_MS;
    const k = (now - t.start) / dur;
    if (k < 0 || k > 1) continue;
    const cx = (t.at.x + 0.5) * ts;
    const cy = (t.at.y + 0.5) * ts;
    g.globalAlpha = 1 - k;
    g.strokeStyle = t.colour;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(cx, cy, t.kind === 'ring' ? Math.max(1, k * t.radius * ts) : ts * (0.4 + k * 0.6), 0, Math.PI * 2);
    g.stroke();
    g.globalAlpha = 1;
  }
}

function polyline(g: CanvasRenderingContext2D, pts: Point[], ts: number, colour: string, dash: number[], width: number): void {
  g.strokeStyle = colour;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.setLineDash(dash);
  g.beginPath();
  pts.forEach((p, i) => (i === 0 ? g.moveTo : g.lineTo).call(g, (p.x + 0.5) * ts, (p.y + 0.5) * ts));
  g.stroke();
  g.setLineDash([]);
}

function arrowHead(g: CanvasRenderingContext2D, at: Point, angle: number, ts: number, colour: string): void {
  const cx = (at.x + 0.5) * ts;
  const cy = (at.y + 0.5) * ts;
  g.fillStyle = colour;
  g.beginPath();
  g.moveTo(cx + Math.cos(angle) * ts * 0.3, cy + Math.sin(angle) * ts * 0.3);
  g.lineTo(cx + Math.cos(angle + 2.4) * ts * 0.3, cy + Math.sin(angle + 2.4) * ts * 0.3);
  g.lineTo(cx + Math.cos(angle - 2.4) * ts * 0.3, cy + Math.sin(angle - 2.4) * ts * 0.3);
  g.closePath();
  g.fill();
}

function label(
  g: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  ts: number,
  colour: string,
  align: CanvasTextAlign,
  baseline: CanvasTextBaseline,
): void {
  g.font = labelFont(ts);
  g.fillStyle = colour;
  g.textAlign = align;
  g.textBaseline = baseline;
  g.fillText(text, x, y);
}

function labelFont(ts: number): string {
  return `600 ${Math.max(9, Math.round(ts * 0.3))}px ${MONO}`;
}

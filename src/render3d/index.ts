// The three.js heist view (SPEC.md 8 and 9): the museum as a paper model on a
// blueprint sheet, seen from a fixed three-quarter angle with no perspective.
// It implements the board-view interface in src/board-view.ts, so the rest of
// the app cannot tell it from the flat view. It draws only the PlayerView it
// is given and reports pointer input as tiles.

import './board3d.css';
import gsap from 'gsap';
import {
  CanvasTexture, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, Object3D, OrthographicCamera, PCFShadowMap,
  Plane, PlaneGeometry, Raycaster, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderer, type Sprite,
} from 'three';
import type { BoardInput, BoardOverlay, BoardView, CreateBoardView } from '../board-view.ts';
import { thiefDef, type Dir, type PlayerView, type Point, type SimEvent } from '../sim/index.ts';
import { FACING, guardFigure, staffFigure, thiefFigure, type Figure } from './figures.ts';
import { buildLayout, type Layout } from './layout.ts';
import { Overlay } from './overlay.ts';
import { Scenery } from './scenery.ts';
import { drawSheet, sheetBounds } from './sheet.ts';
import { crowdOffsets, MOTION, walkMs, walkProgress } from '../look/index.ts';
import { CAMERA, COLOURS, FONT, LIGHT, SIZE, TIMING } from './theme.ts';

/** No offset: a piece alone on its tile stands at its centre. */
const NO_OFFSET: { dx: number; dy: number } = { dx: 0, dy: 0 };

/** The 3D view, plus what the screenshot scripts need to aim the pointer. */

export interface BoardView3D extends BoardView {
  /** Where a tile's centre is on screen, in pixels from the container's top left. */
  tileToScreen(tile: Point): { x: number; y: number };
}

/** The camera sits this far up the (1, 1, 1) diagonal from what it looks at. */
const CAMERA_DISTANCE = 60;
const DIAGONAL = new Vector3(1, 1, 1).normalize().multiplyScalar(CAMERA_DISTANCE);

interface Piece {
  figure: Figure;
  facing: Dir;
  /** A floating mark, such as "?" over a suspicious guard. */
  mark: Sprite | null;
}

const key = (p: Point) => `${p.x},${p.y}`;
const dirBetween = (a: Point, b: Point): Dir => (b.x > a.x ? 'E' : b.x < a.x ? 'W' : b.y < a.y ? 'N' : 'S');
const nextTo = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;

type Arrest = Extract<SimEvent, { type: 'arrested' }>;

/**
 * Arrests a guard made on the walk in events[i]. The sim lists them after
 * that walk's guardMoved event and before the next walker's.
 */
function arrestsOnWalk(events: readonly SimEvent[], i: number, guard: string): Arrest[] {
  const out: Arrest[] = [];
  for (const e of events.slice(i + 1)) {
    if (e.type === 'guardMoved' || e.type === 'npcMoved' || e.type === 'moved' || e.type === 'turnStarted') break;
    if (e.type === 'arrested' && e.by === guard) out.push(e);
  }
  return out;
}

/** A pop-up naming an arrested thief, pinned above the tile they were caught on. */
interface ArrestCard {
  el: HTMLElement;
  at: Point;
}

declare global {
  interface Window {
    /** Test hook: the client pixel at the centre of a tile in the 3D view. */
    board3d?: {
      tileCenter(tile: Point): { x: number; y: number };
      /** Draw calls and triangles in the last frame, and the time to render one frame now, in ms. */
      stats(): { calls: number; triangles: number; renderMs: number; gpu: string };
    };
  }
}

export const createBoardView: CreateBoardView = (container) => createBoardView3d(container);

export function createBoardView3d(container: HTMLElement): BoardView3D {
  return new Board3D(container);
}

class Board3D implements BoardView3D {
  private readonly element = document.createElement('div');
  private readonly note = document.createElement('div');
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  private readonly target = new Vector3();
  private viewHeight: number = CAMERA.maxHeight;
  private readonly key: DirectionalLight;
  private readonly hemi: HemisphereLight;
  private readonly raycaster = new Raycaster();
  private readonly ground = new Plane(new Vector3(0, 1, 0), 0);

  private layout: Layout | null = null;
  private scenery: Scenery | null = null;
  private overlay: Overlay | null = null;
  private sheet: { mesh: Mesh; canvas: HTMLCanvasElement; texture: CanvasTexture; drawn: string } | null = null;
  private readonly pieces = new Map<string, Piece>();
  private view: PlayerView | null = null;
  private overlayState: BoardOverlay | null = null;

  private handler: ((input: BoardInput) => void) | null = null;
  private hoverTile: string | null = null;
  private press: { x: number; y: number; ground: Vector3 | null; dragging: boolean } | null = null;
  private readonly keys = new Set<string>();

  private timeline: gsap.core.Timeline | null = null;
  private finishPlay: (() => void) | null = null;
  private readonly ripples = new Set<gsap.core.Tween>();
  private readonly cards = new Set<ArrestCard>();
  private dirty = true;
  private frame = 0;
  private last = performance.now();
  private readonly resize: ResizeObserver;
  private readonly listeners: [EventTarget, string, EventListener, AddEventListenerOptions | undefined][] = [];

  constructor(private readonly container: HTMLElement) {
    this.element.className = 'board3d';
    this.element.style.setProperty('--board-note', COLOURS.note);
    this.element.style.setProperty('--board-hand', FONT.hand);
    this.element.style.setProperty('--board-page', COLOURS.page);
    this.element.style.setProperty('--board-alarm', COLOURS.alarm);
    this.element.style.setProperty('--board-card', COLOURS.card);
    this.element.style.setProperty('--board-card-ink', COLOURS.cardInk);
    this.element.style.setProperty('--board-mono', FONT.mono);
    this.note.className = 'board3d-note';
    this.note.hidden = true;
    this.renderer = new WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.element.append(this.renderer.domElement, this.note);
    container.append(this.element);

    this.renderer.setClearColor(COLOURS.page);
    this.hemi = new HemisphereLight(LIGHT.hemi.sky, LIGHT.hemi.ground, LIGHT.hemi.intensity);
    this.scene.add(this.hemi);
    this.key = new DirectionalLight(LIGHT.key.colour, LIGHT.key.intensity);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(LIGHT.key.shadowMap, LIGHT.key.shadowMap);
    this.key.shadow.bias = -0.0006;
    this.key.shadow.radius = 3;
    this.scene.add(this.key, this.key.target);

    this.listen(this.element, 'pointerdown', (e) => this.onPointerDown(e as PointerEvent));
    this.listen(this.element, 'pointermove', (e) => this.onPointerMove(e as PointerEvent));
    this.listen(this.element, 'pointerup', (e) => this.onPointerUp(e as PointerEvent));
    this.listen(this.element, 'pointerleave', () => this.sendHover(null));
    this.listen(this.element, 'contextmenu', (e) => e.preventDefault());
    this.listen(this.element, 'wheel', (e) => this.onWheel(e as WheelEvent), { passive: false });
    this.listen(window, 'keydown', (e) => this.onKey(e as KeyboardEvent, true));
    this.listen(window, 'keyup', (e) => this.onKey(e as KeyboardEvent, false));
    this.listen(window, 'blur', () => this.keys.clear());

    window.board3d = {
      tileCenter: (p) => {
        const s = this.tileToScreen(p);
        const r = this.element.getBoundingClientRect();
        return { x: r.left + s.x, y: r.top + s.y };
      },
      stats: () => {
        const gl = this.renderer.getContext();
        const t0 = performance.now();
        this.renderer.render(this.scene, this.camera);
        gl.finish();
        const renderMs = performance.now() - t0;
        const debug = gl.getExtension('WEBGL_debug_renderer_info');
        const { calls, triangles } = this.renderer.info.render;
        return { calls, triangles, renderMs, gpu: debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : 'unknown' };
      },
    };
    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(this.element);
    this.fit();
    this.frame = requestAnimationFrame(this.tick);
  }

  // ---- BoardView ----

  show(view: PlayerView): void {
    this.skip();
    this.draw(view, false);
  }

  play(events: readonly SimEvent[], view: PlayerView): Promise<void> {
    this.skip();
    const before = this.view;
    if (!before || before.map.id !== view.map.id) {
      this.draw(view, false);
      return Promise.resolve();
    }
    // Rooms seen during this step rise while the pieces move.
    const rise = this.updateSheet(view);
    const rising = this.scenery?.setSurveyed(new Set(view.surveyed), true) ?? Promise.resolve();

    const tl = gsap.timeline({ paused: true });
    let t = 0;
    // Where thieves stand on a shared tile before and after this step.
    const crowdBefore = crowdOffsets(before.crew);
    const crowdAfter = crowdOffsets(view.crew);
    let security: number | null = null;
    const guardCursor = new Map<string, number>();
    const moveStart = new Map<string, number>();
    const ripple = (at: Point, radius: number, when: number) =>
      tl.call(() => {
        const r = this.overlay?.ripple(at, radius, () => this.markDirty());
        if (r) {
          this.ripples.add(r);
          r.eventCallback('onComplete', () => this.ripples.delete(r));
        }
      }, [], when);
    const refreshFixtures = (when: number) => tl.call(() => this.syncFixtures(view), [], when);

    // Arrests already played as part of a guard's walk.
    const played = new Set<SimEvent>();

    for (const [i, e] of events.entries()) {
      switch (e.type) {
        case 'moved': {
          const piece = this.pieces.get(`t:${e.thief}`);
          if (!piece) break;
          moveStart.set(e.thief, t);
          t = this.walk(tl, piece, e.from, e.path, t, true, crowdBefore.get(e.thief), crowdAfter.get(e.thief)) + TIMING.gap;
          break;
        }
        case 'guardMoved':
        case 'npcMoved': {
          // Guards and night staff walk at once in the security phase, each in its own lane.
          const who = e.type === 'guardMoved' ? e.guard : e.npc;
          const piece = this.pieces.get(e.type === 'guardMoved' ? `g:${who}` : `n:${who}`);
          const caught = e.type === 'guardMoved' ? arrestsOnWalk(events, i, who) : [];
          if (!piece && caught.length === 0) break;
          let at = guardCursor.get(who) ?? security ?? t;
          // A guard stops on the first tile next to a thief it arrests, the
          // arrest plays, then it walks on (into the tile the thief left).
          let from = e.from;
          let walked = 0;
          for (const a of caught) {
            played.add(a);
            const k = e.path.findIndex((p) => nextTo(p, a.at));
            const stop = k < 0 ? e.path.length : k + 1;
            if (stop > walked) {
              if (piece) at = this.walk(tl, piece, from, e.path.slice(walked, stop), at);
              from = e.path[stop - 1]!;
              walked = stop;
            }
            at = this.arrest(tl, [a], piece, from, at);
          }
          const end = piece ? this.walk(tl, piece, from, e.path.slice(walked), at) : at;
          guardCursor.set(who, end);
          if (security === null) t = end + TIMING.gap;
          break;
        }
        case 'arrested': {
          if (played.has(e)) break;
          // The police take everyone outside the van at once.
          if (e.by === 'police') {
            const all = events.filter((p): p is Arrest => p.type === 'arrested' && p.by === 'police' && !played.has(p));
            for (const p of all) played.add(p);
            t = this.arrest(tl, all, undefined, null, Math.max(t, ...guardCursor.values())) + TIMING.gap;
            break;
          }
          // A hunting guard that arrests without walking, where it stands.
          const guard = this.pieces.get(`g:${e.by}`);
          const at = guardCursor.get(e.by) ?? security ?? t;
          const end = this.arrest(tl, [e], guard, guard ? this.tileOf(guard) : null, at);
          guardCursor.set(e.by, end);
          if (security === null) t = end + TIMING.gap;
          break;
        }
        case 'guardTurned': {
          const piece = this.pieces.get(`g:${e.guard}`);
          if (!piece) break;
          const at = guardCursor.get(e.guard) ?? security ?? t;
          this.turn(tl, piece, e.facing, at);
          guardCursor.set(e.guard, at + TIMING.step);
          break;
        }
        case 'noise':
          ripple(e.at, e.radius, t);
          break;
        case 'knocked':
          t += TIMING.step;
          break;
        case 'turnEnded':
          security = t;
          guardCursor.clear();
          break;
        case 'turnStarted':
          t = Math.max(t, ...guardCursor.values()) + TIMING.gap;
          security = null;
          break;
        case 'seen': {
          const piece = this.pieces.get(`t:${e.thief}`);
          if (piece && this.overlay) {
            const overlay = this.overlay;
            tl.call(() => this.setMark(piece, overlay.alert), [], t);
          }
          break;
        }
        default: {
          // Mechanics' events, read by their fields rather than their names.
          const m = e as { type: string; thief?: string; guard?: string; at?: Point; from?: Point; path?: Point[] };
          if (m.guard && m.from && m.path) {
            // A guard moved by a thief, such as a body dragged by the Muscle,
            // alongside that thief's walk and without turning.
            const piece = this.pieces.get(`g:${m.guard}`);
            const start = (m.thief ? moveStart.get(m.thief) : undefined) ?? t;
            if (piece) t = Math.max(t, this.walk(tl, piece, m.from, m.path, start, false) + TIMING.gap);
            break;
          }
          // Fixture changes (a door picked or forced, a case opened, the
          // target taken) show when they happen; a thief acting at a tile
          // takes a beat.
          refreshFixtures(t);
          if (m.thief && m.at) t += TIMING.step;
          break;
        }
      }
    }
    if (security !== null) t = Math.max(t, ...guardCursor.values());
    tl.to({}, { duration: Math.max(t - tl.duration(), 0) });

    return new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        this.timeline = null;
        this.finishPlay = null;
        tl.kill();
        for (const c of this.cards) c.el.remove();
        this.cards.clear();
        // A skip jumps the arrest zoom to its end without its onUpdate, so frame the camera here.
        this.place();
        this.draw(view, false);
        resolve();
      };
      this.timeline = tl;
      this.finishPlay = () => {
        tl.progress(1, true);
        for (const r of this.ripples) r.progress(1);
        this.ripples.clear();
        this.scenery?.finishRise();
        finish();
      };
      tl.eventCallback('onUpdate', () => this.markDirty());
      tl.eventCallback('onComplete', () => void Promise.all([rising, rise]).then(finish));
      tl.play();
    });
  }

  skip(): void {
    this.finishPlay?.();
  }

  setOverlay(overlay: BoardOverlay): void {
    this.overlayState = overlay;
    this.overlay?.setOverlay(overlay, this.selectedTile(overlay));
    this.showNote();
    this.markDirty();
  }

  /** The margin note on the hovered tile: what a click there does, else why the tile is hidden (3.3). */
  private showNote(): void {
    const label = this.overlayState?.hover && this.overlayState.note;
    this.note.hidden = !label;
    if (label) this.note.textContent = label;
  }

  /** Where the selected thief stands in the view drawn now, or null. */
  private selectedTile(overlay: BoardOverlay): Point | null {
    return this.view?.crew.find((t) => t.kind === overlay.selected)?.pos ?? null;
  }

  focus(tile: Point): void {
    gsap.to(this.target, { x: tile.x + 0.5, z: tile.y + 0.5, duration: TIMING.focus, ease: 'power2.out', onUpdate: () => this.place() });
  }

  onInput(handler: (input: BoardInput) => void): void {
    this.handler = handler;
  }

  destroy(): void {
    this.skip();
    cancelAnimationFrame(this.frame);
    gsap.killTweensOf(this.target);
    this.resize.disconnect();
    for (const [target, type, fn, opts] of this.listeners) target.removeEventListener(type, fn, opts);
    this.clearMuseum();
    this.renderer.dispose();
    this.element.remove();
    delete window.board3d;
  }

  tileToScreen(tile: Point): { x: number; y: number } {
    return this.worldToScreen(tile.x + 0.5, 0, tile.y + 0.5);
  }

  private worldToScreen(x: number, y: number, z: number): { x: number; y: number } {
    const v = new Vector3(x, y, z).project(this.camera);
    const r = this.element.getBoundingClientRect();
    return { x: ((v.x + 1) / 2) * r.width, y: ((1 - v.y) / 2) * r.height };
  }

  // ---- Drawing ----

  /** Draw a view at once. */
  private draw(view: PlayerView, animate: boolean): void {
    if (!this.layout || this.layout.map.id !== view.map.id) this.buildMuseum(view);
    this.view = view;
    this.updateSheet(view);
    void this.scenery?.setSurveyed(new Set(view.surveyed), animate);

    const live = new Set<string>();
    // Thieves sharing a tile (the van) stand side by side, not inside each other.
    const crowd = crowdOffsets(view.crew);
    for (const t of view.crew) {
      const id = `t:${t.kind}`;
      live.add(id);
      const piece = this.pieces.get(id) ?? this.addPiece(id, thiefFigure(t.kind), 'S');
      this.place3(piece, t.pos, crowd.get(t.kind));
      this.setMark(piece, null);
    }
    for (const g of view.guards) {
      const id = `g:${g.id}`;
      live.add(id);
      const piece = this.pieces.get(id) ?? this.addPiece(id, guardFigure(g.id), g.facing);
      piece.facing = g.facing;
      this.place3(piece, g.pos);
      piece.figure.lie(g.subdued);
      const mark = !this.overlay || g.subdued ? null : g.held ? this.overlay.held : g.mode !== 'patrol' ? this.overlay.question : null;
      this.setMark(piece, mark);
    }
    for (const n of view.npcs) {
      const id = `n:${n.id}`;
      live.add(id);
      const piece = this.pieces.get(id) ?? this.addPiece(id, staffFigure(n.kind), n.facing);
      piece.facing = n.facing;
      this.place3(piece, n.pos);
      this.setMark(piece, null);
    }
    for (const [id, piece] of this.pieces) {
      if (live.has(id)) continue;
      this.scene.remove(piece.figure.root);
      piece.figure.dispose();
      this.pieces.delete(id);
    }
    this.syncFixtures(view);
    this.overlay?.setView({
      watched: view.watched,
      footsteps: view.footsteps,
      lastSeen: view.lastSeen.map((l) => l.pos),
      investigating: view.guards.filter((g) => g.investigate && !g.subdued).map((g) => g.investigate as Point),
      evidence: view.evidence,
      covered: view.covered.map((c) => c.at),
    });
    this.showNote();
    // The alarm changes the whole palette (SPEC.md 8).
    const alarm = view.alarm !== null;
    this.hemi.color.set(alarm ? LIGHT.alarm.sky : LIGHT.hemi.sky);
    this.key.color.set(alarm ? LIGHT.alarm.key : LIGHT.key.colour);
    this.renderer.setClearColor(alarm ? LIGHT.alarm.page : COLOURS.page);
    if (this.sheet) (this.sheet.mesh.material as MeshStandardMaterial).emissive.set(alarm ? LIGHT.alarm.sheet : 0xffffff);
    this.element.dataset.alarm = String(alarm);
    if (this.overlayState) this.overlay?.setOverlay(this.overlayState, this.selectedTile(this.overlayState));
    this.markDirty();
  }

  private syncFixtures(view: PlayerView): void {
    const occupied = new Set<string>();
    for (const [, piece] of this.pieces) occupied.add(key(this.tileOf(piece)));
    const holder = view.target.holder ? this.pieces.get(`t:${view.target.holder}`) : undefined;
    this.scenery?.update(view.fixtures, occupied, view.target, holder?.figure.back ?? null);
  }

  /** Redraw the sheet when what it shows changed. Returns at once; drawing is synchronous. */
  private updateSheet(view: PlayerView): Promise<void> {
    if (!this.sheet || !this.layout) return Promise.resolve();
    const target = view.target.at;
    const drawn = JSON.stringify([view.surveyed, view.fixtures, target]);
    if (drawn === this.sheet.drawn) return Promise.resolve();
    drawSheet(this.sheet.canvas, { layout: this.layout, surveyed: new Set(view.surveyed), fixtures: view.fixtures, target });
    this.sheet.texture.needsUpdate = true;
    this.sheet.drawn = drawn;
    this.markDirty();
    return Promise.resolve();
  }

  private buildMuseum(view: PlayerView): void {
    this.clearMuseum();
    const layout = buildLayout(view.map);
    this.layout = layout;
    const b = sheetBounds(view.map);
    const canvas = document.createElement('canvas');
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const material = new MeshStandardMaterial({ map: texture, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: LIGHT.sheetGlow, roughness: 1 });
    const mesh = new Mesh(new PlaneGeometry(b.w, b.d), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(b.x0 + b.w / 2, 0, b.z0 + b.d / 2);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.sheet = { mesh, canvas, texture, drawn: '' };

    this.scenery = new Scenery(layout, () => this.markDirty());
    this.overlay = new Overlay(view.map);
    this.scene.add(this.scenery.root, this.overlay.root);

    // The key light covers the whole sheet from the south-east, like the mockup.
    const cx = view.map.width / 2, cz = view.map.height / 2;
    const reach = Math.max(view.map.width, view.map.height) * 0.8;
    this.key.position.set(cx + reach * 0.6, reach * 0.7, cz + reach * 0.3);
    this.key.target.position.set(cx, 0, cz);
    Object.assign(this.key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: reach * 3 });
    this.key.shadow.camera.updateProjectionMatrix();

    // Start on the whole map, street and van included, as large as fits the
    // uncovered area: measure the map's corners from the camera, then zoom.
    this.target.set(cx, 0, cz);
    this.place();
    const { width: mw, height: mh } = view.map;
    const corners = [[0, 0], [mw, 0], [0, mh], [mw, mh]].map(([x, z]) =>
      new Vector3(x, 0, z).applyMatrix4(this.camera.matrixWorldInverse),
    );
    const span = (k: 'x' | 'y') => Math.max(...corners.map((c) => c[k])) - Math.min(...corners.map((c) => c[k]));
    const { w, h } = this.clear();
    const fit = Math.max(span('y'), (span('x') * h) / w) * CAMERA.fitMargin;
    this.viewHeight = Math.min(CAMERA.maxHeight, Math.max(CAMERA.minHeight, fit));
    this.place();
  }

  private clearMuseum(): void {
    for (const piece of this.pieces.values()) {
      this.scene.remove(piece.figure.root);
      piece.figure.dispose();
    }
    this.pieces.clear();
    if (this.scenery) {
      this.scene.remove(this.scenery.root);
      this.scenery.dispose();
    }
    if (this.overlay) {
      this.scene.remove(this.overlay.root);
      this.overlay.dispose();
    }
    if (this.sheet) {
      this.scene.remove(this.sheet.mesh);
      this.sheet.mesh.geometry.dispose();
      (this.sheet.mesh.material as MeshStandardMaterial).dispose();
      this.sheet.texture.dispose();
    }
    this.scenery = null;
    this.overlay = null;
    this.sheet = null;
    this.layout = null;
    this.view = null;
  }

  private addPiece(id: string, figure: Figure, facing: Dir): Piece {
    const piece: Piece = { figure, facing, mark: null };
    this.pieces.set(id, piece);
    this.scene.add(figure.root);
    figure.root.userData.piece = id;
    return piece;
  }

  private place3(piece: Piece, p: Point, off = NO_OFFSET): void {
    gsap.killTweensOf(piece.figure.root.position);
    piece.figure.root.position.set(p.x + 0.5 + off.dx, 0, p.y + 0.5 + off.dy);
    piece.figure.root.rotation.y = FACING[piece.facing];
    piece.figure.pose(0, 0);
  }

  private tileOf(piece: Piece): Point {
    const p = piece.figure.root.position;
    return { x: Math.floor(p.x), y: Math.floor(p.z) };
  }

  private setMark(piece: Piece, material: Sprite['material'] | null): void {
    if (piece.mark) piece.figure.root.remove(piece.mark);
    piece.mark = null;
    if (material && this.overlay) {
      piece.mark = this.overlay.sprite(material);
      piece.mark.position.set(0, 1.05, 0);
      piece.figure.root.add(piece.mark);
    }
    this.markDirty();
  }

  /**
   * Tween a piece along tiles with a stride: a steady pace, easing into the
   * last tile, turning at corners (MOTION in src/look/motion.ts). Returns when
   * it ends on the timeline.
   */
  private walk(
    tl: gsap.core.Timeline,
    piece: Piece,
    from: Point,
    path: readonly Point[],
    at: number,
    turn = true,
    startOff = NO_OFFSET,
    endOff = NO_OFFSET,
  ): number {
    const root = piece.figure.root;
    const n = path.length;
    tl.call(() => root.position.set(from.x + 0.5 + startOff.dx, 0, from.y + 0.5 + startOff.dy), [], at);
    if (n === 0) return at;
    const ms = walkMs(n);
    let start = 0;
    tl.call(() => { start = root.rotation.y; }, [], at);
    const clock = { ms: 0 };
    tl.to(clock, {
      ms,
      duration: ms / 1000,
      ease: 'none',
      onUpdate: () => {
        const u = walkProgress(clock.ms, n);
        const i = Math.min(Math.floor(u), n - 1);
        const a = i === 0 ? from : path[i - 1]!;
        const b = path[i]!;
        const k = u - i;
        // Step off a shared start tile's spot over the first tile, onto a shared end tile's spot over the last.
        const o0 = i === 0 ? startOff : NO_OFFSET;
        const o1 = i === n - 1 ? endOff : NO_OFFSET;
        const ox = o0.dx + (o1.dx - o0.dx) * k;
        const oz = o0.dy + (o1.dy - o0.dy) * k;
        root.position.set(a.x + 0.5 + (b.x - a.x) * k + ox, 0, a.y + 0.5 + (b.y - a.y) * k + oz);
        if (turn) {
          const dir = dirBetween(a, b);
          const before = i === 0 ? start : FACING[dirBetween(i === 1 ? from : path[i - 2]!, a)];
          const into = Math.min(1, (k * MOTION.stepMs) / MOTION.turnMs);
          const delta = Math.atan2(Math.sin(FACING[dir] - before), Math.cos(FACING[dir] - before));
          root.rotation.y = before + delta * into;
          piece.facing = dir;
        }
        // One stride per tile, as before.
        piece.figure.pose(u * Math.PI, 1);
        this.openDoors();
      },
    }, at);
    const end = at + ms / 1000;
    tl.call(() => { piece.figure.pose(0, 0); this.openDoors(); }, [], end);
    return end;
  }

  private turn(tl: gsap.core.Timeline, piece: Piece, facing: Dir, at: number): void {
    const root = piece.figure.root;
    const to = FACING[facing];
    let from = 0;
    tl.call(() => { from = root.rotation.y; }, [], at);
    const s = { v: 0 };
    tl.to(s, {
      v: 1,
      duration: TIMING.step,
      onUpdate: () => {
        // Turn the short way round.
        const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
        root.rotation.y = from + delta * s.v;
      },
      onComplete: () => { piece.facing = facing; },
    }, at);
  }

  /**
   * An arrest (SPEC.md 3.6), from `at` on the timeline: the camera eases to
   * the first thief caught, the guard (when drawn) and each thief face each
   * other, the thief puts their hands up under a pop-up naming them, then
   * folds down into the sheet. Several thieves taken together, as by the
   * police, go at once under one pop-up. `from` is where the guard stands, or null. Returns
   * when it ends; the thief is still on the board until then.
   */
  private arrest(tl: gsap.core.Timeline, caught: readonly Arrest[], guard: Piece | undefined, from: Point | null, at: number): number {
    const { raise, hold, fold } = TIMING.arrest;
    const first = caught[0];
    if (!first) return at;
    const leave = at + raise + hold;
    tl.call(() => this.focus(first.at), [], at);
    // Ease in so the hands-up reads, and back out to where the player had it as the thief folds away.
    const back = this.viewHeight;
    if (back > CAMERA.arrestHeight) {
      const zoom = (viewHeight: number, when: number) =>
        tl.to(this, { viewHeight, duration: TIMING.focus, ease: 'power2.inOut', onUpdate: () => this.place() }, when);
      zoom(CAMERA.arrestHeight, at);
      zoom(back, leave);
    }
    if (guard && from && nextTo(from, first.at)) this.turn(tl, guard, dirBetween(from, first.at), at);
    // One card for everyone taken at once, over the first of them, so cards never stack.
    const names = caught.map((a) => `the ${thiefDef(a.thief).name}`);
    const who = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]!;
    const card: ArrestCard = { el: document.createElement('div'), at: first.at };
    card.el.className = 'board3d-arrest';
    card.el.append(
      Object.assign(document.createElement('b'), { textContent: 'Arrested!' }),
      Object.assign(document.createElement('span'), {
        textContent: `${who[0]!.toUpperCase()}${who.slice(1)} ${names.length > 1 ? 'have' : 'has'} been removed from play.`,
      }),
    );
    tl.call(() => {
      this.cards.add(card);
      this.element.append(card.el);
    }, [], at);
    tl.to(card.el, { opacity: 0, duration: fold, ease: 'power1.in' }, leave);

    for (const a of caught) {
      const piece = this.pieces.get(`t:${a.thief}`);
      if (!piece) continue;
      const figure = piece.figure;
      if (from && nextTo(from, a.at)) this.turn(tl, piece, dirBetween(a.at, from), at);
      const hands = { v: 0 };
      tl.to(hands, { v: 1, duration: raise, ease: 'back.out(2)', onUpdate: () => figure.handsUp(hands.v) }, at);
      tl.to(figure.root.position, { y: 0.12, duration: raise / 2, yoyo: true, repeat: 1, ease: 'power1.out' }, at);
      // Folded flat into the sheet, like a paper cut-out laid down.
      tl.to(figure.root.scale, { x: 0.001, y: 0.001, z: 0.001, duration: fold, ease: 'back.in(1.6)' }, leave);
    }
    return leave + fold;
  }

  /** Doors stand open while someone is in the doorway, and for good once flung open. */
  private openDoors(): void {
    if (this.view) this.syncFixtures(this.view);
  }

  // ---- Camera and input ----

  private fit(): void {
    const w = this.element.clientWidth || 1, h = this.element.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.place();
  }

  private place(): void {
    if (this.layout) {
      const b = sheetBounds(this.layout.map);
      this.target.x = Math.min(b.x0 + b.w, Math.max(b.x0, this.target.x));
      this.target.z = Math.min(b.z0 + b.d, Math.max(b.z0, this.target.z));
    }
    // The target sits at the centre of the part of the window the panels
    // leave uncovered, and viewHeight tiles fill that part's height.
    const w = this.element.clientWidth || 1, h = this.element.clientHeight || 1;
    const clear = this.clear();
    const s = this.viewHeight / clear.h;
    const cx = CAMERA.panels.left + clear.w / 2, cy = CAMERA.panels.top + clear.h / 2;
    Object.assign(this.camera, { left: -cx * s, right: (w - cx) * s, top: cy * s, bottom: (cy - h) * s });
    this.camera.position.copy(this.target).add(DIAGONAL);
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.markDirty();
  }

  /** The size of the part of the board the heist screen's panels leave uncovered, in CSS pixels. */
  private clear(): { w: number; h: number } {
    const p = CAMERA.panels;
    return {
      w: Math.max(1, (this.element.clientWidth || 1) - p.left - p.right),
      h: Math.max(1, (this.element.clientHeight || 1) - p.top - p.bottom),
    };
  }

  private ndc(e: { clientX: number; clientY: number }): Vector2 {
    const r = this.element.getBoundingClientRect();
    return new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }

  private groundAt(e: { clientX: number; clientY: number }): Vector3 | null {
    this.raycaster.setFromCamera(this.ndc(e), this.camera);
    return this.raycaster.ray.intersectPlane(this.ground, new Vector3());
  }

  /** The tile under the pointer: a piece's tile when pointing at a piece, else the sheet. */
  private pick(e: { clientX: number; clientY: number }): Point | null {
    this.raycaster.setFromCamera(this.ndc(e), this.camera);
    const roots: Object3D[] = [...this.pieces.values()].map((p) => p.figure.root);
    for (const hit of this.raycaster.intersectObjects(roots, true)) {
      if (hit.object.type === 'Sprite') continue;
      let o: Object3D | null = hit.object;
      while (o && !o.userData.piece) o = o.parent;
      const piece = o && this.pieces.get(o.userData.piece as string);
      if (piece) return this.tileOf(piece);
    }
    const g = this.raycaster.ray.intersectPlane(this.ground, new Vector3());
    return g && { x: Math.floor(g.x), y: Math.floor(g.z) };
  }

  private sendHover(tile: Point | null): void {
    const k = tile && key(tile);
    if (k === this.hoverTile) return;
    this.hoverTile = k;
    this.handler?.({ type: 'hover', tile });
  }

  private onPointerDown(e: PointerEvent): void {
    this.element.setPointerCapture(e.pointerId);
    this.press = { x: e.clientX, y: e.clientY, ground: this.groundAt(e), dragging: false };
  }

  private onPointerMove(e: PointerEvent): void {
    const press = this.press;
    if (press) {
      if (!press.dragging && Math.hypot(e.clientX - press.x, e.clientY - press.y) > CAMERA.clickSlop) {
        press.dragging = true;
        this.element.classList.add('dragging');
      }
      if (press.dragging && press.ground) {
        // Keep the point of the sheet that was grabbed under the pointer.
        const now = this.groundAt(e);
        if (now) {
          this.target.add(press.ground.clone().sub(now));
          this.place();
        }
        return;
      }
    }
    this.sendHover(this.pick(e));
  }

  private onPointerUp(e: PointerEvent): void {
    const press = this.press;
    this.press = null;
    this.element.classList.remove('dragging');
    if (this.element.hasPointerCapture(e.pointerId)) this.element.releasePointerCapture(e.pointerId);
    if (!press || press.dragging || (e.button !== 0 && e.button !== 2)) return;
    const tile = this.pick(e);
    if (tile) this.handler?.({ type: 'click', tile, button: e.button === 2 ? 'right' : 'left', shift: e.shiftKey });
  }

  private onWheel(e: WheelEvent): void {
    e.preventDefault();
    // Zoom about the point under the pointer.
    const before = this.groundAt(e);
    const factor = e.deltaY > 0 ? CAMERA.wheel : 1 / CAMERA.wheel;
    this.viewHeight = Math.min(CAMERA.maxHeight, Math.max(CAMERA.minHeight, this.viewHeight * factor));
    this.place();
    const after = this.groundAt(e);
    if (before && after) {
      this.target.add(before.sub(after));
      this.place();
    }
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    const t = e.target as HTMLElement | null;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const k = e.key.toLowerCase();
    if (!['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) return;
    if (down) this.keys.add(k);
    else this.keys.delete(k);
    e.preventDefault();
  }

  private markDirty(): void {
    this.dirty = true;
  }

  private readonly tick = (now: number): void => {
    this.frame = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.keys.size) {
      // Screen up is north-west on the board, screen right is north-east.
      let sx = 0, sy = 0;
      if (this.keys.has('arrowleft') || this.keys.has('a')) sx -= 1;
      if (this.keys.has('arrowright') || this.keys.has('d')) sx += 1;
      if (this.keys.has('arrowup') || this.keys.has('w')) sy += 1;
      if (this.keys.has('arrowdown') || this.keys.has('s')) sy -= 1;
      const speed = CAMERA.keyPan * this.viewHeight * dt;
      this.target.x += (sx - sy) * speed * Math.SQRT1_2;
      this.target.z += (-sx - sy) * speed * Math.SQRT1_2;
      this.place();
    }
    const overlay = this.overlay;
    const selected = this.overlayState?.selected;
    const piece = selected ? this.pieces.get(`t:${selected}`) : undefined;
    if (overlay) {
      overlay.selection.visible = !!piece;
      if (piece) {
        overlay.selection.position.x = piece.figure.root.position.x;
        overlay.selection.position.z = piece.figure.root.position.z;
        overlay.selection.rotation.y = now / 2000;
        this.dirty = true;
      }
    }
    const hover = this.overlayState?.hover;
    if (!this.note.hidden && hover) {
      const s = this.tileToScreen(hover);
      this.note.style.transform = `translate(${s.x}px, ${s.y - 18}px) translate(-50%, -100%)`;
    }
    for (const c of this.cards) {
      // Over the thief's head, whatever the zoom.
      const s = this.worldToScreen(c.at.x + 0.5, SIZE.arrestCard, c.at.y + 0.5);
      c.el.style.transform = `translate(${s.x}px, ${s.y - 12}px) translate(-50%, -100%)`;
    }
    if (!this.dirty) return;
    this.dirty = false;
    this.renderer.render(this.scene, this.camera);
  };

  private listen(target: EventTarget, type: string, fn: EventListener, opts?: AddEventListenerOptions): void {
    target.addEventListener(type, fn, opts);
    this.listeners.push([target, type, fn, opts]);
  }
}

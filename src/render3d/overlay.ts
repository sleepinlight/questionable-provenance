// Marks drawn flat on the sheet over the board: watched tiles, the next-turn
// forecast, reachable tiles, the path preview, action marks, hover, the
// selection ring, footsteps and where guards were last seen. Each kind of
// mark is one instanced mesh over one shared plane, tinted by its material,
// so a whole layer is a single draw call however many tiles it covers.

import gsap from 'gsap';
import {
  CanvasTexture, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion,
  RingGeometry, Sprite, SpriteMaterial, Vector3,
} from 'three';
import type { BoardOverlay } from '../board-view.ts';
import type { Dir, MuseumMap, Point } from '../sim/index.ts';
import { thiefColour } from '../look/index.ts';
import { COLOURS, FONT, OVERLAY, TIMING } from './theme.ts';

/** A tile-sized plane lying on the sheet; textures point east (+x) and north is up. */
const plane = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const ring = new RingGeometry(0.36, 0.43, 40).rotateX(-Math.PI / 2);
const thinRing = new RingGeometry(0.92, 1, 48).rotateX(-Math.PI / 2);

/** Rotation about y that turns an east-pointing mark to point along a step. */
const TURN: Record<Dir, number> = { E: 0, N: Math.PI / 2, W: Math.PI, S: -Math.PI / 2 };

function texture(draw: (g: CanvasRenderingContext2D, s: number) => void, size = 64): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (g) {
    g.fillStyle = g.strokeStyle = '#ffffff';
    draw(g, size);
  }
  const t = new CanvasTexture(canvas);
  t.anisotropy = 4;
  return t;
}

const TEX = {
  /** A solid tile with a small gap round it: tiles watched now (the legend's filled square). */
  fill: texture((g, s) => {
    g.fillRect(4, 4, s - 8, s - 8);
  }),
  /** An outline only: reachable, but only through watched tiles (the legend's outlined square). */
  outline: texture((g, s) => {
    g.lineWidth = 5;
    g.strokeRect(6, 6, s - 12, s - 12);
  }),
  /** A dashed line along the tile's east-west middle, for the line between one and two moves. */
  dash: texture((g, s) => {
    for (let x = 4; x < s; x += 16) g.fillRect(x, s / 2 - 2, 8, 4);
  }),
  /** A solid line along the tile's east-west middle, for the edge of everything in reach. */
  line: texture((g, s) => {
    g.fillRect(0, s / 2 - 3, s, 6);
  }),
  /** A heavy outline: evidence, drawn over the standing walls so a forced door's mark never hides behind them. */
  evidence: texture((g, s) => {
    g.lineWidth = 10;
    g.strokeRect(7, 7, s - 14, s - 14);
  }),
  /** Diagonal hatching: tiles watched at some point next turn. */
  hatch: texture((g, s) => {
    g.save();
    g.beginPath(); g.rect(3, 3, s - 6, s - 6); g.clip();
    g.lineWidth = 4;
    for (let k = -s; k < s * 2; k += 12) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k - s, s); g.stroke(); }
    g.restore();
  }),
  /** Corner brackets for the tile under the pointer. */
  hover: texture((g, s) => {
    g.lineWidth = 5;
    const a = 6, b = s - 6, l = 18;
    g.beginPath();
    for (const [x, y, dx, dy] of [[a, a, 1, 1], [b, a, -1, 1], [a, b, 1, -1], [b, b, -1, -1]] as const) {
      g.moveTo(x + dx * l, y); g.lineTo(x, y); g.lineTo(x, y + dy * l);
    }
    g.stroke();
  }),
  chevron: texture((g, s) => {
    g.lineWidth = 7; g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath(); g.moveTo(s * 0.32, s * 0.22); g.lineTo(s * 0.62, s * 0.5); g.lineTo(s * 0.32, s * 0.78); g.stroke();
  }),
  diamond: texture((g, s) => {
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(s / 2, 8); g.lineTo(s - 8, s / 2); g.lineTo(s / 2, s - 8); g.lineTo(8, s / 2); g.closePath();
    g.globalAlpha = 0.35; g.fill(); g.globalAlpha = 1; g.stroke();
  }),
  /** A closed eye: a tile only cover hides from the guards and cameras in view (3.3). */
  cover: texture((g, s) => {
    g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.arc(s / 2, s * 0.28, s * 0.3, Math.PI * 0.2, Math.PI * 0.8); g.stroke();
    for (const k of [-1, 0, 1]) {
      const a = Math.PI / 2 + k * 0.42;
      g.beginPath();
      g.moveTo(s / 2 + Math.cos(a) * s * 0.3, s * 0.28 + Math.sin(a) * s * 0.3);
      g.lineTo(s / 2 + Math.cos(a) * s * 0.42, s * 0.28 + Math.sin(a) * s * 0.42);
      g.stroke();
    }
  }),
  /** A dashed circle: where a guard was last seen. */
  ghost: texture((g, s) => {
    g.lineWidth = 4; g.setLineDash([7, 6]);
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.36, 0, Math.PI * 2); g.stroke();
  }),
};

function glyph(ch: string, colour: string): SpriteMaterial {
  const t = texture((g, s) => {
    g.fillStyle = colour;
    g.font = `700 ${s * 0.8}px ${FONT.mono}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(ch, s / 2, s * 0.55);
  });
  return new SpriteMaterial({ map: t, depthTest: false, transparent: true });
}

/** A speech bubble, the mark over a guard the Grifter's chat holds in place. */
function bubble(colour: string): SpriteMaterial {
  const t = texture((g, s) => {
    g.strokeStyle = colour;
    g.fillStyle = colour;
    g.lineWidth = s * 0.08;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(s * 0.14, s * 0.18);
    g.lineTo(s * 0.86, s * 0.18);
    g.lineTo(s * 0.86, s * 0.64);
    g.lineTo(s * 0.46, s * 0.64);
    g.lineTo(s * 0.28, s * 0.84);
    g.lineTo(s * 0.28, s * 0.64);
    g.lineTo(s * 0.14, s * 0.64);
    g.closePath();
    g.stroke();
    g.fillRect(s * 0.28, s * 0.33, s * 0.44, s * 0.06);
    g.fillRect(s * 0.28, s * 0.46, s * 0.28, s * 0.06);
  });
  return new SpriteMaterial({ map: t, depthTest: false, transparent: true });
}

interface Mark {
  p: Point;
  turn?: number;
  /** Where the mark's middle sits on the tile, in tiles from its centre; default the centre. */
  dx?: number;
  dz?: number;
}

class Layer {
  readonly mesh: InstancedMesh;
  private readonly m = new Matrix4();
  constructor(capacity: number, readonly material: MeshBasicMaterial, private readonly y: number, private readonly size: number) {
    this.mesh = new InstancedMesh(plane, material, Math.max(1, capacity));
    this.mesh.count = 0;
    this.mesh.renderOrder = 1;
    this.mesh.frustumCulled = false;
  }
  set(marks: readonly Mark[]): void {
    const n = Math.min(marks.length, this.mesh.instanceMatrix.count);
    for (let i = 0; i < n; i++) {
      const { p, turn = 0, dx = 0, dz = 0 } = marks[i] as Mark;
      this.m.compose(new Vector3(p.x + 0.5 + dx, this.y, p.y + 0.5 + dz), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn), new Vector3(this.size, 1, this.size));
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

function flat(map: CanvasTexture, colour: string, opacity: number): MeshBasicMaterial {
  return new MeshBasicMaterial({ map, color: colour, transparent: true, opacity, depthWrite: false, side: DoubleSide, toneMapped: false });
}

/** What the player's view adds to the board, beside the interface's overlay. */
export interface ViewMarks {
  watched: readonly Point[];
  footsteps: readonly Point[];
  lastSeen: readonly Point[];
  /** Where suspicious guards are heading. */
  investigating: readonly Point[];
  /** Evidence the crew can see (SPEC.md 3.5), marked in alarm red. */
  evidence: readonly Point[];
  /** Tiles only cover hides from the guards and cameras in view (3.3). */
  covered: readonly Point[];
}

const key = (p: Point) => `${p.x},${p.y}`;
const SIDES = [
  { d: { x: 0, y: -1 }, turn: 0 },
  { d: { x: 0, y: 1 }, turn: 0 },
  { d: { x: 1, y: 0 }, turn: Math.PI / 2 },
  { d: { x: -1, y: 0 }, turn: Math.PI / 2 },
] as const;

/**
 * The lines round the reachable floor: `edge` where a reachable tile meets one
 * out of reach, `split` where a tile one move away meets one two moves away.
 * The selected thief's own tile counts as one move away, so the area has no
 * hole under them.
 */
function reachLines(reachable: BoardOverlay['reachable'], origin: Point | null) {
  const moves = new Map(reachable.map((r) => [key(r.tile), r.moves]));
  if (origin && moves.size > 0) moves.set(key(origin), 1);
  const edge: Mark[] = [];
  const split: Mark[] = [];
  for (const [k, m] of moves) {
    const [x, y] = k.split(',').map(Number) as [number, number];
    for (const { d, turn } of SIDES) {
      const other = moves.get(key({ x: x + d.x, y: y + d.y }));
      const mark = { p: { x, y }, turn, dx: d.x / 2, dz: d.y / 2 };
      if (other === undefined) edge.push(mark);
      // Each shared side once, from the nearer tile.
      else if (other > m) split.push(mark);
    }
  }
  return { edge, split };
}

/** Chevrons along each next-turn walk, each pointing the way that step goes, the first from where the walker stands. */
function chevrons(walks: readonly { from: Point; path: Point[] }[]): Mark[] {
  const out: Mark[] = [];
  for (const w of walks) {
    w.path.forEach((p, i) => {
      const prev = i > 0 ? (w.path[i - 1] as Point) : w.from;
      const dir: Dir = p.x > prev.x ? 'E' : p.x < prev.x ? 'W' : p.y < prev.y ? 'N' : 'S';
      out.push({ p, turn: TURN[dir] });
    });
  }
  return out;
}

export class Overlay {
  readonly root = new Group();
  private readonly watched: Layer;
  private readonly nextTurn: Layer;
  private readonly reachOne: Layer;
  private readonly reachTwo: Layer;
  private readonly reachEdge: Layer;
  private readonly reachSplit: Layer;
  private readonly reachExposed: Layer;
  /** The number of moves on the hovered tile, flat on the floor. */
  private readonly moves: Mesh;
  private readonly digits = new Map<number, CanvasTexture>();
  private readonly actions: Layer;
  private readonly path: Layer;
  private readonly pathExposed: Layer;
  private readonly guardPaths: Layer;
  private readonly staffPaths: Layer;
  private readonly hover: Layer;
  private readonly lastSeen: Layer;
  private readonly heading: Layer;
  private readonly evidence: Layer;
  private readonly cover: Layer;
  private readonly footsteps = new Group();
  readonly selection: Mesh;
  readonly question: SpriteMaterial;
  readonly alert: SpriteMaterial;
  /** Over a guard a mechanic holds in place this turn (PlayerView guards' held). */
  readonly held: SpriteMaterial;
  private readonly footMaterial = new MeshBasicMaterial({ color: COLOURS.note, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false });

  constructor(map: MuseumMap) {
    const n = map.width * map.height;
    const { note, overlay, wall } = COLOURS;
    // Heights keep layers apart; later layers draw over earlier ones.
    this.nextTurn = new Layer(n, flat(TEX.hatch, note, OVERLAY.nextTurn), 0.008, 1);
    this.watched = new Layer(n, flat(TEX.fill, note, OVERLAY.watched), 0.01, 1);
    this.reachOne = new Layer(n, flat(TEX.fill, overlay, OVERLAY.reach.one), 0.011, 1.12);
    this.reachTwo = new Layer(n, flat(TEX.fill, overlay, OVERLAY.reach.two), 0.011, 1.12);
    this.reachSplit = new Layer(2 * n, flat(TEX.dash, overlay, OVERLAY.reach.split), 0.0115, 1);
    this.reachEdge = new Layer(2 * n, flat(TEX.line, overlay, OVERLAY.reach.edge), 0.0118, 1);
    this.reachExposed = new Layer(n, flat(TEX.outline, note, 0.95), 0.012, 0.9);
    this.lastSeen = new Layer(64, flat(TEX.ghost, wall, OVERLAY.lastSeen * 2), 0.014, 0.9);
    this.heading = new Layer(64, flat(TEX.diamond, note, 1), 0.016, 0.6);
    // Evidence starts the alarm when seen (3.5), so its mark draws over walls, doors and figures, as the '!' glyph does.
    this.evidence = new Layer(64, flat(TEX.evidence, COLOURS.alarm, 1), 0.017, 0.95);
    this.evidence.material.depthTest = false;
    this.evidence.mesh.renderOrder = 2;
    this.cover = new Layer(n, flat(TEX.cover, overlay, OVERLAY.cover), 0.017, 0.62);
    this.actions = new Layer(n, flat(TEX.diamond, overlay, 0.9), 0.018, 0.5);
    this.guardPaths = new Layer(n, flat(TEX.chevron, note, 0.7), 0.02, 0.5);
    // Night staff watch nothing, so their next walk is ink, not the amber of watched tiles.
    this.staffPaths = new Layer(n, flat(TEX.chevron, wall, 0.6), 0.02, 0.5);
    this.path = new Layer(n, flat(TEX.chevron, overlay, 1), 0.022, 0.7);
    this.pathExposed = new Layer(n, flat(TEX.chevron, note, 1), 0.022, 0.7);
    this.hover = new Layer(1, flat(TEX.hover, overlay, OVERLAY.hover), 0.024, 1);
    for (const l of [this.nextTurn, this.watched, this.reachOne, this.reachTwo, this.reachSplit, this.reachEdge, this.reachExposed, this.lastSeen, this.heading, this.evidence, this.cover, this.actions, this.guardPaths, this.staffPaths, this.path, this.pathExposed, this.hover]) {
      this.root.add(l.mesh);
    }
    this.selection = new Mesh(ring, new MeshBasicMaterial({ color: overlay, transparent: true, depthWrite: false, toneMapped: false }));
    this.selection.position.y = 0.026;
    this.selection.visible = false;
    this.moves = new Mesh(plane, flat(TEX.fill, overlay, OVERLAY.reach.number));
    this.moves.position.y = 0.025;
    this.moves.scale.setScalar(0.8);
    this.moves.visible = false;
    this.moves.renderOrder = 2;
    this.root.add(this.selection, this.footsteps, this.moves);
    this.question = glyph('?', note);
    this.alert = glyph('!', note);
    this.held = bubble(note);
  }

  setView(marks: ViewMarks): void {
    this.watched.set(marks.watched.map((p) => ({ p })));
    this.lastSeen.set(marks.lastSeen.map((p) => ({ p })));
    this.heading.set(marks.investigating.map((p) => ({ p })));
    this.evidence.set(marks.evidence.map((p) => ({ p })));
    // Turned so the eye's lashes point down the screen from the three-quarter camera.
    this.cover.set(marks.covered.map((p) => ({ p, turn: Math.PI / 4 })));
    this.footsteps.clear();
    for (const p of marks.footsteps) {
      const m = new Mesh(thinRing, this.footMaterial);
      m.position.set(p.x + 0.5, 0.02, p.y + 0.5);
      m.scale.setScalar(0.35);
      this.footsteps.add(m);
    }
  }

  /** A digit drawn to lie flat on the floor, read from the camera's side (south). */
  private digit(n: number): CanvasTexture {
    let t = this.digits.get(n);
    if (!t) {
      t = texture((g, s) => {
        g.font = `700 ${s * 0.78}px ${FONT.mono}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(String(n), s / 2, s * 0.54);
      }, 128);
      this.digits.set(n, t);
    }
    return t;
  }

  /** `origin` is where the selected thief stands, or null. */
  setOverlay(o: BoardOverlay, origin: Point | null): void {
    // The reachable floor wears the selected thief's colour, so it reads apart from the plan's white linework.
    const tint = o.selected ? thiefColour(o.selected) : COLOURS.overlay;
    for (const l of [this.reachOne, this.reachTwo, this.reachEdge, this.reachSplit]) l.material.color.set(tint);
    this.reachOne.set(o.reachable.filter((r) => r.moves === 1).map((r) => ({ p: r.tile })));
    this.reachTwo.set(o.reachable.filter((r) => r.moves > 1).map((r) => ({ p: r.tile })));
    const lines = reachLines(o.reachable, origin);
    this.reachEdge.set(lines.edge);
    this.reachSplit.set(lines.split);
    const hovered = o.hover && o.reachable.find((r) => r.tile.x === o.hover!.x && r.tile.y === o.hover!.y);
    this.moves.visible = !!hovered;
    if (hovered) {
      const m = this.moves.material as MeshBasicMaterial;
      m.map = this.digit(hovered.moves);
      m.color.set(hovered.exposed > 0 ? COLOURS.note : COLOURS.overlay);
      this.moves.position.x = hovered.tile.x + 0.5;
      this.moves.position.z = hovered.tile.y + 0.5;
    }
    this.reachExposed.set(o.reachable.filter((r) => r.exposed > 0).map((r) => ({ p: r.tile })));
    this.actions.set(o.actions.map((a) => ({ p: a.tile, turn: Math.PI / 4 })));
    // The hovered tile shows its number of moves instead of a chevron.
    const steps = o.path
      ? o.path.tiles.map((p, i) => ({ p, turn: TURN[o.path!.dirs[i] as Dir] })).filter((s) => !(o.hover && s.p.x === o.hover.x && s.p.y === o.hover.y))
      : [];
    (o.path && o.path.exposed > 0 ? this.pathExposed : this.path).set(steps);
    (o.path && o.path.exposed > 0 ? this.path : this.pathExposed).set([]);
    this.hover.set(o.hover ? [{ p: o.hover }] : []);
    this.nextTurn.set(o.nextTurn ? o.nextTurn.watched.map((p) => ({ p })) : []);
    this.guardPaths.set(chevrons(o.nextTurn?.guardPaths ?? []));
    this.staffPaths.set(chevrons(o.nextTurn?.npcPaths ?? []));
  }

  /** A ring spreading from a tile: a noise or a footstep. */
  ripple(at: Point, radius: number, onUpdate: () => void): gsap.core.Tween {
    const m = new Mesh(thinRing, this.footMaterial.clone());
    m.position.set(at.x + 0.5, 0.03, at.y + 0.5);
    m.scale.setScalar(0.1);
    this.root.add(m);
    const state = { r: 0.1, o: 0.9 };
    return gsap.to(state, {
      r: radius,
      o: 0,
      duration: TIMING.ring,
      ease: 'power2.out',
      onUpdate: () => {
        m.scale.setScalar(state.r);
        (m.material as MeshBasicMaterial).opacity = state.o;
        onUpdate();
      },
      onComplete: () => {
        this.root.remove(m);
        (m.material as MeshBasicMaterial).dispose();
        onUpdate();
      },
      onInterrupt: () => {
        this.root.remove(m);
        (m.material as MeshBasicMaterial).dispose();
      },
    });
  }

  /** A floating mark above a figure, such as "?" over a suspicious guard. */
  sprite(material: SpriteMaterial): Sprite {
    const s = new Sprite(material);
    s.scale.setScalar(0.32);
    s.renderOrder = 3;
    return s;
  }

  dispose(): void {
    this.root.traverse((o) => {
      if (o instanceof Mesh || o instanceof InstancedMesh) (o.material as MeshBasicMaterial).dispose();
    });
    this.footMaterial.dispose();
    for (const t of this.digits.values()) t.dispose();
    this.question.map?.dispose();
    this.alert.map?.dispose();
    this.held.map?.dispose();
    this.question.dispose();
    this.alert.dispose();
    this.held.dispose();
  }
}

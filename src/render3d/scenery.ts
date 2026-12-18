// The paper model standing on the sheet: walls, hedges, the van, doors, the
// display case and its target, the prop kit and the paintings. Built once per
// museum from the layout; rooms rise from the sheet when first surveyed.
// Geometry and materials are shared: every wall face is one
// instanced mesh, and props reuse one geometry per shape.

import gsap from 'gsap';
import {
  BoxGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, InstancedMesh, Matrix4,
  Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, OctahedronGeometry, PlaneGeometry, Quaternion, SpotLight,
  SRGBColorSpace, TorusGeometry, Vector3, type Material,
} from 'three';
import { drawArtwork, makeArtwork, type Artwork } from '../art/index.ts';
import type { Fixture, MuseumMap, Point } from '../sim/index.ts';
import { caseBoxes, doorLeaf, propBox, vanBoxes, type Box, type Layout, type Prop } from './layout.ts';
import { COLOURS, FIXTURE, LIGHT, SIZE, TIMING } from './theme.ts';

const lambertCache = new Map<string, MeshLambertMaterial>();
/** One flat-shaded material per colour, shared by everything in the model. */
export function lambert(colour: string): MeshLambertMaterial {
  let m = lambertCache.get(colour);
  if (!m) {
    m = new MeshLambertMaterial({ color: colour, flatShading: true });
    lambertCache.set(colour, m);
  }
  return m;
}

/** A unit box with its base at y = 0, scaled per use. */
const unitBox = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const glassMaterial = new MeshLambertMaterial({ color: COLOURS.glass, transparent: true, opacity: 0.22, depthWrite: false });

function boxMesh(b: Box, material: Material, y0 = 0): Mesh {
  const m = new Mesh(unitBox, material);
  m.position.set((b.x0 + b.x1) / 2, y0, (b.z0 + b.z1) / 2);
  m.scale.set(b.x1 - b.x0, b.h, b.z1 - b.z0);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A piece of art as a canvas texture, drawn by the artwork generator. */
function artTexture(art: Artwork, px: number): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.height = px;
  canvas.width = Math.round(px * art.aspect);
  const g = canvas.getContext('2d');
  if (g) drawArtwork(g, art, canvas.width, canvas.height);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** The first painting (not sculpture) from a seed. */
function paintingFor(seed: string): Artwork {
  for (let i = 0; i < 8; i++) {
    const art = makeArtwork(i ? `${seed}:${i}` : seed);
    if (art.kind === 'painting') return art;
  }
  return makeArtwork(seed);
}

/** A framed painting facing +z, its centre at the origin, at most w by h tiles. */
function framedPainting(art: Artwork, maxW: number, maxH: number, textures: CanvasTexture[]): Group {
  const h = Math.min(maxH, maxW / art.aspect), w = h * art.aspect;
  const g = new Group();
  const frame = new Mesh(unitBox, lambert(COLOURS.dark));
  frame.scale.set(w + 0.05, h + 0.05, 0.025);
  frame.position.y = -(h + 0.05) / 2;
  const texture = artTexture(art, SIZE.paintingPx);
  textures.push(texture);
  const canvas = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map: texture, toneMapped: false }));
  canvas.position.z = 0.014;
  g.add(frame, canvas);
  return g;
}

const propGeo = {
  pot: new CylinderGeometry(0.5, 0.38, 1, 8).translate(0, 0.5, 0),
  leaves: new IcosahedronGeometry(0.5, 0),
  sculpture: [new TorusGeometry(0.5, 0.2, 6, 12), new ConeGeometry(0.5, 1, 4), new OctahedronGeometry(0.5)],
};

/** One prop from the kit, built inside its bounding box from layout.ts. */
function buildProp(p: Prop): Object3D {
  const b = propBox(p);
  const g = new Group();
  const w = b.x1 - b.x0, d = b.z1 - b.z0;
  const at = (m: Mesh, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    m.position.set((b.x0 + b.x1) / 2 + x, y, (b.z0 + b.z1) / 2 + z);
    m.scale.set(sx, sy, sz);
    m.castShadow = true;
    g.add(m);
  };
  const stone = lambert(COLOURS.wall), slate = lambert(COLOURS.prop);
  switch (p.kind) {
    case 'plant':
      at(new Mesh(propGeo.pot, slate), 0, 0, 0, w * 0.8, b.h * 0.4, d * 0.8);
      at(new Mesh(propGeo.leaves, lambert(COLOURS.plant)), 0, b.h * 0.68, 0, w, b.h * 0.64, d);
      break;
    case 'bench':
      at(new Mesh(unitBox, slate), 0, b.h * 0.55, 0, w, b.h * 0.45, d);
      for (const x of [-w * 0.4, w * 0.4]) at(new Mesh(unitBox, lambert(COLOURS.dark)), x, 0, 0, 0.05, b.h * 0.55, d * 0.8);
      break;
    case 'desk':
      at(new Mesh(unitBox, slate), 0, 0, 0, w * 0.94, b.h * 0.9, d * 0.9);
      at(new Mesh(unitBox, stone), 0, b.h * 0.9, 0, w, b.h * 0.1, d);
      break;
    case 'plinth': {
      at(new Mesh(unitBox, stone), 0, 0, 0, w, b.h * 0.6, d);
      const art = makeArtwork(p.seed);
      const shape = propGeo.sculpture[Math.floor(art.year) % propGeo.sculpture.length] as typeof propGeo.sculpture[number];
      at(new Mesh(shape, lambert(art.palette.colours[0].hex)), 0, b.h * 0.8, 0, w * 0.8, b.h * 0.36, w * 0.8);
      break;
    }
  }
  return g;
}

interface WallInstance {
  box: Box;
  owners: number[];
  /** Where in its room's rise this piece starts, 0 to 0.4, so walls go up in a wave. */
  offset: number;
}

interface DoorModel {
  group: Group;
  leaf: Mesh;
  owners: number[];
}

export class Scenery {
  readonly root = new Group();
  private readonly walls: InstancedMesh;
  private readonly wallList: WallInstance[];
  /** How far each room has risen, 0 a drawing on the sheet, 1 standing. */
  private readonly rise = new Map<number, { v: number }>();
  private readonly roomGroups = new Map<number, Group>();
  private readonly props: { prop: Prop; object: Object3D }[] = [];
  private readonly doors = new Map<string, DoorModel>();
  private readonly cases = new Map<string, { group: Group; glass: Mesh }>();
  private readonly target: Group;
  private readonly spot: SpotLight;
  private readonly textures: CanvasTexture[] = [];
  private readonly matrix = new Matrix4();

  constructor(private readonly layout: Layout, private readonly onChange: () => void) {
    const { map } = layout;
    for (const r of layout.rooms) this.rise.set(r.id, { v: 0 });

    this.wallList = layout.walls.map((w) => ({ box: w, owners: w.owners, offset: wallOffset(layout, w) }));
    this.walls = new InstancedMesh(unitBox, lambert(COLOURS.wall), this.wallList.length);
    this.walls.castShadow = true;
    this.walls.receiveShadow = true;
    this.root.add(this.walls);

    if (layout.hedges.length) {
      const hedges = new InstancedMesh(unitBox, lambert(COLOURS.plant), layout.hedges.length);
      layout.hedges.forEach((b, i) => hedges.setMatrixAt(i, boxMatrix(b, 1)));
      hedges.castShadow = true;
      this.root.add(hedges);
    }

    const van = vanBoxes(layout.van);
    for (const b of van.rails) this.root.add(boxMesh(b, lambert(COLOURS.van)));
    for (const b of van.wheels) this.root.add(boxMesh(b, lambert(COLOURS.dark)));

    for (const r of layout.rooms) {
      const g = new Group();
      g.scale.y = 0;
      this.roomGroups.set(r.id, g);
      this.root.add(g);
    }
    for (const p of layout.paintings) {
      const frame = framedPainting(paintingFor(p.seed), 0.72, 0.5, this.textures);
      frame.position.set(p.x + (p.facing === 'E' ? 0.005 : 0), SIZE.wallTall * 0.55, p.z + (p.facing === 'S' ? 0.005 : 0));
      if (p.facing === 'E') frame.rotation.y = Math.PI / 2;
      this.roomGroups.get(p.room)?.add(frame);
    }
    for (const prop of layout.props) {
      const object = buildProp(prop);
      this.props.push({ prop, object });
      this.roomGroups.get(prop.room)?.add(object);
    }

    // The target: the generated piece, in its case or on a thief's back.
    this.target = new Group();
    const art = paintingFor(`target:${map.id}`);
    const piece = framedPainting(art, 0.3, 0.22, this.textures);
    piece.position.y = 0.13;
    this.target.add(piece);
    this.root.add(this.target);
    this.spot = new SpotLight(LIGHT.target.colour, LIGHT.target.intensity, LIGHT.target.distance, 0.5, 0.7, 1.6);
    this.root.add(this.spot, this.spot.target);
    this.drawWalls();
  }

  /** Raise rooms that are surveyed; animate only when asked. Returns a promise for the rise. */
  setSurveyed(surveyed: ReadonlySet<number>, animate: boolean): Promise<void> {
    const rising: Promise<void>[] = [];
    for (const [id, r] of this.rise) {
      const want = surveyed.has(id) ? 1 : 0;
      if (r.v === want) continue;
      gsap.killTweensOf(r);
      if (!animate || want === 0) {
        r.v = want;
        continue;
      }
      rising.push(
        new Promise((resolve) => {
          gsap.to(r, { v: 1, duration: TIMING.rise, ease: 'back.out(1.4)', onUpdate: () => this.drawWalls(), onComplete: () => resolve() });
        }),
      );
    }
    this.drawWalls();
    return Promise.all(rising).then(() => undefined);
  }

  /** Finish any rise at once. */
  finishRise(): void {
    for (const r of this.rise.values()) {
      if (gsap.isTweening(r)) {
        gsap.killTweensOf(r);
        r.v = 1;
      }
    }
    this.drawWalls();
  }

  private riseOf(owners: readonly number[]): number {
    if (owners.length === 0) return 1;
    return Math.max(...owners.map((o) => this.rise.get(o)?.v ?? 1));
  }

  private drawWalls(): void {
    this.wallList.forEach((w, i) => {
      const room = this.riseOf(w.owners);
      const v = room >= 1 ? 1 : Math.min(1, Math.max(0, room * 1.4 - w.offset));
      this.walls.setMatrixAt(i, boxMatrix(w.box, v, this.matrix));
    });
    this.walls.instanceMatrix.needsUpdate = true;
    this.walls.computeBoundingSphere();
    for (const [id, g] of this.roomGroups) {
      const v = this.rise.get(id)?.v ?? 1;
      g.scale.y = Math.max(0.0001, v);
      g.visible = v > 0;
    }
    for (const d of this.doors.values()) d.group.scale.y = Math.max(0.0001, this.riseOf(d.owners));
    this.onChange();
  }

  /** Doors, cases, the target and the props from what the crew knows now. */
  update(fixtures: readonly Fixture[], occupied: ReadonlySet<string>, target: { at: Point | null; holder: string | null }, holderBack: Object3D | null): void {
    const { map } = this.layout;
    const seen = new Set<string>();
    for (const f of fixtures) {
      const key = `${f.pos.x},${f.pos.y}`;
      seen.add(key);
      if (f.kind === 'door') {
        const door = this.doors.get(key) ?? this.addDoor(map, f.pos);
        const open = occupied.has(key);
        const leaf = door.leaf;
        leaf.visible = !open;
        leaf.material = lambert(f.locked ? COLOURS.prop : COLOURS.door);
        // A forced door lies broken across its frame.
        leaf.rotation.set(0, 0, 0);
        if (f.forced) leaf.rotation.set(f.pos.x % 2 ? 0.9 : -0.9, 0, 0);
      } else if (f.kind === 'case') {
        const c = this.cases.get(key) ?? this.addCase(f.pos);
        c.glass.visible = !f.open && !f.smashed;
      }
    }
    for (const [key, d] of this.doors) d.group.visible = seen.has(key);
    for (const [key, c] of this.cases) c.group.visible = seen.has(key);
    for (const { prop, object } of this.props) object.visible = !seen.has(`${prop.tile.x},${prop.tile.y}`);

    // The target sits in its case, or rides on the holder's back.
    if (target.at) {
      this.root.add(this.target);
      const inCase = this.cases.has(`${target.at.x},${target.at.y}`);
      this.target.position.set(target.at.x + 0.5, inCase ? FIXTURE.case.plinth : 0, target.at.y + 0.5);
      this.target.rotation.set(0, Math.PI / 4, 0);
      this.target.scale.setScalar(1);
      this.target.visible = true;
    } else if (holderBack) {
      holderBack.add(this.target);
      this.target.position.set(0, -0.15, 0);
      this.target.rotation.set(0, Math.PI, 0);
      this.target.scale.setScalar(1.5);
      this.target.visible = true;
    } else this.target.visible = false;
    this.target.updateMatrixWorld();
    const p = this.target.getWorldPosition(new Vector3());
    this.spot.position.set(p.x + 0.6, 2.6, p.z + 0.6);
    this.spot.target.position.copy(p);
    this.spot.visible = this.target.visible;
    this.onChange();
  }

  private addDoor(map: MuseumMap, at: Point): DoorModel {
    const box = doorLeaf(map, at);
    const d = FIXTURE.door;
    const along = box.axis === 'x';
    // Along the wall: s0..s1. Across it: the face's thickness c0..c1, camera side at c1.
    const [s0, s1] = along ? [box.x0, box.x1] : [box.z0, box.z1];
    const [c0, c1] = along ? [box.z0, box.z1] : [box.x0, box.x1];
    const piece = (a0: number, a1: number, b0: number, b1: number, h: number): Box =>
      along ? { x0: a0, x1: a1, z0: b0, z1: b1, h } : { x0: b0, x1: b1, z0: a0, z1: a1, h };
    const group = new Group();
    // Jambs stand in the wall colour whether the door is open or shut, so an
    // open doorway still reads as a framed opening.
    group.add(boxMesh(piece(s0, s0 + d.jamb, c0, c1, box.h), lambert(COLOURS.wall)));
    group.add(boxMesh(piece(s1 - d.jamb, s1, c0, c1, box.h), lambert(COLOURS.wall)));
    // The leaf, set back from the jambs, under a lintel strip; both hide while the doorway is occupied.
    const pivot = new Group();
    pivot.position.set(along ? (s0 + s1) / 2 : (c0 + c1) / 2 - d.inset / 2, 0, along ? (c0 + c1) / 2 - d.inset / 2 : (s0 + s1) / 2);
    const leafH = box.h > SIZE.wallStub ? box.h - d.lintel : box.h;
    const leaf = boxMesh(piece(s0 + d.jamb, s1 - d.jamb, c0, c1 - d.inset, leafH), lambert(COLOURS.door));
    leaf.position.set(0, 0, 0);
    pivot.add(leaf);
    if (box.h > SIZE.wallStub) {
      const lintel = boxMesh(piece(s0 + d.jamb, s1 - d.jamb, c0, c1, d.lintel), lambert(COLOURS.wall), leafH);
      lintel.position.set(0, leafH, 0);
      leaf.add(lintel);
      lintel.scale.set(1 / leaf.scale.x * lintel.scale.x, 1 / leaf.scale.y * lintel.scale.y, 1 / leaf.scale.z * lintel.scale.z);
      lintel.position.set(0, 1, along ? d.inset / 2 / leaf.scale.z : 0);
      if (!along) lintel.position.x = d.inset / 2 / leaf.scale.x;
      // A brass handle on the side the camera sees, at hand height.
      const handle = new Mesh(unitBox, lambert(COLOURS.brass));
      const hs = d.handle;
      handle.scale.set(hs / leaf.scale.x, hs / leaf.scale.y, hs / leaf.scale.z);
      const hand = SIZE.person * 0.55 / leafH;
      const edge = 0.3, out = 0.5 + hs / 2 / (along ? leaf.scale.z : leaf.scale.x);
      handle.position.set(along ? edge : out, hand, along ? out : edge);
      leaf.add(handle);
    }
    group.add(pivot);
    this.root.add(group);
    const door = { group, leaf, owners: box.owners };
    this.doors.set(`${at.x},${at.y}`, door);
    group.scale.y = Math.max(0.0001, this.riseOf(door.owners));
    return door;
  }

  private addCase(at: Point): { group: Group; glass: Mesh } {
    const { body, posts } = caseBoxes(at);
    const c = FIXTURE.case;
    const group = new Group();
    group.add(boxMesh({ ...body, h: c.plinth }, lambert(COLOURS.wall)));
    const glass = boxMesh({ ...body, h: c.glass }, glassMaterial, c.plinth);
    glass.castShadow = false;
    group.add(glass);
    for (const p of posts) group.add(boxMesh(p, lambert(COLOURS.brass)));
    // Ropes between the posts on the two sides facing the camera.
    const [nw, ne, sw, se] = posts as [Box, Box, Box, Box];
    const ropeY = c.post * 0.85;
    for (const [a, b] of [[sw, se], [ne, se]] as const) {
      const ax = (a.x0 + a.x1) / 2, az = (a.z0 + a.z1) / 2, bx = (b.x0 + b.x1) / 2, bz = (b.z0 + b.z1) / 2;
      group.add(boxMesh({ x0: Math.min(ax, bx) - 0.01, x1: Math.max(ax, bx) + 0.01, z0: Math.min(az, bz) - 0.01, z1: Math.max(az, bz) + 0.01, h: 0.02 }, lambert(COLOURS.velvet), ropeY));
    }
    void nw;
    this.root.add(group);
    const model = { group, glass };
    this.cases.set(`${at.x},${at.y}`, model);
    return model;
  }

  dispose(): void {
    gsap.killTweensOf([...this.rise.values()]);
    for (const t of this.textures) t.dispose();
    this.walls.dispose();
    this.root.traverse((o) => {
      if (o instanceof Mesh && o.geometry !== unitBox && !Object.values(propGeo).flat().includes(o.geometry)) o.geometry.dispose();
      if (o instanceof Mesh && o.material instanceof MeshBasicMaterial) o.material.dispose();
    });
    this.spot.dispose();
  }
}

function boxMatrix(b: Box, rise: number, out = new Matrix4()): Matrix4 {
  return out.compose(
    new Vector3((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2),
    new Quaternion(),
    new Vector3(b.x1 - b.x0, Math.max(0.0001, b.h * rise), b.z1 - b.z0),
  );
}

/** Walls nearer a room's north-west corner rise first. */
function wallOffset(layout: Layout, w: { x0: number; z0: number; owners: number[] }): number {
  const room = layout.rooms[w.owners[0] ?? -1];
  if (!room) return 0;
  const span = room.x1 - room.x0 + room.y1 - room.y0 + 2;
  const along = Math.max(0, Math.min(span, w.x0 - room.x0 + w.z0 - room.y0 + 1));
  return (along / span) * 0.4;
}

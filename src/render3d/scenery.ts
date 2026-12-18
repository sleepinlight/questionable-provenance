// The paper model standing on the sheet: walls, hedges, the van, the
// fixtures (each drawn by its own file in fixtures/), the target, the prop kit
// and the paintings. Built once per
// museum from the layout; rooms rise from the sheet when first surveyed.
// Geometry and materials are shared: every wall face is one
// instanced mesh, and props reuse one geometry per shape.

import gsap from 'gsap';
import {
  CanvasTexture, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, InstancedMesh, Matrix4,
  Mesh, MeshBasicMaterial, Object3D, OctahedronGeometry, PlaneGeometry, Quaternion, SpotLight,
  SRGBColorSpace, TorusGeometry, Vector3,
} from 'three';
import { drawArtwork, makeArtwork, type Artwork } from '../art/index.ts';
import type { Fixture, Point } from '../sim/index.ts';
import { propBox, vanBoxes, type Box, type Layout, type Prop } from './layout.ts';
import { COLOURS, LIGHT, SIZE, TIMING } from './theme.ts';
import { lookOf, type FixtureModel } from './fixtures/index.ts';
import { boxMesh, lambert, unitBox } from './mesh.ts';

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

export class Scenery {
  readonly root = new Group();
  private readonly walls: InstancedMesh;
  private readonly wallList: WallInstance[];
  /** How far each room has risen, 0 a drawing on the sheet, 1 standing. */
  private readonly rise = new Map<number, { v: number }>();
  private readonly roomGroups = new Map<number, Group>();
  private readonly props: { prop: Prop; object: Object3D }[] = [];
  /** Fixture models by tile, built from fixtures/ the first time the crew knows of each. */
  private readonly fixtures = new Map<string, FixtureModel>();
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
    for (const f of this.fixtures.values()) f.object.scale.y = Math.max(0.0001, this.riseOf(f.owners));
    this.onChange();
  }

  /** Fixtures, the target and the props from what the crew knows now. */
  update(fixtures: readonly Fixture[], occupied: ReadonlySet<string>, target: { at: Point | null; holder: string | null }, holderBack: Object3D | null): void {
    const seen = new Set<string>();
    for (const f of fixtures) {
      const key = `${f.pos.x},${f.pos.y}`;
      seen.add(key);
      let model = this.fixtures.get(key);
      if (!model) {
        // A kind with no look in fixtures/ shows only on the sheet.
        model = lookOf(f.kind)?.build(f, this.layout);
        if (!model) continue;
        this.fixtures.set(key, model);
        this.root.add(model.object);
        model.object.scale.y = Math.max(0.0001, this.riseOf(model.owners));
      }
      model.update(f, occupied.has(key));
    }
    for (const [key, f] of this.fixtures) f.object.visible = seen.has(key);
    for (const { prop, object } of this.props) object.visible = !seen.has(`${prop.tile.x},${prop.tile.y}`);

    // The target sits in its case, or rides on the holder's back.
    if (target.at) {
      this.root.add(this.target);
      const under = this.fixtures.get(`${target.at.x},${target.at.y}`);
      this.target.position.set(target.at.x + 0.5, under?.holds ?? 0, target.at.y + 0.5);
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

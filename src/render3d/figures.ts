// The people on the board (SPEC.md 8, with Andy's "middle ground" for the
// board): rounded limbs and heads, flat shading, a face painted on as a small
// canvas texture, no ink outline. This is the only file that knows how a
// figure is made; the rest of the view uses the Figure interface, so the
// style can be swapped here. Every shape and colour comes from the
// per-character looks in theme.ts.
//
// A figure is six meshes: the rigid body (torso, head, hair, hat and prop
// merged into one, coloured per vertex), the face, two legs and two arms that
// swing in a stride. Every body shares one material, each look's geometry is
// built once, and each face texture is drawn once.

import {
  BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, Color, CylinderGeometry, Euler, Group, Matrix4, Mesh,
  MeshLambertMaterial, Object3D, Quaternion, SphereGeometry, SpotLight, SRGBColorSpace, TorusGeometry, Vector3, BoxGeometry,
  AdditiveBlending, CircleGeometry, MeshBasicMaterial,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Dir } from '../sim/index.ts';
import { COLOURS, DEFAULT_STAFF, DEFAULT_THIEF, GUARDS, LIGHT, SIZE, STAFF, THIEVES, type FaceLook, type FigureLook } from './theme.ts';

export interface Figure {
  /** Add this to the scene and move it; it stands on its origin and faces +z when turned 0. */
  readonly root: Object3D;
  /** Where carried loot hangs, on the figure's back. */
  readonly back: Object3D;
  /** Set the stride: phase in radians, amount 0 standing to 1 mid-walk. */
  pose(phase: number, amount: number): void;
  /** A subdued guard lies down. */
  lie(down: boolean): void;
  /** An arrested thief puts their hands up: 0 arms down, 1 arms raised. */
  handsUp(amount: number): void;
  /** Free the figure's own lights. Shared geometry, materials and textures stay. */
  dispose(): void;
}

/** Rotation about y that turns a figure facing +z to face a direction. */
export const FACING: Record<Dir, number> = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 };

/** Figure units: built about 1.2 tall, then scaled to SIZE.person. */
const SCALE = SIZE.person / 1.2;
const HEAD_R = 0.16;

/** Heights on a figure, from its leg length: feet at 0. */
function frame(look: FigureLook) {
  const hip = look.legLength + 0.02;
  return { hip, torso: hip + 0.21, shoulder: hip + 0.38, neck: hip + 0.45, head: hip + 0.6 };
}

const bodyMaterial = new MeshLambertMaterial({ vertexColors: true, flatShading: true });

type V3 = [number, number, number];

function part(geo: BufferGeometry, colour: string, at: V3, rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]): BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  geo.dispose();
  g.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...rot)), new Vector3(...scale)));
  const c = new Color(colour);
  const n = g.getAttribute('position').count;
  const colours = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colours.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new BufferAttribute(colours, 3));
  g.deleteAttribute('uv');
  return g;
}

function merge(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts);
  if (!g) throw new Error('figure parts did not merge');
  for (const p of parts) p.dispose();
  return g;
}

const sphere = (r: number, w = 10, h = 8, phi0 = 0, phiL = Math.PI * 2, th0 = 0, thL = Math.PI) => new SphereGeometry(r, w, h, phi0, phiL, th0, thL);
const cyl = (rt: number, rb: number, h: number, seg = 10) => new CylinderGeometry(rt, rb, h, seg);
const capsule = (r: number, len: number) => new CapsuleGeometry(r, len, 3, 8);
const box = (w: number, h: number, d: number) => new BoxGeometry(w, h, d);
const torus = (r: number, tube: number) => new TorusGeometry(r, tube, 5, 14);

function hair(look: FigureLook): BufferGeometry[] {
  const c = look.hair;
  const y = frame(look).head;
  const [hw, hh] = look.head;
  const r = HEAD_R + 0.012;
  const cap = () => part(sphere(r, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.36), c, [0, y + 0.005, -0.012], [0, 0, 0], [hw, hh, hw]);
  switch (look.hairStyle) {
    case 'crop':
      return [cap()];
    case 'bun':
      return [cap(), part(sphere(0.075, 8, 6), c, [0, y + 0.12, -0.11])];
    case 'ponytail':
      return [cap(), part(capsule(0.045, 0.16), c, [0, y - 0.02, -0.19], [0.45, 0, 0])];
    case 'curls':
      // Curls round the face, under a hood when there is one.
      return [cap(), ...[-1, 1].flatMap((side) => [0, 1].map((i) => part(sphere(0.05, 6, 5), c, [side * (HEAD_R * hw + 0.005), y - 0.02 - i * 0.07, -0.02 - i * 0.02])))];
    case 'bob':
      // A cap plus a shell over the back and sides down to the jaw.
      return [cap(), part(sphere(r + 0.006, 10, 6, Math.PI * 0.75, Math.PI * 1.5, 0, Math.PI * 0.62), c, [0, y, -0.005], [0, 0, 0], [hw, hh, hw])];
    case 'bald':
      return [];
  }
}

function props(look: FigureLook): BufferGeometry[] {
  const { dark, wall: pale, canvas, metal, beret, rope, clipboard } = COLOURS;
  const f = frame(look);
  const top = f.head + HEAD_R * look.head[1] - 0.03;
  const chest = f.torso + 0.08;
  switch (look.prop) {
    case 'duffel':
      // A beanie and the duffel bag on her back.
      return [
        part(sphere(HEAD_R + 0.02, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.45), dark, [0, f.head + 0.02, 0], [0, 0, 0], [look.head[0], look.head[1], look.head[0]]),
        part(capsule(0.1, 0.22), canvas, [0, f.torso - 0.02, -0.2], [0, 0, Math.PI / 2]),
        part(box(0.035, 0.3, 0.03), dark, [0.12, f.torso + 0.08, -0.1], [0.4, 0, 0]),
      ];
    case 'stethoscope':
      // A flat cap and a stethoscope for listening to locks.
      return [
        part(cyl(0.165, 0.17, 0.05, 12), dark, [0, top, 0]),
        part(box(0.2, 0.025, 0.12), dark, [0, top - 0.015, 0.15]),
        part(torus(0.07, 0.012), metal, [0, chest + 0.06, 0.1], [0.3, 0, 0]),
        part(sphere(0.03, 6, 5), metal, [0, chest - 0.03, 0.115]),
      ];
    case 'beret':
      // A beret and a poster tube across the back.
      return [
        part(sphere(0.18, 10, 6), beret, [0.03, top + 0.02, 0], [0, 0, 0.12], [1.12, 0.34, 1.12]),
        part(cyl(0.05, 0.05, 0.6, 8), pale, [0, f.torso + 0.07, -0.16], [0, 0, 0.6]),
        part(cyl(0.052, 0.052, 0.06, 8), beret, [0.17, f.torso + 0.31, -0.16], [0, 0, 0.6]),
      ];
    case 'laptop':
      // A hood down the back and a laptop held in front.
      return [
        part(sphere(HEAD_R + 0.03, 10, 6, Math.PI * 0.75, Math.PI * 1.5, 0, Math.PI * 0.7), look.body, [0, f.head, -0.01], [0, 0, 0], [look.head[0], look.head[1], look.head[0]]),
        part(box(0.3, 0.2, 0.03), dark, [0, chest - 0.06, 0.14], [-0.2, 0, 0]),
        part(box(0.26, 0.16, 0.01), '#13324f', [0, chest - 0.06, 0.158], [-0.2, 0, 0]),
      ];
    case 'rope':
      // A headband and a coil of rope across the body.
      return [
        part(cyl(HEAD_R * look.head[0] + 0.012, HEAD_R * look.head[0] + 0.012, 0.035, 12), pale, [0, f.head + 0.07, 0]),
        part(torus(0.15, 0.022), rope, [0.02, f.torso + 0.05, 0.02], [0.3, 0.5, -0.6]),
      ];
    case 'lanyard':
      // A tie, a staff badge and a clipboard.
      return [
        part(box(0.05, 0.22, 0.02), dark, [0, f.torso + 0.06, 0.105]),
        part(box(0.07, 0.09, 0.01), pale, [0.08, f.torso + 0.02, 0.108]),
        part(box(0.16, 0.2, 0.02), clipboard, [-(look.shoulders / 2 + 0.08), f.torso - 0.12, 0.05]),
      ];
    case 'torch':
      return [
        part(cyl(0.165, 0.165, 0.08, 12), dark, [0, top + 0.01, 0]),
        part(box(0.2, 0.025, 0.12), dark, [0, top - 0.025, 0.16]),
        part(cyl(look.hips / 2 + 0.01, look.hips / 2 + 0.01, 0.05, 8), dark, [0, f.hip + 0.03, 0], [0, 0, 0], [1, 1, 0.6]),
      ];
    case 'mop':
      // A mop held upright in front, taller than she is, so it reads from every facing; its head on the floor ahead.
      return [
        part(cyl(0.022, 0.022, 1.3, 6), COLOURS.mopHandle, [-0.1, 0.62, 0.24], [0.12, 0, 0]),
        part(cyl(0.09, 0.15, 0.1, 8), pale, [-0.1, 0.05, 0.32]),
      ];
    case 'toolbox':
      // A tool belt and a toolbox in the left hand.
      return [
        part(cyl(look.hips / 2 + 0.01, look.hips / 2 + 0.01, 0.05, 8), dark, [0, f.hip + 0.03, 0], [0, 0, 0], [1, 1, 0.6]),
        part(box(0.24, 0.12, 0.11), COLOURS.toolbox, [look.shoulders / 2 + 0.08, f.hip - 0.24, 0.02]),
        part(box(0.12, 0.03, 0.02), dark, [look.shoulders / 2 + 0.08, f.hip - 0.165, 0.02]),
      ];
    case 'none':
      return [];
  }
}

function bodyGeometry(look: FigureLook): BufferGeometry {
  const f = frame(look);
  const [hw, hh] = look.head;
  return merge([
    part(cyl(look.shoulders / 2, look.hips / 2, 0.42, 8), look.body, [0, f.torso, 0], [0, Math.PI / 8, 0], [1, 1, 0.55]),
    // Rounded shoulders.
    part(sphere(0.06, 6, 4), look.body, [look.shoulders / 2 - 0.02, f.shoulder + 0.02, 0]),
    part(sphere(0.06, 6, 4), look.body, [-look.shoulders / 2 + 0.02, f.shoulder + 0.02, 0]),
    part(cyl(0.05, 0.055, 0.1, 6), look.skin, [0, f.neck, 0]),
    part(sphere(HEAD_R, 12, 9), look.skin, [0, f.head, 0], [0, 0, 0], [hw, hh, hw]),
    ...hair(look),
    ...props(look),
    ...(look.scarf ? [part(torus(0.07, 0.03), look.scarf, [0, f.neck - 0.02, 0], [Math.PI / 2, 0, 0]), part(box(0.05, 0.16, 0.025), look.scarf, [0.04, f.torso + 0.12, 0.11], [0, 0, 0.15])] : []),
  ]);
}

function limbGeometry(colour: string, hand: string | null, r: number, length: number, torch: boolean): BufferGeometry {
  // A limb hangs from its pivot at the origin and is length long in all.
  const len = Math.max(0.01, length - 2 * r);
  const parts = [part(capsule(r, len), colour, [0, -length / 2, 0])];
  if (hand) parts.push(part(sphere(0.052, 6, 5), hand, [0, -length - 0.01, 0]));
  if (torch) parts.push(part(cyl(0.035, 0.05, 0.18, 8), COLOURS.wall, [0, -length - 0.02, 0.03]));
  return merge(parts);
}

/** The face, painted in Canvas 2D: eyes, brows, mouth, extras, and the eye mask for thieves. */
function drawFace(look: FigureLook): HTMLCanvasElement {
  const W = 128, H = 80;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  const { faceInk, eyeWhite, dark, freckle, lips, metal } = COLOURS;
  const f = look.face;
  const has = (e: FaceLook['extras'][number]) => f.extras.includes(e);
  const eyeY = 34, eyeX = [46, 82] as const;
  g.lineCap = 'round';

  if (has('freckles')) {
    g.fillStyle = freckle;
    for (const [x, y] of [[36, 50], [42, 54], [32, 55], [86, 50], [92, 54], [96, 49]] as const) { g.beginPath(); g.arc(x, y, 1.8, 0, Math.PI * 2); g.fill(); }
  }
  if (has('stubble')) {
    g.fillStyle = faceInk;
    g.globalAlpha = 0.3;
    for (let i = 0; i < 80; i++) {
      const a = (i * 2.399) % Math.PI, d = 0.5 + ((i * 37) % 50) / 100;
      g.fillRect(64 + Math.cos(a) * 30 * d, 60 + Math.sin(a) * 14 * d, 1.6, 1.6);
    }
    g.globalAlpha = 1;
  }

  if (look.mask) {
    // The caper mask: a dark band with holes for the eyes.
    g.fillStyle = dark;
    g.beginPath();
    g.roundRect(22, eyeY - 12, 84, 22, 10);
    g.fill();
  }
  for (const x of eyeX) {
    const wide = f.eyes === 'wide' ? 1.2 : 1;
    g.fillStyle = eyeWhite;
    g.beginPath(); g.ellipse(x, eyeY, 8 * wide, (f.eyes === 'sleepy' ? 4.5 : 6) * wide, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = f.iris ?? faceInk;
    g.beginPath(); g.arc(x + 1, eyeY + 0.5, f.eyes === 'dot' ? 3.2 : 4, 0, Math.PI * 2); g.fill();
    if (f.iris) { g.fillStyle = faceInk; g.beginPath(); g.arc(x + 1, eyeY + 0.5, 1.8, 0, Math.PI * 2); g.fill(); }
    if (f.eyes === 'sleepy') {
      // A heavy upper lid.
      g.fillStyle = look.mask ? dark : look.skin;
      g.fillRect(x - 9, eyeY - 7, 18, 5);
    }
    if (has('lashes')) {
      g.strokeStyle = faceInk; g.lineWidth = 2.2;
      const side = x < 64 ? -1 : 1;
      g.beginPath(); g.moveTo(x + side * 8, eyeY - 2); g.lineTo(x + side * 13, eyeY - 6); g.stroke();
    }
    if (has('glasses')) {
      g.strokeStyle = metal; g.lineWidth = 2.5;
      g.beginPath(); g.arc(x, eyeY, 12, 0, Math.PI * 2); g.stroke();
    }
  }
  if (has('glasses')) {
    g.beginPath(); g.moveTo(eyeX[0] + 12, eyeY - 1); g.lineTo(eyeX[1] - 12, eyeY - 1); g.stroke();
  }
  if (f.brows !== 'none') {
    g.strokeStyle = look.hair; g.lineWidth = f.brows === 'heavy' ? 5 : 3;
    for (const x of eyeX) {
      const side = x < 64 ? -1 : 1;
      g.beginPath();
      if (f.brows === 'arched') { g.moveTo(x - 9, eyeY - 13); g.quadraticCurveTo(x, eyeY - 20, x + 9, eyeY - 14); }
      else { g.moveTo(x - 9, eyeY - 15 - (f.brows === 'heavy' ? side * 1.5 : 0)); g.lineTo(x + 9, eyeY - 15 + (f.brows === 'heavy' ? side * 1.5 : 0)); }
      g.stroke();
    }
  }
  if (has('beard')) {
    // A full beard round the jaw, leaving the mouth.
    g.fillStyle = f.moustache ?? look.hair;
    g.beginPath(); g.ellipse(64, 64, 40, 18, 0, 0, Math.PI); g.ellipse(64, 56, 14, 4, 0, 0, Math.PI * 2); g.fill();
  }
  if (has('goatee')) {
    g.fillStyle = f.moustache ?? look.hair;
    g.beginPath(); g.ellipse(64, 74, 7, 6, 0, 0, Math.PI * 2); g.ellipse(64, 56, 11, 3, 0, 0, Math.PI * 2); g.fill();
  }
  if (has('moustache')) {
    g.fillStyle = f.moustache ?? look.hair;
    g.beginPath(); g.ellipse(56, 55, 10, 4, -0.2, 0, Math.PI * 2); g.ellipse(72, 55, 10, 4, 0.2, 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = faceInk; g.fillStyle = faceInk; g.lineWidth = 3;
  const mouthY = 63;
  g.beginPath();
  switch (f.mouth) {
    case 'line': g.moveTo(56, mouthY); g.lineTo(72, mouthY); g.stroke(); break;
    case 'smile': g.moveTo(53, mouthY - 3); g.quadraticCurveTo(64, mouthY + 6, 75, mouthY - 3); g.stroke(); break;
    case 'smirk': g.moveTo(55, mouthY + 1); g.quadraticCurveTo(66, mouthY + 2, 75, mouthY - 4); g.stroke(); break;
    case 'open': g.fillStyle = eyeWhite; g.moveTo(54, mouthY - 3); g.quadraticCurveTo(64, mouthY + 10, 74, mouthY - 3); g.closePath(); g.fill(); break;
    case 'lips': g.fillStyle = lips; g.ellipse(64, mouthY, 9, 4.5, 0, 0, Math.PI * 2); g.fill(); break;
  }
  return canvas;
}

interface Kit {
  body: BufferGeometry;
  face: { geometry: BufferGeometry; material: MeshLambertMaterial };
  leg: BufferGeometry;
  armL: BufferGeometry;
  armR: BufferGeometry;
  look: FigureLook;
}

const kits = new Map<string, Kit>();

function kitFor(key: string, look: FigureLook): Kit {
  let kit = kits.get(key);
  if (kit) return kit;
  const texture = new CanvasTexture(drawFace(look));
  texture.colorSpace = SRGBColorSpace;
  // The front of the head, slightly proud of it: u runs across the face from
  // the figure's right to its left, v from the brow to the chin.
  const face = new SphereGeometry(HEAD_R + 0.004, 12, 8, Math.PI * 0.5 - Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.26, Math.PI * 0.5);
  face.scale(look.head[0], look.head[1], look.head[0]);
  face.translate(0, frame(look).head, 0);
  const arm = (torch: boolean) => limbGeometry(look.body, look.skin, 0.05, 0.38, torch);
  kit = {
    body: bodyGeometry(look),
    face: { geometry: face, material: new MeshLambertMaterial({ map: texture, transparent: true, flatShading: true }) },
    leg: limbGeometry(look.trousers, null, 0.065, look.legLength, false),
    armL: arm(false),
    armR: arm(look.prop === 'torch'),
    look,
  };
  kits.set(key, kit);
  return kit;
}

// The torch's glow on the floor: a flat fan from the hand, brightest just
// ahead of it and fading to nothing at its tip and sides. Every guard shares
// one geometry and one material.
let beamGeo: BufferGeometry | null = null;
let beamMat: MeshBasicMaterial | null = null;

function beamGeometry(): BufferGeometry {
  if (beamGeo) return beamGeo;
  const { reach, spread } = LIGHT.torch;
  // A circle's sector in xy, centred on -y, laid flat so -y points along +z.
  beamGeo = new CircleGeometry(reach, 24, -Math.PI / 2 - spread, spread * 2);
  beamGeo.rotateX(-Math.PI / 2);
  return beamGeo;
}

function beamMaterial(): MeshBasicMaterial {
  if (beamMat) return beamMat;
  const { spread, colour, beam } = LIGHT.torch;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  const img = g.createImageData(size, size);
  const smooth = (a: number, b: number, v: number) => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      // CircleGeometry maps the circle onto the unit square; the canvas is
      // drawn with y down and flipped on upload, so the beam is the bottom half.
      const x = (px + 0.5) / size - 0.5, y = 0.5 - (py + 0.5) / size;
      const r = Math.hypot(x, y) * 2;
      const off = Math.abs(Math.atan2(x, -y));
      const a = smooth(0, 0.18, r) * (1 - smooth(0.25, 1, r)) * (1 - smooth(spread * 0.35, spread, off));
      const i = (py * size + px) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(255 * a);
    }
  }
  g.putImageData(img, 0, 0);
  const map = new CanvasTexture(canvas);
  beamMat = new MeshBasicMaterial({
    map, color: colour, opacity: beam, transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  return beamMat;
}

function build(kit: Kit): Figure {
  const { look } = kit;
  const root = new Group();
  const figure = new Group();
  figure.scale.setScalar(SCALE * look.height);
  root.add(figure);
  const mesh = (geo: BufferGeometry, parent: Object3D, material = bodyMaterial) => {
    const m = new Mesh(geo, material);
    m.castShadow = material === bodyMaterial;
    parent.add(m);
    return m;
  };
  mesh(kit.body, figure);
  mesh(kit.face.geometry, figure, kit.face.material);
  const pivot = (x: number, y: number) => {
    const p = new Group();
    p.position.set(x, y, 0);
    figure.add(p);
    return p;
  };
  const legX = Math.min(0.09, look.hips / 2 - 0.06);
  const armX = look.shoulders / 2 + 0.04;
  const f = frame(look);
  const legL = pivot(-legX, f.hip), legR = pivot(legX, f.hip);
  const armL = pivot(-armX, f.shoulder), armR = pivot(armX, f.shoulder);
  mesh(kit.leg, legL); mesh(kit.leg, legR);
  mesh(kit.armL, armL); mesh(kit.armR, armR);
  armL.rotation.z = -0.1;
  armR.rotation.z = 0.1;
  const back = new Group();
  back.position.set(0, f.torso + 0.05, -0.24);
  figure.add(back);

  const torch = look.prop === 'torch';
  let light: SpotLight | null = null;
  let beam: Mesh | null = null;
  if (torch) {
    armR.rotation.x = -1.15;
    // The torch lights the floor ahead of the guard, not the guard.
    const t = LIGHT.torch;
    light = new SpotLight(t.colour, t.intensity, t.distance, t.angle, t.penumbra, t.decay);
    light.position.set(0, t.height, t.hand);
    light.target.position.set(0, 0, t.ahead);
    root.add(light, light.target);
    beam = new Mesh(beamGeometry(), beamMaterial());
    beam.position.set(0, 0.03, t.hand);
    beam.renderOrder = 2;
    root.add(beam);
  }

  return {
    root,
    back,
    pose(phase, amount) {
      const s = Math.sin(phase) * look.stride * amount;
      legL.rotation.x = s;
      legR.rotation.x = -s;
      armL.rotation.x = -s * 0.9;
      if (!torch) armR.rotation.x = s * 0.9;
      figure.position.y = Math.abs(Math.cos(phase)) * 0.02 * amount;
    },
    lie(down) {
      figure.rotation.x = down ? -Math.PI / 2 : 0;
      figure.position.z = down ? -0.42 * SCALE : 0;
      figure.position.y = down ? 0.1 * SCALE : 0;
      if (light) light.visible = !down;
      if (beam) beam.visible = !down;
    },
    handsUp(amount) {
      // Swing both arms forward and up past the head, a little apart.
      armL.rotation.set(-2.8 * amount, 0, -0.1 - 0.35 * amount);
      armR.rotation.set(-2.8 * amount, 0, 0.1 + 0.35 * amount);
    },
    dispose() {
      light?.dispose();
    },
  };
}

export function thiefFigure(kind: string): Figure {
  return build(kitFor(`thief:${kind}`, THIEVES[kind] ?? DEFAULT_THIEF));
}

/** Night staff look by their kind (cleaner, maintenance), never like a guard or a thief. */
export function staffFigure(kind: string): Figure {
  return build(kitFor(`staff:${kind}`, STAFF[kind] ?? DEFAULT_STAFF));
}

/** Each guard keeps one look, picked from its id. */
export function guardFigure(id: string): Figure {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const i = h % GUARDS.length;
  return build(kitFor(`guard:${i}`, GUARDS[i] as FigureLook));
}

// Every visual choice of the 3D view in one place: colours, sizes, lights and
// timings. Change the look here; no other file in src/render3d holds a colour
// or a dimension.
//
// The page and ink colours are shared with the rest of the interface, so they
// are read from src/ui (SHEET_NAVY) and from the CSS variables in
// src/ui/style.css at runtime instead of being repeated here.

import { SHEET_NAVY } from '../ui/index.ts';

/** Colours shared with the HTML interface. Read once when a view is created. */
export interface SharedColours {
  /** The navy blueprint sheet. */
  paper: string;
  /** The page around the sheet. */
  page: string;
  /** Off-white linework, labels and the paper model. */
  ink: string;
}

export function sharedColours(root: Element = document.documentElement): SharedColours {
  const css = getComputedStyle(root);
  const read = (name: string): string => {
    const value = css.getPropertyValue(name).trim();
    if (!value) throw new Error(`CSS variable ${name} is missing; load src/ui/style.css`);
    return value;
  };
  return { paper: SHEET_NAVY, page: read('--page'), ink: read('--ink') };
}

/** Colours used only by the 3D view. */
export const COLOURS = {
  /** Rooms the crew has surveyed, drawn lighter than the sheet. */
  surveyed: '#1d3a6b',
  /** The crew's handwritten notes, watched tiles and warnings (SPEC.md 8). */
  note: '#f5a524',
  /** Red is only for lasers and the alarm. */
  alarm: '#ff4b4b',
  /** The paper model: walls, doors and stone. */
  wall: '#e9e4d8',
  /** Props and furniture. */
  prop: '#34507f',
  /** Dark details: frames, wheels, hair, caps. */
  dark: '#1a2238',
  plant: '#2f7a66',
  brass: '#c9a24a',
  /** The velvet rope round the display case. */
  velvet: '#9c2f3f',
  glass: '#bfe6ff',
  lamp: '#ffe2a8',
  /** The van's stripe. */
  van: '#f3b83d',
  /** Canvas bags and the Muscle's duffel. */
  canvas: '#c9b79a',
  /** Painted faces: lines and pupils, the whites of the eyes, lipstick, glasses. */
  faceInk: '#1d1612',
  eyeWhite: '#f6f1e6',
  freckle: '#7a4a2e',
  lips: '#c8382c',
  metal: '#c9ccd2',
  /** The Forger's beret and the end of the poster tube. */
  beret: '#6b2430',
  /** The Acrobat's climbing rope and the Grifter's clipboard. */
  rope: '#d8c28a',
  clipboard: '#b08a5a',
  /** Hover and selection marks on the board. */
  overlay: '#ffffff',
} as const;

/**
 * How a face is painted on a figure's head: a small canvas texture. Thieves
 * wear the caper-style eye mask over it.
 */
export interface FaceLook {
  eyes: 'dot' | 'wide' | 'sleepy';
  /** Iris colour; dark when absent. */
  iris?: string;
  brows: 'flat' | 'arched' | 'heavy' | 'none';
  mouth: 'line' | 'smile' | 'smirk' | 'open' | 'lips';
  extras: readonly ('moustache' | 'stubble' | 'freckles' | 'lashes' | 'glasses')[];
  /** Moustache colour when it differs from the hair. */
  moustache?: string;
}

/**
 * How one character looks (SPEC.md 8, with Andy's "middle ground" for the
 * board: rounded limbs and heads, flat shading, a painted face). Faces,
 * hair, genders and props follow the crew portraits mockup from the artwork
 * thread; they are proposals, so change them here. Body shapes are in figure
 * units, where a figure is about 1.2 tall before it is scaled to SIZE.person.
 */
export interface FigureLook {
  /** Clothing: torso and arms. */
  body: string;
  trousers: string;
  skin: string;
  hair: string;
  hairStyle: 'crop' | 'bun' | 'ponytail' | 'bob' | 'braid' | 'bald';
  /** Head width and height, times a round head. */
  head: readonly [number, number];
  /** Torso width at the shoulders and at the hips. */
  shoulders: number;
  hips: number;
  /** Leg length in figure units, about 0.42 for most. */
  legLength: number;
  height: number;
  /** How far the legs swing in a stride, in radians. */
  stride: number;
  face: FaceLook;
  /** The prop (and hat) that identifies a thief, or a guard's torch and cap. */
  prop: 'duffel' | 'stethoscope' | 'beret' | 'laptop' | 'rope' | 'lanyard' | 'torch' | 'none';
  /** Thieves wear the eye mask. */
  mask: boolean;
}

const thief = (look: Omit<FigureLook, 'mask'>): FigureLook => ({ ...look, mask: true });

export const THIEVES: Record<string, FigureLook> = {
  muscle: thief({
    body: '#ff6f5c', trousers: '#33384a', skin: '#c98e64', hair: '#2b211c', hairStyle: 'braid', head: [0.96, 1.02],
    shoulders: 0.46, hips: 0.36, legLength: 0.38, height: 1.04, stride: 0.35,
    face: { eyes: 'dot', brows: 'heavy', mouth: 'smirk', extras: ['lashes'] }, prop: 'duffel',
  }),
  safecracker: thief({
    body: '#a98bff', trousers: '#2d2a38', skin: '#f1caa5', hair: '#9a9aa2', hairStyle: 'crop', head: [0.84, 1.1],
    shoulders: 0.33, hips: 0.3, legLength: 0.42, height: 1, stride: 0.45,
    face: { eyes: 'sleepy', brows: 'flat', mouth: 'line', extras: ['moustache'], moustache: '#c4c4cc' }, prop: 'stethoscope',
  }),
  forger: thief({
    body: '#f3b83d', trousers: '#2c3140', skin: '#e8b98f', hair: '#5a2e1e', hairStyle: 'bob', head: [0.9, 0.98],
    shoulders: 0.29, hips: 0.33, legLength: 0.42, height: 0.97, stride: 0.45,
    face: { eyes: 'wide', iris: '#3a7d44', brows: 'arched', mouth: 'lips', extras: ['lashes'] }, prop: 'beret',
  }),
  hacker: thief({
    body: '#5b9dff', trousers: '#262b36', skin: '#8d5a3b', hair: '#15120f', hairStyle: 'crop', head: [0.98, 1],
    shoulders: 0.34, hips: 0.33, legLength: 0.4, height: 1, stride: 0.45,
    face: { eyes: 'dot', brows: 'flat', mouth: 'line', extras: ['glasses'] }, prop: 'laptop',
  }),
  acrobat: thief({
    body: '#3cc9b6', trousers: '#1f8f82', skin: '#d9a27a', hair: '#1f1a16', hairStyle: 'ponytail', head: [0.86, 1],
    shoulders: 0.26, hips: 0.27, legLength: 0.48, height: 1, stride: 0.6,
    face: { eyes: 'wide', brows: 'arched', mouth: 'open', extras: ['freckles', 'lashes'] }, prop: 'rope',
  }),
  grifter: thief({
    body: '#e98fc0', trousers: '#2b2f3c', skin: '#a8714a', hair: '#2a1d15', hairStyle: 'crop', head: [0.92, 1.06],
    shoulders: 0.34, hips: 0.31, legLength: 0.42, height: 1.02, stride: 0.45,
    face: { eyes: 'sleepy', brows: 'arched', mouth: 'smirk', extras: ['moustache', 'stubble'] }, prop: 'lanyard',
  }),
};
/** A thief kind with no entry above. */
export const DEFAULT_THIEF: FigureLook = thief({
  body: '#cccccc', trousers: '#2b2f3c', skin: '#d9a27e', hair: '#3b2a20', hairStyle: 'crop', head: [0.92, 1],
  shoulders: 0.32, hips: 0.3, legLength: 0.42, height: 1, stride: 0.45,
  face: { eyes: 'dot', brows: 'flat', mouth: 'line', extras: [] }, prop: 'none',
});

/** Guards: slate blue with a cap and a torch. Each guard id picks one of these faces. */
const guard = (look: Pick<FigureLook, 'skin' | 'hair' | 'hairStyle' | 'head' | 'shoulders' | 'hips' | 'height' | 'face'>): FigureLook => ({
  ...look, body: '#5a6c98', trousers: '#34436b', legLength: 0.42, stride: 0.4, prop: 'torch', mask: false,
});
export const GUARDS: readonly FigureLook[] = [
  guard({ skin: '#d9a27e', hair: '#4a3626', hairStyle: 'crop', head: [0.96, 1.04], shoulders: 0.38, hips: 0.34, height: 1.02, face: { eyes: 'dot', brows: 'heavy', mouth: 'line', extras: ['moustache'] } }),
  guard({ skin: '#8d5a3c', hair: '#1d1a18', hairStyle: 'bun', head: [0.88, 1], shoulders: 0.31, hips: 0.35, height: 0.97, face: { eyes: 'sleepy', brows: 'arched', mouth: 'line', extras: ['lashes'] } }),
  guard({ skin: '#f0c8a8', hair: '#b8b0a0', hairStyle: 'crop', head: [0.94, 1.08], shoulders: 0.36, hips: 0.36, height: 1, face: { eyes: 'sleepy', brows: 'flat', mouth: 'open', extras: ['stubble'] } }),
  guard({ skin: '#c48a62', hair: '#2a1d16', hairStyle: 'bob', head: [0.9, 0.98], shoulders: 0.31, hips: 0.33, height: 0.95, face: { eyes: 'wide', brows: 'flat', mouth: 'smirk', extras: [] } }),
];

/**
 * Sizes in tiles. A tile is one unit; walls are a whole tile thick in the
 * simulation, and the paper model draws a wall's face on the edge of the wall
 * tile that faces the camera, so a face up to about a tile tall hides only
 * its own tile (layout.ts, cutaway rule).
 */
export const SIZE = {
  /** A wall face behind a room: the back walls of the paper model. */
  wallTall: 1.05,
  /** Cutaway stubs: walls facing the camera from outside, and faces next to a walkable tile. */
  wallStub: 0.2,
  /** Thickness of a wall face. */
  wallFace: 0.12,
  /** The low plinth every drawn wall tile sits on. */
  wallBase: 0.1,
  hedge: 0.22,
  /** A person from feet to the top of the head. */
  person: 0.8,
  /** Sheet margin around the map, in tiles: room for the title block and dimensions. */
  margin: 4,
  /** Sheet texture pixels per tile. */
  sheetPx: 56,
  /** Pixel height of a hung painting's canvas. */
  paintingPx: 96,
} as const;

/**
 * The prop kit's bounding sizes in tiles: w across, d deep, h tall. Props are
 * built to fit inside these, and the cutaway check tests these boxes. Props
 * stand in the strip of a tile against its north wall, so depths stay under
 * a quarter tile.
 */
export const PROPS = {
  plant: { w: 0.2, h: 0.45 },
  bench: { w: 0.8, d: 0.16, h: 0.18 },
  plinth: { w: 0.2, h: 0.55 },
  desk: { w: 0.9, d: 0.2, h: 0.34 },
} as const;

/** Fixtures and the van, in tiles. */
export const FIXTURE = {
  /** The display case: plinth, glass and the rope barrier at the tile's corners. */
  case: { w: 0.44, plinth: 0.28, glass: 0.24, post: 0.3 },
  /** The van is drawn cut away: low rails and wheels just outside its tiles, so the crew in it shows. */
  van: { rail: 0.14, wheel: 0.11 },
} as const;

/** Lights, after the mockup: one warm key light, a cool fill, warm torches, a spotlight on the target. */
export const LIGHT = {
  hemi: { sky: '#e6ecff', ground: '#1a2c55', intensity: 1.15 },
  key: { colour: '#fff4e2', intensity: 1.9, shadowMap: 2048 },
  /** The sheet glows a little so the navy stays readable under the key light. */
  sheetGlow: 0.5,
  torch: { colour: '#ffb347', intensity: 3, distance: 3.5 },
  target: { colour: '#fff0cf', intensity: 14, distance: 4 },
} as const;

/** Overlay opacities. */
export const OVERLAY = {
  watched: 0.34,
  nextTurn: 0.16,
  reachable: 0.1,
  reachableEdge: 0.55,
  hover: 0.9,
  lastSeen: 0.35,
} as const;

/** Camera: a fixed three-quarter angle with no perspective (SPEC.md 8). */
export const CAMERA = {
  /** Tiles of board visible vertically at the starting zoom. */
  startHeight: 18,
  minHeight: 6,
  maxHeight: 44,
  /** Zoom factor per wheel notch. */
  wheel: 1.1,
  /** Tiles per second when panning with the keyboard, per unit of zoom height. */
  keyPan: 0.9,
  /** Pixels a press may move and still count as a click. */
  clickSlop: 5,
} as const;

/** Animation timings in seconds. */
export const TIMING = {
  /** One tile of a walk. */
  step: 0.16,
  /** Pause between player actions in a played list. */
  gap: 0.05,
  /** A room's walls rising from the sheet. */
  rise: 0.7,
  /** Delay between one wall face and the next as a room rises. */
  riseStagger: 0.012,
  /** A footstep or noise ring spreading. */
  ring: 0.9,
  focus: 0.45,
} as const;

/** Type for labels and notes. */
export const FONT = {
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
  hand: '"Bradley Hand", "Marker Felt", "Segoe Print", "Comic Neue", cursive',
} as const;

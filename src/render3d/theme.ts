// Every visual choice of the 3D view in one place: colours, sizes, lights and
// timings. Change the look here; no other file in src/render3d holds a colour
// or a dimension.
//
// Colours the interface and both views share (the sheet, page, ink, amber,
// alarm red, guard slate and each thief's colour), walking motion and panel
// sizes come from src/look and are not repeated here.

import { MOTION, PALETTE, PANELS, PAPER, thiefColour } from '../look/index.ts';

/** Colours shared with the interface and the flat view. */
export const SHARED = {
  /** The navy blueprint sheet. */
  paper: PALETTE.sheet,
  /** The page around the sheet. */
  page: PALETTE.page,
  /** Off-white linework, labels and the paper model. */
  ink: `rgb(${PALETTE.ink})`,
  /** Ink at an opacity, for linework on the sheet. */
  inkAt: (alpha: number) => `rgba(${PALETTE.ink},${alpha})`,
  /** Floor of a surveyed room. */
  surveyed: PALETTE.seen,
  /** The crew's notes, watched tiles and warnings (SPEC.md 8). */
  note: PALETTE.note,
  /** Red is only for lasers and the alarm. */
  alarm: PALETTE.alarm,
  guard: PALETTE.guard,
  /** Paper cards over the board, such as the arrest pop-up, as the info card. */
  card: PAPER.paper,
  cardInk: PAPER.ink,
} as const;

/** Colours used only by the 3D view. */
export const COLOURS = {
  ...SHARED,
  /** The paper model: walls, doors and stone, in the ink's off-white. */
  wall: SHARED.ink,
  /** An unlocked door's leaf: darker card than the walls, so a closed door reads as a door. Locked doors use prop. */
  door: '#a3927a',
  /** Props and furniture. */
  prop: '#34507f',
  /** Dark details: frames, wheels, hair, caps. */
  dark: PALETTE.outline,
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
  /** Terminal screens. */
  screen: '#8fd3ff',
  /** The Forger's beret and the end of the poster tube. */
  beret: '#6b2430',
  /** The Acrobat's climbing rope and the Grifter's clipboard. */
  rope: '#d8c28a',
  clipboard: '#b08a5a',
  /** Night staff's kit: a mop's handle and a toolbox, muted so the crew stay the saturated colour. */
  mopHandle: '#9a8a6e',
  toolbox: '#6e7a8a',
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
  extras: readonly ('moustache' | 'beard' | 'goatee' | 'stubble' | 'freckles' | 'lashes' | 'glasses')[];
  /** Moustache or beard colour when it differs from the hair. */
  moustache?: string;
}

/**
 * How one character looks (SPEC.md 8, with Andy's "middle ground" for the
 * board: rounded limbs and heads, flat shading, a painted face). The crew
 * follow the portraits Andy settled on in the artwork thread on 18 December
 * ("let's proceed with these for now and come back later"), so expect to
 * change them here. Body shapes are in figure
 * units, where a figure is about 1.2 tall before it is scaled to SIZE.person.
 */
export interface FigureLook {
  /** Clothing: torso and arms. Thieves wear their colour from src/look/palette.ts. */
  body: string;
  trousers: string;
  skin: string;
  hair: string;
  hairStyle: 'crop' | 'bun' | 'ponytail' | 'bob' | 'curls' | 'bald';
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
  prop: 'duffel' | 'stethoscope' | 'beret' | 'laptop' | 'rope' | 'lanyard' | 'torch' | 'mop' | 'toolbox' | 'none';
  /** Thieves wear the eye mask. */
  mask: boolean;
  /** A scarf round the neck, in this colour. */
  scarf?: string;
}

const thief = (look: Omit<FigureLook, 'mask'>): FigureLook => ({ ...look, mask: true });

export const THIEVES: Record<string, FigureLook> = {
  // Hollis Brack: big, pale, ginger beard, beanie and duffel.
  muscle: thief({
    body: thiefColour('muscle'), trousers: '#33384a', skin: '#f0c8a8', hair: '#c2562b', hairStyle: 'crop', head: [1, 1],
    shoulders: 0.48, hips: 0.38, legLength: 0.4, height: 1.08, stride: 0.35,
    face: { eyes: 'dot', brows: 'heavy', mouth: 'line', extras: ['beard'] }, prop: 'duffel',
  }),
  // Augustin Pell: older, grey moustache, flat cap and stethoscope.
  safecracker: thief({
    body: thiefColour('safecracker'), trousers: '#2d2a38', skin: '#f1caa5', hair: '#9a9aa2', hairStyle: 'crop', head: [0.84, 1.1],
    shoulders: 0.33, hips: 0.3, legLength: 0.42, height: 0.98, stride: 0.4,
    face: { eyes: 'sleepy', brows: 'flat', mouth: 'line', extras: ['moustache'], moustache: '#c4c4cc' }, prop: 'stethoscope',
  }),
  // Odile Vance: red scarf, painter's smock, beret and poster tube.
  forger: thief({
    body: thiefColour('forger'), trousers: '#2c3140', skin: '#e8b98f', hair: '#5a2e1e', hairStyle: 'bob', head: [0.9, 0.98],
    shoulders: 0.29, hips: 0.33, legLength: 0.42, height: 0.97, stride: 0.45, scarf: '#c8382c',
    face: { eyes: 'wide', iris: '#3a7d44', brows: 'arched', mouth: 'lips', extras: ['lashes'] }, prop: 'beret',
  }),
  // June Okafor: young, curls under a hood, glasses, a laptop.
  hacker: thief({
    body: thiefColour('hacker'), trousers: '#262b36', skin: '#8d5a3b', hair: '#15120f', hairStyle: 'curls', head: [0.92, 1],
    shoulders: 0.29, hips: 0.32, legLength: 0.42, height: 0.95, stride: 0.45,
    face: { eyes: 'wide', brows: 'flat', mouth: 'smile', extras: ['glasses', 'lashes'] }, prop: 'laptop',
  }),
  // Priya Lark: ponytail, freckles, headband and rope.
  acrobat: thief({
    body: thiefColour('acrobat'), trousers: '#1f8f82', skin: '#d9a27a', hair: '#1f1a16', hairStyle: 'ponytail', head: [0.86, 1],
    shoulders: 0.26, hips: 0.27, legLength: 0.48, height: 1, stride: 0.6,
    face: { eyes: 'wide', brows: 'arched', mouth: 'open', extras: ['freckles', 'lashes'] }, prop: 'rope',
  }),
  // Desmond Quayle: round friendly face, goatee, darker skin, tie and clipboard.
  grifter: thief({
    body: thiefColour('grifter'), trousers: '#2b2f3c', skin: '#7a4a2e', hair: '#1d1612', hairStyle: 'crop', head: [1.04, 0.98],
    shoulders: 0.35, hips: 0.33, legLength: 0.41, height: 1.02, stride: 0.45,
    face: { eyes: 'dot', brows: 'arched', mouth: 'smile', extras: ['goatee'] }, prop: 'lanyard',
  }),
};
/** A thief kind with no entry above. */
export const DEFAULT_THIEF: FigureLook = thief({
  body: SHARED.ink, trousers: '#2b2f3c', skin: '#d9a27e', hair: '#3b2a20', hairStyle: 'crop', head: [0.92, 1],
  shoulders: 0.32, hips: 0.3, legLength: 0.42, height: 1, stride: 0.45,
  face: { eyes: 'dot', brows: 'flat', mouth: 'line', extras: [] }, prop: 'none',
});

/** Guards: slate blue with a cap and a torch. Each guard id picks one of these faces. */
const guard = (look: Pick<FigureLook, 'skin' | 'hair' | 'hairStyle' | 'head' | 'shoulders' | 'hips' | 'height' | 'face'>): FigureLook => ({
  ...look, body: SHARED.guard, trousers: '#34436b', legLength: 0.42, stride: 0.4, prop: 'torch', mask: false,
});
export const GUARDS: readonly FigureLook[] = [
  guard({ skin: '#d9a27e', hair: '#4a3626', hairStyle: 'crop', head: [0.96, 1.04], shoulders: 0.38, hips: 0.34, height: 1.02, face: { eyes: 'dot', brows: 'heavy', mouth: 'line', extras: ['moustache'] } }),
  guard({ skin: '#8d5a3c', hair: '#1d1a18', hairStyle: 'bun', head: [0.88, 1], shoulders: 0.31, hips: 0.35, height: 0.97, face: { eyes: 'sleepy', brows: 'arched', mouth: 'line', extras: ['lashes'] } }),
  guard({ skin: '#f0c8a8', hair: '#b8b0a0', hairStyle: 'crop', head: [0.94, 1.08], shoulders: 0.36, hips: 0.36, height: 1, face: { eyes: 'sleepy', brows: 'flat', mouth: 'open', extras: ['stubble'] } }),
  guard({ skin: '#c48a62', hair: '#2a1d16', hairStyle: 'bob', head: [0.9, 0.98], shoulders: 0.31, hips: 0.33, height: 0.95, face: { eyes: 'wide', brows: 'flat', mouth: 'smirk', extras: [] } }),
];

/**
 * Night staff (#51), keyed by npc kind: work overalls in muted greys and
 * khaki, so they read as neither the slate guards nor the coloured crew. No
 * cap, no torch, no mask; the cleaner carries a mop, maintenance a toolbox.
 * An npc kind missing here draws as DEFAULT_STAFF.
 */
const staff = (look: Omit<FigureLook, 'legLength' | 'stride' | 'mask'>): FigureLook => ({ ...look, legLength: 0.42, stride: 0.32, mask: false });
export const STAFF: Record<string, FigureLook> = {
  cleaner: staff({
    body: '#8a9a92', trousers: '#5e6c66', skin: '#b97f5a', hair: '#3a2a20', hairStyle: 'ponytail', head: [0.9, 1], shoulders: 0.32, hips: 0.36, height: 0.96,
    face: { eyes: 'sleepy', brows: 'arched', mouth: 'smile', extras: ['lashes'] }, prop: 'mop', scarf: '#6f8079',
  }),
  maintenance: staff({
    body: '#968a6c', trousers: '#655c49', skin: '#e2b48f', hair: '#7a7064', hairStyle: 'bald', head: [0.98, 1.02], shoulders: 0.38, hips: 0.37, height: 1.01,
    face: { eyes: 'dot', brows: 'heavy', mouth: 'line', extras: ['stubble'] }, prop: 'toolbox',
  }),
};
export const DEFAULT_STAFF = STAFF.cleaner as FigureLook;

/**
 * Sizes in tiles. A tile is one unit; walls are a whole tile thick in the
 * simulation, and the paper model draws a wall's face on the edge of the wall
 * tile that faces the camera, so a face up to about a tile tall hides only
 * its own tile (layout.ts, cutaway rule).
 */
export const SIZE = {
  /** A wall face behind a room: the back walls of the paper model. */
  wallTall: 1.05,
  /** Cutaway stubs: walls facing the camera from outside, and faces next to a walkable tile that is not a doorway. */
  wallStub: 0.2,
  /** Thickness of a wall face. */
  wallFace: 0.12,
  hedge: 0.22,
  /** A person from feet to the top of the head. */
  person: 0.8,
  /** Height above the sheet where an arrest pop-up's bottom edge sits: clear of raised hands. */
  arrestCard: 1.15,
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
  /**
   * A doorway: jambs this wide either side, the leaf set back this much, the
   * lintel strip above it. A gallery door, which guards fling open when the
   * alarm starts, wears a security shield this wide and tall, its centre at
   * this share of the leaf's height.
   */
  door: { jamb: 0.09, inset: 0.05, lintel: 0.1, handle: 0.05, shield: { w: 0.26, h: 0.32, at: 0.6 } },
  /** The display case: plinth, glass and the rope barrier at the tile's corners. */
  case: { w: 0.44, plinth: 0.28, glass: 0.24, post: 0.3 },
  /** A camera on a post: the post's width and height, and the body, its lens pointing the way it faces. */
  camera: { post: 0.06, h: 0.6, body: 0.15, len: 0.26, lens: 0.07 },
  /** A terminal desk and its screens; the security room's desk carries a bank of three. */
  terminal: { w: 0.72, d: 0.42, h: 0.3, screen: 0.2, screenH: 0.16, depth: 0.04 },
  /** A window in the wall line: sill and lintel heights, jambs, the pane's thickness and its cross bar, and the shards once broken. */
  window: { sill: 0.42, lintel: 0.12, jamb: 0.09, pane: 0.03, bar: 0.04, shards: 5, shard: 0.12 },
  /** An electronic door's keypad beside the leaf. */
  edoor: { keypad: 0.08 },
  /** The van is drawn cut away: low rails and wheels just outside its tiles, so the crew in it shows. */
  van: { rail: 0.14, wheel: 0.11 },
  /** A laser beam across its tile at this height, and one pip per turn left in its phase. */
  laser: { beam: 0.035, height: 0.32, pip: 0.07, gap: 0.04 },
  /** A vent grille flush with the floor: slats across it. */
  vent: { w: 0.7, h: 0.03, slats: 4 },
  /** The climb point's ladder up the wall, and the skylight frame and pane. */
  climb: { w: 0.4, h: 1.1, rail: 0.04, rungs: 5 },
  skylight: { w: 0.8, frame: 0.06, h: 0.04 },
} as const;

/**
 * Room features (the Room features design), in tiles. Tall ones stand as tall
 * as the back walls, or drop to a wall stub with this height outlined when
 * something walkable lies behind them (layout.ts, cutawayHeight). Low ones and
 * ropes stay under a stub's height at their tile's edges, so they never hide a
 * neighbour. Each model fits inside the boxes layout.ts gives for it.
 */
export const FEATURE = {
  /** Gap between a feature and its tile's edge on sides where it does not join a neighbour. */
  inset: 0.14,
  /** A tall feature at full height, the outline drawn round its stub. */
  tall: SIZE.wallTall,
  /** The outline's opacity, and its dashes in tiles of the outlined box. */
  outline: 0.6,
  dash: { dashSize: 0.07, gapSize: 0.05 },
  column: { r: 0.2, base: 0.06, capital: 0.06 },
  /** A partition's thickness; paintings hang on both faces. */
  partition: { t: 0.14 },
  /** The plinth's height under the sculpture. */
  sculpture: { plinth: 0.42 },
  /** Benches and display islands: their full height. */
  low: 0.2,
  bench: { seat: 0.05, depth: 0.36 },
  /** A low glass vitrine on a short plinth. */
  island: { plinth: 0.08 },
  /** Brass posts at tile centres, velvet rope hung to each joined neighbour. */
  rope: { post: 0.34, postW: 0.06, at: 0.17, thick: 0.025 },
} as const;

/** Lights, after the mockup: one warm key light, a cool fill, warm torches, a spotlight on the target. */
export const LIGHT = {
  hemi: { sky: '#e6ecff', ground: '#1a2c55', intensity: 1.15 },
  key: { colour: '#fff4e2', intensity: 1.9, shadowMap: 2048 },
  /** The sheet glows a little so the navy stays readable under the key light. */
  sheetGlow: 0.5,
  /** Once the alarm runs the whole palette changes (SPEC.md 8): the fill and key light turn red. */
  alarm: { sky: '#ffb3ad', key: '#ffd0c8', page: '#1c0a10', sheet: '#ff8a80' },
  /**
   * A guard's torch, in tiles and radians: a soft-edged spotlight from the
   * hand aimed at the floor `ahead`, and a faint glow on the floor that fans
   * out `reach` from the hand over `spread` either side. Lighting only; the
   * amber watched tiles stay the rule.
   */
  torch: {
    colour: '#ffc46b', intensity: 6, distance: 3.6, decay: 1.2, angle: 0.55, penumbra: 0.85,
    height: 0.55, hand: 0.3, ahead: 1.6, reach: 2.4, spread: 0.42, beam: 0.32,
  },
  target: { colour: '#fff0cf', intensity: 14, distance: 4 },
} as const;

/** Overlay opacities. */
export const OVERLAY = {
  watched: 0.45,
  nextTurn: 0.16,
  /** The floor the selected thief can reach this turn: fills by moves, the edge round it, the dashed line between one and two moves, the number on the hovered tile. */
  reach: { one: 0.2, two: 0.08, edge: 0.85, split: 0.55, number: 0.95 },
  hover: 0.9,
  lastSeen: 0.35,
  /** The closed-eye mark on a tile only cover hides (3.3). */
  cover: 0.85,
} as const;

/** Camera: a fixed three-quarter angle with no perspective (SPEC.md 8). */
export const CAMERA = {
  /** The heist screen's panels (PANELS in src/look); the camera frames the board in the rest. */
  panels: PANELS,
  /** The heist opens with the whole map in the uncovered area, this much larger than a tight fit. */
  fitMargin: 1.04,
  minHeight: 6,
  maxHeight: 44,
  /** An arrest eases the camera in to this height, if it is further out, and back out after. */
  arrestHeight: 14,
  /** Zoom factor per wheel notch. */
  wheel: 1.1,
  /** Tiles per second when panning with the keyboard, per unit of zoom height. */
  keyPan: 0.9,
  /** Pixels a press may move and still count as a click. */
  clickSlop: 5,
} as const;

/** Animation timings in seconds. */
export const TIMING = {
  /** One beat at walking pace: a guard turning in place, a knock, a lock giving. Walks follow MOTION. */
  step: MOTION.stepMs / 1000,
  /** Pause between player actions in a played list. */
  gap: 0.05,
  /** A room's walls rising from the sheet. */
  rise: 0.7,
  /** Delay between one wall face and the next as a room rises. */
  riseStagger: 0.012,
  /** A footstep or noise ring spreading. */
  ring: 0.9,
  focus: 0.45,
  /**
   * An arrest (SPEC.md 3.6): the thief turns to the guard and puts their
   * hands up, the pop-up names them and holds, then the figure folds down
   * into the sheet and the pop-up fades. The guard walks on only after.
   */
  arrest: { raise: 0.3, hold: 2.2, fold: 0.55 },
} as const;

/** Type for labels and notes. */
export const FONT = {
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
  hand: '"Bradley Hand", "Marker Felt", "Segoe Print", "Comic Neue", cursive',
} as const;

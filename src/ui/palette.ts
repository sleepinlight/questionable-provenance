// The Blueprint palette (SPEC.md section 8), shared by the interface and both
// views. Amber marks watched tiles, warnings and the crew's notes; red is kept
// for lasers and the alarm; the crew are the only other saturated colour.
//
// The interface's CSS has the same colours as variables in style.css :root;
// change a colour in both places.

import type { ThiefKind } from '../sim/index.ts';

/** The navy of the blueprint sheet. */
export const SHEET_NAVY = '#12264a';

export const PALETTE = {
  page: '#070d1c',
  sheet: SHEET_NAVY,
  /** Floor of a surveyed room. */
  seen: '#24467f',
  /** Off-white linework, as r,g,b for rgba(). */
  ink: '233,228,216',
  note: '#f5a524',
  alarm: '#e5484d',
  guard: '#5a6c98',
  /** Hedges on the grounds: cover, so drawn solid. */
  hedge: '#2c4a72',
} as const;

/** Each thief's body colour: their clothes in the portraits (src/crew) and their piece on the board. */
const THIEF_COLOURS: Record<string, string> = {
  muscle: '#ff6f5c',
  safecracker: '#a98bff',
  forger: '#f3b83d',
  hacker: '#5b9dff',
  acrobat: '#3cc9b6',
  grifter: '#e98fc0',
};

export function thiefColour(kind: ThiefKind): string {
  return THIEF_COLOURS[kind] ?? '#e9e4d8';
}

/**
 * CSS pixels the heist screen's panels cover along each edge of the board:
 * the top bar, the side panel on the right, and the crew bar with the info
 * card along the bottom (--dock in src/ui/heist.css, plus margins). Both
 * views frame the board in the rest; change these with heist.css.
 */
export const PANELS = { top: 56, right: 310, bottom: 254, left: 0 } as const;

/** rgba() string for the ink colour at this opacity. */
export function ink(alpha: number): string {
  return `rgba(${PALETTE.ink},${alpha})`;
}

/**
 * How pieces walk, in both views. A walk goes tile to tile along its path at
 * a steady pace, then eases into the last tile. The ease is the power curve
 * 1 - (1 - k)^settle over settle steps' time, so the piece slows from
 * walking pace to a stop without a jump in speed.
 */
export const MOTION = {
  /** Milliseconds per tile at walking pace. */
  stepMs: 170,
  /** Ease into the last tile: its power, and how many steps' time it takes. 1 is no easing. */
  settle: 2,
  /** Milliseconds to turn to a new heading at a corner. */
  turnMs: 120,
} as const;

/** Milliseconds a walk of this many tiles takes. */
export function walkMs(tiles: number): number {
  return tiles <= 0 ? 0 : (tiles - 1 + MOTION.settle) * MOTION.stepMs;
}

/** Tiles walked, fractional, after ms of a walk of this many tiles. */
export function walkProgress(ms: number, tiles: number): number {
  if (tiles <= 0) return 0;
  const steady = (tiles - 1) * MOTION.stepMs;
  if (ms <= steady) return Math.max(0, ms / MOTION.stepMs);
  const k = Math.min(1, (ms - steady) / (MOTION.settle * MOTION.stepMs));
  return tiles - 1 + 1 - (1 - k) ** MOTION.settle;
}

/**
 * Where a piece stands when several share a tile, such as thieves in the van:
 * an offset from the tile's centre in tiles, small enough that the piece is
 * still over its own tile. index is its place among the count sharing it.
 */
export function crowdOffset(index: number, count: number): { dx: number; dy: number } {
  if (count <= 1) return { dx: 0, dy: 0 };
  if (count === 2) return { dx: index === 0 ? -0.22 : 0.22, dy: 0 };
  if (count === 3) return [{ dx: -0.24, dy: -0.14 }, { dx: 0.24, dy: -0.14 }, { dx: 0, dy: 0.2 }][index]!;
  const a = (index / count) * Math.PI * 2;
  return { dx: Math.cos(a) * 0.28, dy: Math.sin(a) * 0.28 };
}

/** Each thief's crowd offset, for a crew whose members may share tiles. */
export function crowdOffsets(crew: readonly { kind: string; pos: { x: number; y: number } }[]): Map<string, { dx: number; dy: number }> {
  const out = new Map<string, { dx: number; dy: number }>();
  for (const t of crew) {
    const here = crew.filter((o) => o.pos.x === t.pos.x && o.pos.y === t.pos.y);
    out.set(t.kind, crowdOffset(here.indexOf(t), here.length));
  }
  return out;
}

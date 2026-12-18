// How pieces move and stand, the same in both board views.

/**
 * How pieces walk. A walk goes tile to tile along its path at a steady pace,
 * then eases into the last tile. The ease is the power curve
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

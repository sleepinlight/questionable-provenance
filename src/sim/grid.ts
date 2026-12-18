// Grid geometry: directions, neighbours, line of sight and vision cones.

import type { Dir, Point } from './types.ts';

export const DIRS: readonly Dir[] = ['N', 'E', 'S', 'W'];

export const DELTA: Record<Dir, Point> = {
  N: { x: 0, y: -1 },
  E: { x: 1, y: 0 },
  S: { x: 0, y: 1 },
  W: { x: -1, y: 0 },
};

export function add(p: Point, d: Dir): Point {
  return { x: p.x + DELTA[d].x, y: p.y + DELTA[d].y };
}

export function same(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

export function manhattan(a: Point, b: Point): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

/** Chebyshev distance: how many tiles away, as cones and sight ranges measure it (3.3). */
export function chebyshev(a: Point, b: Point): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

export function adjacent(a: Point, b: Point): boolean {
  return manhattan(a, b) === 1;
}

/** The direction of one 4-way step from a to b, or null if they are not adjacent. */
export function dirTo(a: Point, b: Point): Dir | null {
  for (const d of DIRS) if (same(add(a, d), b)) return d;
  return null;
}

/** Turn clockwise by quarter turns. */
export function turn(d: Dir, quarters: number): Dir {
  const i = DIRS.indexOf(d);
  return DIRS[(((i + quarters) % 4) + 4) % 4] as Dir;
}

/** Tiles entered by walking path from start, start excluded. */
export function walk(start: Point, path: readonly Dir[]): Point[] {
  const out: Point[] = [];
  let p = start;
  for (const d of path) {
    p = add(p, d);
    out.push(p);
  }
  return out;
}

/**
 * Tiles strictly between a and b on a Bresenham line from a. Sight from a to b
 * is clear when none of them is opaque.
 */
export function between(a: Point, b: Point): Point[] {
  const out: Point[] = [];
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1;
  const sy = a.y < b.y ? 1 : -1;
  let err = dx - dy;
  let x = a.x;
  let y = a.y;
  for (;;) {
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
    if (x === b.x && y === b.y) return out;
    out.push({ x, y });
  }
}

/**
 * Tiles in a 90 degree cone from origin facing d, up to length tiles ahead,
 * origin included: forward distance 0..length and sideways offset at most the
 * forward distance. Sight lines are not checked here.
 */
export function cone(origin: Point, d: Dir, length: number): Point[] {
  const f = DELTA[d];
  const out: Point[] = [];
  for (let fwd = 0; fwd <= length; fwd++) {
    for (let side = -fwd; side <= fwd; side++) {
      // Sideways axis is the forward axis turned a quarter.
      out.push({ x: origin.x + f.x * fwd - f.y * side, y: origin.y + f.y * fwd + f.x * side });
    }
  }
  return out;
}

/** Squared straight-line distance, for noise radii. */
export function dist2(a: Point, b: Point): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

/** Read "x,y". */
export function parsePoint(text: string): Point {
  const m = /^(\d+),(\d+)$/.exec(text);
  if (!m) throw new Error(`bad point ${text}, expected x,y`);
  return { x: Number(m[1]), y: Number(m[2]) };
}

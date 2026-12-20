// What a mini-game (SPEC.md 3.11) gives the overlay. The overlay owns the
// phases (start, fumble, try again, the wired count, the win), the timer, the
// input and the feature flags; a game owns its puzzle, its drawing and what
// each input does. Each game is one file in this folder, keyed in games.ts by
// the challenge's game name.

/** A point in the drawing's units: the svg's viewBox, 0 0 420 220. */
export interface At {
  x: number;
  y: number;
}

export interface GameStart {
  /** The challenge's puzzle seed: the same fixture is the same puzzle for everyone. */
  seed: string;
  /** 1 easy, 2 normal, 3 hard, from the challenge; a heavy lift can be one either side (0 to 4). */
  level: number;
  /** Fumbles so far on this attempt: each one makes the same puzzle a little easier. */
  fumbles: number;
  /** The Relaxed setting: no timer and wider windows. */
  relaxed: boolean;
  /** Reduced motion: anything moving steps instead of gliding. */
  still: boolean;
  /** The museum's target, as the seed makeArtwork (src/art) draws it from, for games that show the piece. */
  target: string;
}

/**
 * One go at a game, from its start until it is won or its time runs out.
 * Every input takes t, the milliseconds into the go, and returns true once
 * the game is won.
 */
export interface GameRun {
  /** Milliseconds allowed before the go is a fumble, or null for no timer. */
  budget: number | null;
  /** A line under the drawing about the last input, such as "Missed.", or ''. */
  note: string;
  /** Draw the game at t; active is false before the go starts and after it ends. */
  draw(t: number, active: boolean): void;
  /** Space or Enter (at absent), or a pointer pressed on the drawing at a point. */
  press(t: number, at?: At): boolean;
  /** Any other key during the go, such as an arrow key: keyboard play for games with a cursor. */
  key?(t: number, key: string): boolean;
  /** The pointer, still held after a press, moved to at ('move') or let go there ('up'): drag games. */
  drag?(t: number, at: At, phase: 'move' | 'up'): boolean;
  /**
   * The solver, for tests: the next input that leads to a win. A number is
   * milliseconds to wait and then press Space; a point is a click there now;
   * a list of points is a drag, pressed at the first, moved through the rest
   * and let go at the last.
   */
  solve(t: number): number | At | At[];
}

/**
 * The interface's one seeded generator (mulberry32), for a game's puzzle from
 * the challenge's hex seed: never the state's generator, and never
 * Math.random. src/art keeps its own for artwork, seeded from text.
 */
export function seeded(seed: string): () => number {
  let s = parseInt(seed, 16) >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface GameDef {
  /** The game's name on the overlay, such as "Set the pins". */
  name: string;
  /** How to play, in one or two sentences. */
  how: string;
  /** Start a go, drawing into svg (viewBox 0 0 420 220). */
  start(svg: SVGSVGElement, o: GameStart): GameRun;
  /**
   * Ready to be turned on: the game has passed its MacBook playtest. Only
   * ready games get a row on the switches screen and play when all
   * mini-games are on; a game that is not ready plays only where its own
   * switch is given, such as ?minigame-fake=on. Absent means not ready.
   */
  ready?: boolean;
}

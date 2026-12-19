// The board-view interface both views implement (SPEC.md section 9): the flat
// top-down view in src/render2d and the three.js view in src/render3d. The
// rest of the app talks to a board only through these types, so it cannot
// tell the two apart; `?view=2d` picks the flat one.
//
// A view draws and reports pointer input. It never changes state and never
// decides what a click means: src/ui owns the rules of input, works out the
// overlay from the simulation (moveOptions, nextTurn, check) and hands it
// over. Types only; no drawing library appears here.

import type { Dir, NextTurn, PlayerView, Point, SimEvent, ThiefKind } from './sim/index.ts';

/** Builds a view inside a container element the view fills and owns. */
export type CreateBoardView = (container: HTMLElement) => BoardView;

export interface BoardView {
  /**
   * Draw this view of the board at once, with no animation: on first load,
   * after loading a replay, after undo. Replaces whatever was drawn. The view
   * draws only what is in `view` (SPEC.md 3.10); it never sees the full state.
   */
  show(view: PlayerView): void;

  /**
   * Animate one step's events in order, then settle on `view`, the player's
   * view after the step. Events carry every tile walked (moved, guardMoved,
   * dragged) so pieces tween along real paths, and a turn's security phase
   * arrives as one list for the view to play at once (SPEC.md 3.2). Event
   * types the view does not know are skipped; the final `view` still holds.
   * Resolves when the animation has finished or skip() was called.
   */
  play(events: readonly SimEvent[], view: PlayerView): Promise<void>;

  /** Finish any running play() at once, drawing its final view. */
  skip(): void;

  /**
   * Replace everything the interface draws on top of the board. Called
   * whenever selection, hover or a toggle changes. Every field is always
   * present; empty means draw nothing for it.
   */
  setOverlay(overlay: BoardOverlay): void;

  /** Pan the camera so this tile is in view, such as a thief when selected. */
  focus(tile: Point): void;

  /**
   * Register the one handler for pointer input on the board. Calling it again
   * replaces the handler. The view turns pixels into tiles; the handler gets
   * tiles only.
   */
  onInput(handler: (input: BoardInput) => void): void;

  /** Remove everything the view added to the container and stop listening. */
  destroy(): void;
}

/** What the interface asks the view to draw over the board. */
export interface BoardOverlay {
  /** The selected thief, ringed on the board, or null. */
  selected: ThiefKind | null;

  /**
   * Tiles the selected thief can end on this turn with the AP left, and how
   * many moves each takes (1 or 2), shown on the hovered one. exposed is how
   * many watched tiles the safest way there crosses: 0 is safe, more is drawn
   * as a warning (amber, SPEC.md 3.3).
   */
  reachable: { tile: Point; moves: number; exposed: number }[];

  /**
   * The path a click on the hovered tile would walk, start excluded, in order,
   * with the step direction into each tile so arrows can be drawn. Null when
   * the hovered tile is not a move.
   */
  path: {
    tiles: Point[];
    dirs: Dir[];
    exposed: number;
    /** The move's AP cost from the sim. */
    cost: number;
  } | null;

  /**
   * Tiles where a click would do something other than move, with a short
   * label for the margin note, such as "pick lock" or "crack case". The view
   * marks the tile and shows the label of the hovered one.
   */
  actions: { tile: Point; label: string }[];

  /**
   * The margin note for the hovered tile, from the sim: what a click there
   * does, why nothing works, or why the tile is hidden from the watchers in
   * view (3.3). Null for nothing to say. Views print it as it is.
   */
  note: string | null;

  /**
   * The next-turn toggle (SPEC.md 3.3): every tile watched at any point in
   * the next security phase and each visible guard's path, or null while the
   * toggle is off. The tiles watched now are always in PlayerView.watched.
   */
  nextTurn: NextTurn | null;

  /** The tile under the pointer, echoed back so both views highlight it the same way, or null. */
  hover: Point | null;
}

/** Pointer input on the board, in tiles. Tiles may be off the map's edge; the interface ignores those. */
export type BoardInput =
  /** The pointer moved onto a tile, or off the board (null). Sent only when the tile changes. */
  | { type: 'hover'; tile: Point | null }
  /**
   * A click on a tile. Clicks that end a pan drag are not reported. button is
   * which mouse button; shift is whether Shift was held.
   */
  | { type: 'click'; tile: Point; button: 'left' | 'right'; shift: boolean };

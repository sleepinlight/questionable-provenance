// How the 3D view draws each fixture kind: a model in the paper museum and,
// optionally, a floor-plan symbol on the blueprint sheet. Each kind has its
// own file in this folder that calls look() when it loads; index.ts loads
// them all, so a new fixture (a camera, a laser line) adds one file and edits
// nothing else. A kind with no look gets a plain square on the sheet and no
// model.

import type { Object3D } from 'three';
import type { Fixture, FixtureKind } from '../../sim/index.ts';
import type { Layout } from '../layout.ts';

type Of<K extends FixtureKind> = Extract<Fixture, { kind: K }>;

/** One fixture's model, built the first time the crew knows of it. */
export interface FixtureModel<K extends FixtureKind = FixtureKind> {
  /** Added to the scenery; hidden while the fixture is not in the player's view. */
  object: Object3D;
  /** Rooms whose walls it rises with, as a door rises with the walls it stands in. Empty: stands at once. */
  owners: readonly number[];
  /**
   * Show the fixture's current state. occupied: a thief or guard stands on its
   * tile. known: every fixture the crew knows, for pieces that join their
   * neighbours (look/joins.ts).
   */
  update(f: Of<K>, occupied: boolean, known: readonly Fixture[]): void;
  /** Height the target rests at when it lies on this fixture's tile, as in a display case. */
  holds?: number;
}

/** Pen for the blueprint sheet: tile coordinates to canvas pixels. */
export interface SheetPen {
  X(x: number): number;
  Z(z: number): number;
  /** Canvas pixels per tile. */
  P: number;
  /** The sheet's linework colour at this opacity. */
  ink(alpha: number): string;
  layout: Layout;
  /** Every fixture the crew knows, for symbols that join their neighbours. */
  known: readonly Fixture[];
}

export interface FixtureLook<K extends FixtureKind = FixtureKind> {
  kind: K;
  build(f: Of<K>, layout: Layout): FixtureModel<K>;
  /** Draw its floor-plan symbol on the sheet, such as a door swing. */
  sheet?(g: CanvasRenderingContext2D, f: Of<K>, pen: SheetPen): void;
}

const looks = new Map<string, FixtureLook>();

export function look<K extends FixtureKind>(def: FixtureLook<K>): void {
  if (looks.has(def.kind)) throw new Error(`3D view: fixture ${def.kind} drawn twice`);
  looks.set(def.kind, def as unknown as FixtureLook);
}

export function lookOf(kind: FixtureKind): FixtureLook | undefined {
  return looks.get(kind);
}

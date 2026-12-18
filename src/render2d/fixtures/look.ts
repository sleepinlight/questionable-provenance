// How the flat view draws each fixture kind. Each kind has its own file in
// this folder that calls look() when it loads; index.ts loads them all, so a
// new fixture (a camera, a laser line) adds one file and edits nothing else.
// A kind with no look is drawn as a plain marked tile.

import type { Fixture, FixtureKind, PlayerView } from '../../sim/index.ts';

/** Where a fixture is drawn: its tile's top-left corner and size in pixels. */
export interface TileBox {
  px: number;
  py: number;
  ts: number;
  view: PlayerView;
  /** A thief or guard stands on the tile. */
  occupied: boolean;
}

export interface FixtureLook<K extends FixtureKind = FixtureKind> {
  kind: K;
  draw(g: CanvasRenderingContext2D, f: Extract<Fixture, { kind: K }>, at: TileBox): void;
  /** Margin note shown on the fixture while the next-turn forecast is on, or null for none. */
  forecastNote?(f: Extract<Fixture, { kind: K }>, view: PlayerView): string[] | null;
}

const looks = new Map<string, FixtureLook>();

export function look<K extends FixtureKind>(def: FixtureLook<K>): void {
  if (looks.has(def.kind)) throw new Error(`flat view: fixture ${def.kind} drawn twice`);
  looks.set(def.kind, def as unknown as FixtureLook);
}

export function lookOf(kind: FixtureKind): FixtureLook | undefined {
  return looks.get(kind);
}

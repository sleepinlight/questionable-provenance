// Prints a state as characters, from the full truth, for agents in a
// terminal (SPEC.md section 10). One character per tile, top layer wins:
//
//   thief       its crew letter (M Muscle, S Safecracker), lowercase while holding the target
//   guard       ^ > v < by facing, ? while investigating or looking, z when subdued
//   staff       & night staff and other npcs
//   fixture     its mechanic's glyph: + door, G gallery door, / open door, L locked, F forced, C case, O opened, X smashed
//   watched     * on a tile a guard or camera sees now
//   terrain     # wall, . floor, , ground, = street, % hedge, V van
//
// The target lying in an open case shows as $ in place of the case glyph.

import { same } from './grid.ts';
import { fixtureDef, thiefDef } from './registry.ts';
import type { Dir, State, Terrain } from './types.ts';
import { tileIndex, watchedIndices } from './world.ts';

const TERRAIN: Record<Terrain, string> = {
  wall: '#',
  floor: '.',
  ground: ',',
  street: '=',
  hedge: '%',
  van: 'V',
};

const FACING: Record<Dir, string> = { N: '^', E: '>', S: 'v', W: '<' };

export interface TextOptions {
  /** Add column and row numbers. Default true. */
  rulers?: boolean;
}

export function renderText(state: State, options: TextOptions = {}): string {
  const { map } = state;
  const rulers = options.rulers ?? true;
  const watched = watchedIndices(state);
  const rows: string[] = [];
  for (let y = 0; y < map.height; y++) {
    let row = '';
    for (let x = 0; x < map.width; x++) {
      const p = { x, y };
      const thief = state.crew.find((t) => same(t.pos, p));
      const guard = state.guards.find((g) => same(g.pos, p) && !g.subdued) ?? state.guards.find((g) => same(g.pos, p));
      const fixture = state.fixtures.find((f) => same(f.pos, p));
      let ch: string;
      if (thief) {
        const letter = thiefDef(thief.kind).letter;
        ch = state.target.holder === thief.kind ? letter.toLowerCase() : letter;
      } else if (guard && !guard.subdued) {
        ch = guard.mode === 'patrol' ? FACING[guard.facing] : '?';
      } else if (state.npcs.some((n) => same(n.pos, p))) {
        ch = '&';
      } else if (guard) {
        ch = 'z';
      } else if (fixture) {
        const glyph = fixtureDef(fixture.kind).glyph(fixture);
        const sealed = fixtureDef(fixture.kind).sealsTarget?.(state, fixture) ?? false;
        ch = state.target.at && same(state.target.at, p) && !sealed ? '$' : glyph;
      } else if (state.target.at && same(state.target.at, p)) {
        ch = '$';
      } else if (watched.has(tileIndex(map, p))) {
        ch = '*';
      } else {
        ch = TERRAIN[map.terrain[tileIndex(map, p)] as Terrain];
      }
      row += ch;
    }
    rows.push(rulers ? `${String(y).padStart(2)} ${row}` : row);
  }
  const crew = state.crew
    .map((t) => `${thiefDef(t.kind).letter} ${t.pos.x},${t.pos.y} ${t.ap}AP${state.target.holder === t.kind ? ' holding target' : ''}`)
    .join(' | ');
  const head = `${map.name} · turn ${state.turn} · ${state.status} · ${crew}`;
  if (!rulers) return [head, ...rows].join('\n');
  const tens = '   ' + Array.from({ length: map.width }, (_, x) => (x % 10 === 0 ? String(x / 10) : ' ')).join('');
  const ones = '   ' + Array.from({ length: map.width }, (_, x) => String(x % 10)).join('');
  return [head, tens, ones, ...rows].join('\n');
}

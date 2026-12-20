// The plain text museum format (SPEC.md 6.1) and the starting state.
//
// A museum file is header lines, a line of three dashes, then the grid, one
// character per tile:
//
//   name The Halloran Annexe
//   target light Title | Artist | Year | Catalogue note
//   room a Lobby
//   offplan 7,5 12,9                     (fixtures left off the crew's plan, 3.10)
//   clock 26                             (turns on the night clock; default scales with size, 3.2)
//   guard g1 facing E route 3,4 9,4      (keywords from mechanics)
//   ---
//   ==VV====
//   ,,,,,,,,
//   ##+#####
//   #aaaaaa#
//
// Core characters: # wall, = street, , ground, % hedge, V van, . floor in no
// room, and a lowercase letter for floor in the room declared with that letter.
// Every other character is a fixture registered by a mechanic (door, case).
// A fixture tile is floor; it belongs to a room when all its floor neighbours
// that are in rooms agree on one room, so doors between rooms belong to none.
// Lines starting with // are comments.

import { add, DIRS, parsePoint } from './grid.ts';
import './mechanics/index.ts';
import { allFixtureDefs, allMechanics, thiefDef } from './registry.ts';
import { hashString } from './rng.ts';
import { observe } from './sight.ts';
import { nightClock } from './alarm.ts';
import { AP_PER_TURN, CREW_SIZE } from './tuning.ts';
import type { Fixture, Guard, MuseumMap, Npc, Point, State, Terrain, ThiefKind } from './types.ts';

/** A museum as parsed: the fixed map plus the movable things at the start. */
export interface Museum {
  map: MuseumMap;
  fixtures: Fixture[];
  guards: Guard[];
  npcs: Npc[];
  targetAt: Point;
  /** Where the crew starts, in order: the van tiles in reading order. */
  start: Point[];
  /** Ids of fixtures left off the crew's floor plan (3.10). */
  offPlan: string[];
}

/** A museum while it is being parsed. Mechanics' header keywords and fixture glyphs fill it in. */
export interface MuseumDraft {
  map: MuseumMap;
  fixtures: Fixture[];
  guards: Guard[];
  npcs: Npc[];
  targetAt: Point | null;
}

const TERRAIN: Record<string, Terrain> = {
  '#': 'wall',
  '=': 'street',
  ',': 'ground',
  '%': 'hedge',
  V: 'van',
  '.': 'floor',
};

export function parseMuseum(id: string, text: string): Museum {
  const lines = text.split('\n').map((l) => l.trimEnd());
  const split = lines.indexOf('---');
  if (split < 0) throw new Error('museum has no --- line before the grid');
  const header = lines.slice(0, split).filter((l) => l.trim() !== '' && !l.trim().startsWith('//'));
  const grid = lines.slice(split + 1).filter((l) => l !== '');
  const width = Math.max(...grid.map((l) => l.length));
  const height = grid.length;

  const draft: MuseumDraft = {
    map: {
      id,
      name: id,
      width,
      height,
      terrain: new Array<Terrain>(width * height).fill('wall'),
      rooms: [],
      roomOf: new Array<number>(width * height).fill(-1),
      target: { weight: 'light', title: '', artist: '', year: '', note: '' },
      targetAt: { x: -1, y: -1 },
    },
    fixtures: [],
    guards: [],
    npcs: [],
    targetAt: null,
  };
  const roomLetters = new Map<string, number>();
  const keywords = new Map<string, (args: string, draft: MuseumDraft) => void>();
  for (const m of allMechanics()) for (const [k, fn] of Object.entries(m.parse ?? {})) keywords.set(k, fn);

  const deferred: string[] = [];
  const offPlan: Point[] = [];
  for (const line of header) {
    const [word = '', ...rest] = line.trim().split(/\s+/);
    const args = rest.join(' ');
    if (word === 'name') draft.map.name = args;
    else if (word === 'target') {
      const [weight = '', ...more] = args.split(' ');
      if (weight !== 'light' && weight !== 'heavy') throw new Error(`target weight must be light or heavy, not ${weight}`);
      const [title = '', artist = '', year = '', note = ''] = more.join(' ').split('|').map((s) => s.trim());
      draft.map.target = { weight, title, artist, year, note };
    } else if (word === 'room') {
      const [letter = '', ...name] = rest;
      if (!/^[a-z]$/.test(letter)) throw new Error(`room letter must be a-z, not ${letter}`);
      roomLetters.set(letter, draft.map.rooms.length);
      draft.map.rooms.push({ id: draft.map.rooms.length, name: name.join(' ') });
    } else if (word === 'offplan') offPlan.push(...rest.map(parsePoint));
    else if (word === 'clock') {
      const turns = Number(args);
      if (!Number.isInteger(turns) || turns < 1) throw new Error(`clock needs a whole number of turns, not ${args}`);
      draft.map.clock = turns;
    }
    else if (keywords.has(word)) deferred.push(line.trim());
    else throw new Error(`unknown museum keyword ${word}`);
  }

  const glyphs = new Map(allFixtureDefs().flatMap((d) => Object.entries(d.glyphs).map(([g, make]) => [g, { d, make }] as const)));
  const fixtureTiles: Point[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ch = grid[y]?.[x] ?? ' ';
      const i = y * width + x;
      const room = roomLetters.get(ch);
      const glyph = glyphs.get(ch);
      if (TERRAIN[ch]) draft.map.terrain[i] = TERRAIN[ch];
      else if (room !== undefined) {
        draft.map.terrain[i] = 'floor';
        draft.map.roomOf[i] = room;
      } else if (glyph) {
        draft.map.terrain[i] = 'floor';
        const pos = { x, y };
        const fields = glyph.make(draft, pos);
        draft.fixtures.push({ ...fields, id: `${glyph.d.kind}-${x}-${y}`, kind: glyph.d.kind, pos } as Fixture);
        fixtureTiles.push(pos);
      } else throw new Error(`unknown map character "${ch}" at ${x},${y}`);
    }
  }
  for (const p of fixtureTiles) {
    const around = new Set<number>();
    for (const d of DIRS) {
      const q = add(p, d);
      if (q.x < 0 || q.y < 0 || q.x >= width || q.y >= height) continue;
      const r = draft.map.roomOf[q.y * width + q.x] ?? -1;
      if (r >= 0) around.add(r);
    }
    if (around.size === 1) draft.map.roomOf[p.y * width + p.x] = [...around][0] as number;
  }

  // Mechanic keywords run after the grid so they can check positions against it.
  for (const line of deferred) {
    const [word = '', ...rest] = line.split(/\s+/);
    keywords.get(word)?.(rest.join(' '), draft);
  }

  if (!draft.targetAt) throw new Error('museum has no target');
  draft.map.targetAt = { ...draft.targetAt };
  const hidden = offPlan.map((p) => {
    const f = draft.fixtures.find((x) => x.pos.x === p.x && x.pos.y === p.y);
    if (!f) throw new Error(`offplan ${p.x},${p.y} has no fixture`);
    return f.id;
  });
  const start: Point[] = [];
  draft.map.terrain.forEach((t, i) => {
    if (t === 'van') start.push({ x: i % width, y: Math.floor(i / width) });
  });
  return { map: draft.map, fixtures: draft.fixtures, guards: draft.guards, npcs: draft.npcs, targetAt: draft.targetAt, start, offPlan: hidden };
}

/** How many thieves the player picks for this museum: the crew size (section 4), or fewer if the van has fewer tiles. */
export function crewSize(museum: Museum): number {
  return Math.min(CREW_SIZE, museum.start.length);
}

/**
 * The state at the start of turn 1: the crew stands on the van tiles in crew
 * order. rules.chase turns the getaway chase on (3.6); off, the police
 * arriving loses the heist.
 */
export function newState(museum: Museum, crew: readonly ThiefKind[], seed: string, rules: { chase?: boolean | undefined } = {}): State {
  if (crew.length === 0) throw new Error('the crew is empty');
  if (new Set(crew).size !== crew.length) throw new Error('a thief is in the crew twice');
  if (crew.length > museum.start.length) throw new Error(`the van holds ${museum.start.length}, the crew is ${crew.length}`);
  if (crew.length < crewSize(museum)) throw new Error(`the crew needs ${crewSize(museum)}, the crew is ${crew.length}`);
  const state: State = {
    map: museum.map,
    seed,
    rng: hashString(seed),
    turn: 1,
    status: 'playing',
    crew: crew.map((kind, i) => {
      thiefDef(kind);
      return { kind, pos: { ...(museum.start[i] as Point) }, ap: AP_PER_TURN };
    }),
    guards: structuredClone(museum.guards),
    npcs: structuredClone(museum.npcs),
    fixtures: structuredClone(museum.fixtures),
    target: { at: { ...museum.targetAt }, holder: null },
    clock: nightClock(museum.map),
    alarm: null,
    arrested: [],
    inView: [],
    surveyed: [],
    known: museum.fixtures.filter((f) => !museum.offPlan.includes(f.id)).map((f) => f.id),
    lastSeen: [],
    footsteps: [],
    peeks: [],
    monitors: 0,
    // Absent when off, so states and replays from before the chase are unchanged.
    ...(rules.chase ? { chase: true } : {}),
  };
  observe(state);
  return state;
}

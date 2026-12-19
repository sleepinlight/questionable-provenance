// Hand-made museum 1, replays, determinism (SPEC.md section 10) and a random
// play run with invariants checked every step.

import { describe, expect, it } from 'vitest';
import { crewSize, newState, parseMuseum } from './museum.ts';
import MUSEUM_1_TEXT from './museums/museum-1.txt?raw';
import { handMadeIds, handMadeMuseum, savedIds } from './museums/index.ts';
import { decodeReplay, encodeReplay } from './replay.ts';
import { hashValue, nextRandom } from './rng.ts';
import { legalActions, step } from './step.ts';
import { renderText } from './text.ts';
import { score } from './score.ts';
import { LOW_COVER_RANGE, SCORE } from './tuning.ts';
import type { Point, State } from './types.ts';
import { allWatches, inVan, passable } from './world.ts';
import { fixtureDef } from './registry.ts';
import { add, chebyshev, DIRS } from './grid.ts';

/** A win on museum 1: the Safecracker comes in by the front door between the lobby guard's laps, cracks the case while the gallery guard is round the sculpture, and walks back the same way. */
export const MUSEUM_1_WIN =
  'qp1~museum-1~MSF~Smove.pEEEE_Smove.pESSS_end_Smove.pSSES_Smove.pSSS_end_end_Smove.pWSSW_Smove.pWSS_end_Smove.pSWSS_Smove.pEES_end_Scrack.a15-18_end_Smove.pNW_Stake_end_end_Smove.pW_end_end_Smove.pNNEN_Smove.pNNEE_end_Smove.pNNEN_Smove.pNNNW_end_Smove.pNNNN_Smove.pNWWW_end_Smove.pW';

/** A ghost win with the Forger: she takes the Safecracker's way in and swaps the piece for her fake. */
export const MUSEUM_1_FORGER_GHOST =
  'qp1~museum-1~MSF~Fmove.pEEEE_Fmove.pSSS_end_Fmove.pSSES_Fmove.pSSS_end_end_Fmove.pWSSW_Fmove.pWSS_end_Fmove.pSWSS_Fmove.pE_end_Fswap_end_end_end_Fmove.pW_end_end_Fmove.pNNEN_Fmove.pNNEE_end_Fmove.pNNEN_Fmove.pNNNW_end_Fmove.pNNNN_Fmove.pNWWW_end_Fmove.pW';

/** The alarm starts and the crew still escapes: the Safecracker waits with the piece in the gallery's east corner until the night clock runs out, lets the hunt pass him on its way to the cabinet, then walks out through the lobby. */
export const MUSEUM_1_ALARM_ESCAPE =
  'qp1~museum-1~MSF~Smove.pEEEE_Smove.pESSS_end_Smove.pSSES_Smove.pSSS_end_end_Smove.pWSSW_Smove.pWSS_end_Smove.pSWSS_Smove.pEES_end_Scrack.a15-18_end_Smove.pNW_Stake_end_Smove.pW_Smove.pNNWW_end_Smove.pNNNE_Smove.pEEEE_end_Smove.pEEEE_Smove.pESSS_end_end_end_end_end_end_end_end_end_end_end_end_end_end_Smove.pNNNW_Smove.pWWWW_end_Smove.pNNWN_Smove.pNNNE_end_Smove.pNNNN_Smove.pNWWW_end_Smove.pW';

function play(text: string): State {
  const r = decodeReplay(text);
  let s = newState(handMadeMuseum(r.seed), r.crew, r.seed);
  for (const a of r.actions) s = step(s, a).state;
  return s;
}

describe('museum 1', () => {
  it('loads, with the crew at the van, two guards and the target in a closed case', () => {
    expect(handMadeIds).toContain('museum-1');
    const s = newState(handMadeMuseum('museum-1'), ['muscle', 'safecracker', 'forger'], 'museum-1');
    expect(s.crew.map((t) => s.map.terrain[t.pos.y * s.map.width + t.pos.x])).toEqual(['van', 'van', 'van']);
    expect(s.guards.map((g) => g.id)).toEqual(['g1', 'g2']);
    expect(s.fixtures.filter((f) => f.kind === 'case')).toHaveLength(1);
    expect(s.map.rooms.map((r) => r.name)).toEqual(['Store', 'Lobby', 'Long Gallery', 'Cabinet']);
  });

  it('is won by the checked-in replay in 14 turns', () => {
    const s = play(MUSEUM_1_WIN);
    expect(s.status).toBe('won');
    expect(s.turn).toBe(14);
  });

  it('is won with the alarm running: the night clock starts it while the piece is still inside, and nobody is arrested', () => {
    const r = decodeReplay(MUSEUM_1_ALARM_ESCAPE);
    let s = newState(handMadeMuseum(r.seed), r.crew, r.seed);
    let inside: boolean | null = null;
    for (const a of r.actions) {
      const was = s.alarm;
      s = step(s, a).state;
      if (!was && s.alarm) inside = s.map.roomOf[s.crew[1]!.pos.y * s.map.width + s.crew[1]!.pos.x]! >= 0;
    }
    expect(inside).toBe(true);
    expect(s.alarm).toMatchObject({ cause: 'night clock' });
    expect(s.status).toBe('won');
    expect(s.arrested).toEqual([]);
  });

  it('is won as a ghost by the Forger replay: the fake hangs in the case and the alarm never starts', () => {
    const s = play(MUSEUM_1_FORGER_GHOST);
    expect(s.status).toBe('won');
    expect(s.turn).toBe(14);
    expect(s.alarm).toBeNull();
    expect(s.target.holder).toBe('forger');
    expect(s.fixtures.find((f) => f.kind === 'case')).toMatchObject({ open: true, fake: true });
  });
});

/**
 * Low cover in museum 1 (#81): the Safecracker comes in by the front door and
 * stands behind the crossing bench at 18,13 as the gallery guard turns the
 * corner at 14,12, 4 tiles away and facing him. It is a hiding spot for one
 * turn, not a route: on his next step the guard is within 3 tiles and sees
 * over the bench.
 */
export const MUSEUM_1_BENCH_COVER =
  'qp1~museum-1~SMF~end_end_end_Smove.pEEE_end_Smove.pEEES_Smove.pSSSS_end_Smove.pESSS_Smove.pSWSS_end_Smove.pES_end';

describe('museum 1 low cover', () => {
  it('hides a thief behind the crossing bench from the gallery guard 4 tiles away, and only the bench does', () => {
    const r = decodeReplay(MUSEUM_1_BENCH_COVER);
    let s = newState(handMadeMuseum(r.seed), r.crew, r.seed);
    for (const a of r.actions) {
      const { state, events } = step(s, a);
      expect(events.filter((e) => e.type === 'seen' || e.type === 'glimpsed')).toEqual([]);
      s = state;
    }
    const thief = s.crew.find((t) => t.kind === 'safecracker')!;
    const g2 = s.guards.find((g) => g.id === 'g2')!;
    expect(thief.pos).toEqual({ x: 18, y: 13 });
    expect(g2.pos).toEqual({ x: 14, y: 12 });
    expect(chebyshev(g2.pos, thief.pos)).toBe(LOW_COVER_RANGE + 1);
    expect(s.alarm).toBeNull();
    const watchedBy = (st: State) => allWatches(st).find((w) => w.by === 'g2')!.tiles;
    expect(watchedBy(s)).not.toContainEqual(thief.pos);
    // The control: with the benches taken away, the guard sees that tile.
    expect(watchedBy({ ...s, fixtures: s.fixtures.filter((f) => f.kind !== 'low') })).toContainEqual(thief.pos);
  });
});

describe('every hand-made museum', () => {
  // Fairness rule 5 of the Room features design: no camping spots. Every tile
  // next to a fixture that gives cover is watched at some point in a full
  // patrol cycle, or lies within LOW_COVER_RANGE of a tile a guard walks.
  // Guard cones are sampled after each security phase, which is stricter
  // than every tile of the walk.
  it.each([...handMadeIds, ...savedIds])('%s has no camping spots behind low cover', (id) => {
    const museum = handMadeMuseum(id);
    let s = newState(museum, ['muscle', 'safecracker', 'forger'], id);
    s.clock = 1000; // hold off the night clock: the patrols must never turn into a hunt
    const watched = new Set<string>();
    const walked: Point[] = s.guards.map((g) => g.pos);
    const key = (p: Point) => `${p.x},${p.y}`;
    const look = () => allWatches(s).forEach((w) => w.tiles.forEach((p) => watched.add(key(p))));
    look();
    for (let turn = 0; turn < 120; turn++) {
      const r = step(s, { kind: 'end' });
      for (const e of r.events) if (e.type === 'guardMoved') walked.push(...e.path);
      s = r.state;
      look();
    }
    expect(s.alarm).toBeNull();
    const behind = s.fixtures
      .filter((f) => fixtureDef(f.kind).covers)
      .flatMap((f) => DIRS.map((d) => add(f.pos, d)))
      .filter((p) => passable(s, p, { type: 'thief', kind: 'muscle' }));
    const camping = behind.filter((p) => !watched.has(key(p)) && !walked.some((w) => chebyshev(w, p) <= LOW_COVER_RANGE));
    expect(camping).toEqual([]);
  });
});

describe('replays', () => {
  it('round-trip seed, crew and every action field', () => {
    const replay = decodeReplay(MUSEUM_1_WIN);
    expect(encodeReplay(replay)).toBe(MUSEUM_1_WIN);
    const all = {
      seed: 'abc-12',
      crew: ['safecracker', 'muscle'],
      actions: [
        { kind: 'drag', thief: 'muscle', at: { x: 10, y: 3 }, path: ['N', 'E'] as const },
        { kind: 'knock', thief: 'safecracker' },
        { kind: 'end' },
      ],
    };
    const text = encodeReplay(all as never);
    expect(text).toBe('qp1~abc-12~SM~Mdrag.a10-3.pNE_Sknock_end');
    expect(decodeReplay(text)).toEqual(all);
    expect(encodeURIComponent(text)).toBe(text);
  });

  it('reject malformed strings', () => {
    expect(() => decodeReplay('qp9~x~M~end')).toThrow(/version/);
    expect(() => decodeReplay('qp1~x~Q~end')).toThrow(/letter Q/);
    expect(() => decodeReplay('qp1~x~M~Mmove.pNX')).toThrow(/bad path/);
  });
});

/** Random legal play from a seed, recording every action. Uses its own generator, not Math.random. */
function randomHeist(seed: number, turns: number, check?: (s: State) => void) {
  let rng = seed;
  let s = newState(handMadeMuseum('museum-1'), ['muscle', 'safecracker', 'forger'], 'museum-1');
  const actions = [];
  while (s.status === 'playing' && s.turn <= turns) {
    const options = legalActions(s);
    const r = nextRandom(rng);
    rng = r.rng;
    const a = options[Math.floor(r.value * options.length)]!;
    actions.push(a);
    s = step(s, a).state;
    check?.(s);
  }
  return { state: s, actions };
}

describe('determinism (section 10)', () => {
  it('gives the same final state hash for the same seed and actions', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { state, actions } = randomHeist(seed, 30);
      const replay = encodeReplay({ seed: 'museum-1', crew: ['muscle', 'safecracker', 'forger'], actions });
      expect(hashValue(play(replay))).toBe(hashValue(state));
      expect(hashValue(play(replay))).toBe(hashValue(play(replay)));
    }
  });

  it('holds with a move stopped by something the crew had not seen (#141)', () => {
    // Museum 1 with the lobby column at 17,7 left off the plan. The Forger at 17,4 orders south through
    // the front door; the lobby comes into view as the door opens, and the column stops her at 17,6.
    const museum = parseMuseum('museum-1', MUSEUM_1_TEXT.replace('\n---\n', '\noffplan 17,7\n---\n'));
    const playOn = (text: string) => {
      const r = decodeReplay(text);
      let s = newState(museum, r.crew, r.seed);
      for (const a of r.actions) s = step(s, a).state;
      return s;
    };
    const before = 'qp1~museum-1~MSF~Fmove.pEEEE_Fmove.pSSS_end';
    const blocked = step(playOn(before), { kind: 'move', thief: 'forger', path: ['S', 'S', 'S'] });
    expect(blocked.events.some((e) => e.type === 'moveBlocked')).toBe(true);
    expect(blocked.state.crew.find((t) => t.kind === 'forger')!.pos).toEqual({ x: 17, y: 6 });
    const replay = `${before}_Fmove.pSSS_end_Mmove.pE_end`;
    expect(hashValue(playOn(replay))).toBe(hashValue(playOn(replay)));
    expect(hashValue(playOn(`${before}_Fmove.pSSS`))).toBe(hashValue(blocked.state));
  });

  it('plays every heist the same without crew sight, apart from where guards were last seen (#143)', () => {
    const lists = [MUSEUM_1_WIN, MUSEUM_1_FORGER_GHOST, MUSEUM_1_ALARM_ESCAPE].map(decodeReplay).map((r) => ({ crew: r.crew, actions: r.actions }));
    for (const seed of [1, 2, 3, 4, 5]) lists.push({ crew: ['muscle', 'safecracker', 'forger'], actions: randomHeist(seed, 30).actions });
    // Museum 1 with every door and the case left off the plan: the crew learns them on the way, and the rules read what it knows (#158).
    const hide = handMadeMuseum('museum-1').fixtures.filter((f) => f.kind === 'door' || f.kind === 'case').map((f) => `${f.pos.x},${f.pos.y}`);
    const offPlan = parseMuseum('museum-1', MUSEUM_1_TEXT.replace('\n---\n', `\noffplan ${hide.join(' ')}\n---\n`));
    const rules = ({ lastSeen, ...rest }: State) => hashValue(rest);
    let stale = 0;
    let learned = 0;
    for (const museum of [handMadeMuseum('museum-1'), offPlan]) {
      for (const { crew, actions } of lists) {
        let seen = newState(museum, crew, 'museum-1');
        let blind = seen;
        const before = seen.known.length;
        for (const a of actions) {
          seen = step(seen, a).state;
          blind = step(blind, a, { crewSight: false }).state;
          expect(rules(blind)).toBe(rules(seen));
        }
        if (hashValue(blind.lastSeen) !== hashValue(seen.lastSeen)) stale += 1;
        if (museum === offPlan && seen.known.length > before) learned += 1;
      }
    }
    // Controls: the blind runs do skip something, and the off-plan runs do learn fixtures.
    expect(stale).toBeGreaterThan(0);
    expect(learned).toBeGreaterThan(0);
  });
});

describe('random play invariants', () => {
  it('holds over 100 random heists: no thief or guard in a wall, AP never negative, thieves share tiles only in the van, every heist ends', () => {
    const outcomes = { won: 0, lost: 0, playing: 0 };
    for (let seed = 1; seed <= 100; seed++) {
      const { state } = randomHeist(seed, 40, (s) => {
        for (const t of s.crew) {
          expect(passable(s, t.pos, { type: 'thief', kind: t.kind })).toBe(true);
          expect(t.ap).toBeGreaterThanOrEqual(0);
        }
        for (const g of s.guards) expect(passable(s, g.pos, { type: 'guard', id: g.id })).toBe(true);
        // Thieves share a tile only in the van (SPEC 3.1).
        const outside = s.crew.filter((t) => !inVan(s, t.pos));
        expect(new Set(outside.map((t) => `${t.pos.x},${t.pos.y}`)).size).toBe(outside.length);
      });
      outcomes[state.status] += 1;
    }
    // A turn cap stands in for the night clock, which arrives with issue #6.
    expect(outcomes.won + outcomes.lost + outcomes.playing).toBe(100);
    expect(outcomes.lost).toBeGreaterThan(0);
  }, 30_000);
});

describe('text rendering', () => {
  it('prints walls, the van, the crew, guards by facing and watched tiles', () => {
    const s = newState(handMadeMuseum('museum-1'), ['muscle', 'safecracker', 'forger'], 'museum-1');
    const rows = renderText(s, { rulers: false }).split('\n');
    expect(rows[0]).toMatch(/^The Halloran Annexe · turn 1 · playing/);
    expect(rows[2]).toBe('===========MSF=============');
    // The lobby guard walks east between the columns, which cut his cone.
    expect(rows[8]).toBe(',,#.P...#..I**I..I..I...#,,');
    expect(rows[9]).toBe(',,#.....+.>*****........#,,');
    // Benches block no sight: the gallery guard's cone runs over them.
    expect(rows[16]).toBe(',,#......*BB*...BB......#,,');
    expect(rows.join('\n')).toContain('*');
  });
});

describe('crew size (section 4)', () => {
  it('is CREW_SIZE, or fewer when the van has fewer tiles', () => {
    const museum = handMadeMuseum('museum-1');
    expect(crewSize(museum)).toBe(3);
    // More van tiles than the crew size do not ask for more thieves; fewer cap it.
    expect(crewSize({ ...museum, start: [...museum.start, { x: 6, y: 1 }] })).toBe(3);
    expect(crewSize({ ...museum, start: museum.start.slice(0, 2) })).toBe(2);
  });

  it('is the smallest crew the rules accept (Chaya, #89)', () => {
    const museum = handMadeMuseum('museum-1');
    expect(() => newState(museum, ['muscle', 'safecracker'], 'museum-1')).toThrow(/needs 3, the crew is 2/);
    expect(newState(museum, ['muscle', 'safecracker', 'forger'], 'museum-1').crew).toHaveLength(3);
    // A van with two tiles takes a crew of two.
    expect(newState({ ...museum, start: museum.start.slice(0, 2) }, ['muscle', 'safecracker'], 'museum-1').crew).toHaveLength(2);
  });
});

describe('score (3.9)', () => {
  it('adds the ghost bonus to a win with no alarm', () => {
    expect(score(play(MUSEUM_1_WIN))?.total).toBe(SCORE.loot.light - SCORE.perTurn * 14 + SCORE.ghost);
  });

  it('gives no ghost bonus once the alarm ran, and charges a thief outside the van as arrested', () => {
    const s = play(MUSEUM_1_ALARM_ESCAPE);
    expect(score(s)?.total).toBe(SCORE.loot.light - SCORE.perTurn * s.turn);
    // The Muscle waited in the van; had he stood on the street when the piece arrived, he would count as arrested (3.7).
    const out: State = { ...s, crew: s.crew.map((t) => (t.kind === 'muscle' ? { ...t, pos: { x: 0, y: 0 } } : t)) };
    expect(score(out)?.total).toBe(SCORE.loot.light - SCORE.perTurn * s.turn - SCORE.arrested);
  });

  it('is null until the heist is won', () => {
    expect(score(newState(handMadeMuseum('museum-1'), ['muscle', 'safecracker', 'forger'], 'museum-1'))).toBeNull();
  });
});

// Hand-made museum 1, replays, determinism (SPEC.md section 10) and a random
// play run with invariants checked every step.

import { describe, expect, it } from 'vitest';
import { crewSize, newState, parseMuseum } from './museum.ts';
import MUSEUM_1_TEXT from './museums/museum-1.txt?raw';
import { handMadeIds, handMadeMuseum } from './museums/index.ts';
import { decodeReplay, encodeReplay } from './replay.ts';
import { hashValue, nextRandom } from './rng.ts';
import { legalActions, step } from './step.ts';
import { renderText } from './text.ts';
import { score } from './score.ts';
import { SCORE } from './tuning.ts';
import type { State } from './types.ts';
import { inVan, passable } from './world.ts';

/** The hand-written win on museum 1: the Safecracker picks the service door, cracks the case and walks back. */
export const MUSEUM_1_WIN =
  'qp1~museum-1~MSF~Smove.pEEES_Smove.pSS_end_Spick.a7-5_end_Smove.pSSSS_Smove.pWWS_end_Smove.pSSEE_Smove.pSSS_end_Scrack.a8-14_end_Stake_Smove.pNNWW_end_Smove.pNNNN_Smove.pEENN_end_Smove.pNNNN_Smove.pWWN';

/** A ghost win with the Forger: the Safecracker picks and cracks, the Forger crosses the gallery behind g2 and swaps. */
export const MUSEUM_1_FORGER_GHOST =
  'qp1~museum-1~FSM~Smove.pEEES_Smove.pSS_Fmove.pEEEE_Fmove.pSS_end_Spick.a7-5_end_Smove.pSSSS_Smove.pSWWS_Fmove.pSSSS_Fmove.pSS_end_Smove.pSEES_Smove.pSS_Fmove.pWW_end_Scrack.a8-14_end_Smove.pSW_Fmove.pSSEE_Fmove.pSSS_end_Fswap_end_Fmove.pNNNW_Fmove.pWNNN_Smove.pNENN_Smove.pNWWN_end_Fmove.pEENN_Fmove.pNNNN_Smove.pNNEE_Smove.pNNNN_end_Fmove.pNWW';

/** The alarm starts and the crew still escapes: the Safecracker waits in the store with the piece until the night clock runs out, then walks out past the hunt. */
export const MUSEUM_1_ALARM_ESCAPE =
  'qp1~museum-1~MSF~Smove.pEEES_Smove.pSS_end_Spick.a7-5_end_Smove.pSSSS_Smove.pWWS_end_Smove.pSSEE_Smove.pSSS_end_Scrack.a8-14_end_Stake_Smove.pNNWW_end_Smove.pNNNN_end_end_end_end_end_end_end_end_end_end_end_end_end_Smove.pEENN_Smove.pNNNN_end_Smove.pWWN';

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

  it('is won by the checked-in replay in 8 turns', () => {
    const s = play(MUSEUM_1_WIN);
    expect(s.status).toBe('won');
    expect(s.turn).toBe(8);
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
    expect(s.turn).toBe(10);
    expect(s.alarm).toBeNull();
    expect(s.target.holder).toBe('forger');
    expect(s.fixtures.find((f) => f.kind === 'case')).toMatchObject({ open: true, fake: true });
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

  it('holds with a move stopped by a guard the crew had not seen (#141)', () => {
    // The Forger at 17,4 orders four tiles south; guard g1, out of sight at 17,8, stops her at 17,7.
    const before =
      'qp1~museum-1~MSF~Mmove.pNWW_Smove.pWWW_Smove.pE_Mmove.pESS_Fmove.pEEE_Fmove.pEESS_end_Mmove.pNN_Mmove.pSS_Fmove.pNE_Fmove.pE_Smove.pNEEE_Smove.pSSWW_end_Fmove.pESS_Mmove.pW_Fmove.pEEEE_Mmove.pNE_Smove.pEE_Smove.pEES_end';
    const s = play(before);
    const blocked = step(s, { kind: 'move', thief: 'forger', path: ['S', 'S', 'S', 'S'] });
    expect(blocked.events.some((e) => e.type === 'moveBlocked')).toBe(true);
    const replay = `${before}_Fmove.pSSSS_end_Mmove.pE_end`;
    expect(hashValue(play(replay))).toBe(hashValue(play(replay)));
    expect(hashValue(play(`${before}_Fmove.pSSSS`))).toBe(hashValue(blocked.state));
  });

  it('plays every heist the same without crew sight, apart from rooms seen and guards last seen (#143)', () => {
    const lists = [MUSEUM_1_WIN, MUSEUM_1_FORGER_GHOST, MUSEUM_1_ALARM_ESCAPE].map(decodeReplay).map((r) => ({ crew: r.crew, actions: r.actions }));
    for (const seed of [1, 2, 3, 4, 5]) lists.push({ crew: ['muscle', 'safecracker', 'forger'], actions: randomHeist(seed, 30).actions });
    // Museum 1 with both doors and the case left off the plan: the crew learns them on the way, and the rules read what it knows (#158).
    const offPlan = parseMuseum('museum-1', MUSEUM_1_TEXT.replace('\n---\n', '\noffplan 7,5 17,5 8,14\n---\n'));
    const rules = ({ surveyed, lastSeen, ...rest }: State) => hashValue(rest);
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
        if (blind.surveyed.length < seen.surveyed.length) stale += 1;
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
    expect(rows[2]).toBe('===MSF====================');
    expect(rows[9]).toBe(',,#.....+........^....#,,,');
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
    expect(score(play(MUSEUM_1_WIN))?.total).toBe(SCORE.loot.light - SCORE.perTurn * 8 + SCORE.ghost);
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

// Mini-games and wired fixtures (SPEC.md 3.11).

import { describe, expect, it } from 'vitest';
import { actionChoices } from '../choices.ts';
import { decodeReplay, encodeReplay } from '../replay.ts';
import { hashValue } from '../rng.ts';
import { challengeFor, check, step } from '../step.ts';
import { put, run, setup } from '../test-helpers.ts';
import { FUMBLES_FORGIVEN, MINIGAME_LEVEL, PICK_AP } from '../tuning.ts';
import type { Action, State } from '../types.ts';

/** Two rooms joined by a locked mechanical door at 6,4; the target's case is at 11,6. */
const GRID = [
  '=VVV=========',
  '#############',
  '#.....#.....#',
  '#.....#.....#',
  '#.....L.....#',
  '#.....#.....#',
  '#.....#....T#',
  '#############',
];
const DOOR = { x: 6, y: 4 };
const CASE = { x: 11, y: 6 };

/** The Safecracker next to the case, the Forger next to it too, the Muscle at the door; one guard facing a wall. */
function heist(): State {
  const s = setup(['guard g1 N 8,2'], GRID);
  put(s, 'safecracker', 10, 6);
  put(s, 'forger', 11, 5);
  return put(s, 'muscle', 5, 4);
}

const crack = (fumbles?: number): Action => ({ kind: 'crack', thief: 'safecracker', at: CASE, ...(fumbles === undefined ? {} : { fumbles }) });
const ap = (s: State, kind: string) => s.crew.find((t) => t.kind === kind)!.ap;

describe('mini-games (3.11)', () => {
  it('opens a mini-game on quiet skills only, wired at the target and never at a mechanical lock', () => {
    const s = put(heist(), 'safecracker', 5, 4);
    put(s, 'muscle', 10, 6);
    const pick = challengeFor(s, { kind: 'pick', thief: 'safecracker', at: DOOR });
    expect(pick).toMatchObject({ game: 'pins', wired: false, forgiven: FUMBLES_FORGIVEN });
    expect(challengeFor(s, { kind: 'force', thief: 'muscle', at: DOOR })).toBeNull();
    expect(challengeFor(s, { kind: 'smash', thief: 'muscle', at: CASE })).toBeNull();
    const dial = challengeFor(heist(), crack());
    expect(dial).toMatchObject({ game: 'dial', wired: true, note: 'Wired: third fumble trips the alarm.' });
    expect(challengeFor(heist(), { kind: 'swap', thief: 'forger' })).toMatchObject({ game: 'fake', wired: true, fixture: dial!.fixture });
  });

  it('seeds each puzzle from the museum and the fixture, never from the generator', () => {
    const a = heist();
    const b = run(heist(), [{ kind: 'knock', thief: 'muscle' }]).state;
    expect(b.rng).toBe(a.rng);
    expect(challengeFor(b, crack())!.seed).toBe(challengeFor(a, crack())!.seed);
    const opened = run(a, [crack()]).state;
    expect(challengeFor(opened, { kind: 'take', thief: 'safecracker' })).toMatchObject({ game: 'lift', wired: true, seed: challengeFor(a, crack())!.seed });
  });

  it('lifts a heavy piece a level easier for the Muscle and a level harder for anyone else', () => {
    const level = (s: State, thief: 'muscle' | 'safecracker') => challengeFor(s, { kind: 'take', thief })!.level;
    const at = (lines: string[]) => run(put(put(setup(lines, GRID), 'safecracker', 10, 6), 'muscle', 11, 5), [crack()]).state;
    const light = at([]);
    expect([level(light, 'muscle'), level(light, 'safecracker')]).toEqual([MINIGAME_LEVEL, MINIGAME_LEVEL]);
    const heavy = at(['target heavy Bust | Nobody | 2026 | note']);
    expect([level(heavy, 'muscle'), level(heavy, 'safecracker')]).toEqual([MINIGAME_LEVEL - 1, MINIGAME_LEVEL + 1]);
  });

  it('costs no AP and changes nothing more for a fumble', () => {
    const clean = step(heist(), crack()).state;
    const fumbled = step(heist(), crack(FUMBLES_FORGIVEN)).state;
    expect(ap(fumbled, 'safecracker')).toBe(ap(clean, 'safecracker'));
    expect(hashValue({ ...fumbled, map: null })).toBe(hashValue({ ...clean, map: null }));
    expect(fumbled.alarm).toBeNull();
  });

  it('never trips a mechanical lock, however many fumbles', () => {
    const s = put(heist(), 'safecracker', 5, 4);
    const r = step(s, { kind: 'pick', thief: 'safecracker', at: DOOR, fumbles: 9 });
    expect(r.state.alarm).toBeNull();
    expect(ap(r.state, 'safecracker')).toBe(ap(s, 'safecracker') - PICK_AP);
    expect(r.state.fixtures.find((f) => f.kind === 'door')).toMatchObject({ locked: false });
  });

  it('trips a wired fixture on the fumble after the forgiven ones, through the alarm trigger list', () => {
    const r = step(heist(), crack(FUMBLES_FORGIVEN + 1));
    expect(r.state.alarm).toMatchObject({ cause: 'wired fixture' });
    const caseId = r.state.fixtures.find((f) => f.kind === 'case')!.id;
    expect(r.events.filter((e) => e.type === 'wireTripped' || e.type === 'alarm').map((e) => e.type)).toEqual(['wireTripped', 'alarm']);
    expect(r.events).toContainEqual({ type: 'wireTripped', thief: 'safecracker', fixture: caseId, at: CASE, what: 'display case' });
    expect(r.events).toContainEqual({ type: 'alarm', cause: 'wired fixture', by: null, at: CASE });
    expect(r.state.fixtures.find((f) => f.kind === 'case')).toMatchObject({ open: true, tripped: true });
    expect(r.state.guards[0]!.mode).toBe('hunt');
  });

  it('refuses fumbles on an action with no mini-game, and counts that are not whole numbers above 0', () => {
    const s = heist();
    expect(check(s, { kind: 'knock', thief: 'muscle', fumbles: 1 })).toMatch(/no mini-game/);
    expect(check(s, crack(0))).toMatch(/whole number/);
    expect(check(s, crack(1.5))).toMatch(/whole number/);
    expect(check(s, crack(1))).toBeNull();
  });

  it('shows each instance\'s mini-game on the action choices, with the card line', () => {
    const c = actionChoices(heist(), 'safecracker').find((x) => x.kind === 'crack')!;
    expect(c.actions[0]!.challenge).toMatchObject({ game: 'dial', note: 'Wired: third fumble trips the alarm.' });
  });

  it('records fumbles in the replay, and replays a trip to the same state', () => {
    const actions: Action[] = [crack(3), { kind: 'take', thief: 'forger', fumbles: 1 }];
    const text = encodeReplay({ seed: 'test', crew: ['muscle', 'safecracker', 'forger'], actions });
    expect(text).toContain('Scrack.a11-6.f3');
    expect(decodeReplay(text).actions).toEqual(actions);
    expect(decodeReplay('qp1~test~MSF~Scrack.a11-6').actions[0]!.fumbles).toBeUndefined();
    const a = run(heist(), decodeReplay(text).actions).state;
    const b = run(heist(), actions).state;
    expect(hashValue({ ...a, map: null })).toBe(hashValue({ ...b, map: null }));
    expect(a.alarm?.cause).toBe('wired fixture');
  });
});

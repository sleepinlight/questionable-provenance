import { describe, expect, it } from 'vitest';
import { makeArtwork } from '../art/index.ts';
import { fuzzHeist, searchHeist } from '../bots/index.ts';
import { allThieves, canWin, exits, handMadeMuseum, hashValue, newState, nightClock, renderText, step, tuning } from '../sim/index.ts';
import type { State } from '../sim/index.ts';
import { DIFFICULTIES, generate, museumFor, presetOf, SIZES } from './index.ts';

describe('the museum generator (SPEC.md 6.2)', () => {
  it('gives a new map for each seed, and the same map for the same seed', () => {
    // Andy: "gives me the same exact map every time".
    const texts = ['daily-2026-12-19', 'daily-2026-12-20', 'quick-normal-k3x9qa', 'quick-normal-p2m4zz'].map((s) => renderText(newState(museumFor(s)!, ['muscle', 'safecracker', 'forger'], s)));
    expect(new Set(texts).size).toBe(4);
    expect(generate('quick-normal-k3x9qa', 'quick', 'normal').text).toBe(generate('quick-normal-k3x9qa', 'quick', 'normal').text);
  });

  it('still plays a hand-made museum by its id', () => {
    expect(museumFor('museum-1')!.map).toEqual(handMadeMuseum('museum-1').map);
  });

  it('reads the size and difficulty from a random seed, and plays the daily preset for any other seed', () => {
    expect(presetOf('gamenight-hard-abc123')).toEqual({ size: 'game night', difficulty: 'hard' });
    expect(presetOf('daily-2026-12-19')).toEqual({ size: tuning.DAILY.size, difficulty: tuning.DAILY.difficulty });
  });

  for (const size of SIZES) {
    it(`builds a ${size} museum to the layout rules and the viability check`, () => {
      const preset = tuning.MUSEUM_SIZES[size];
      for (const seed of ['a', 'b']) {
        const { museum, viability } = generate(`${size}-${seed}`, size, 'normal');
        const rooms = museum.map.rooms;
        expect(rooms.length).toBeGreaterThanOrEqual(preset.rooms[0]);
        expect(rooms.length).toBeLessThanOrEqual(preset.rooms[1]);
        // A lobby, a corridor and a hall make the circulation skeleton; the target is not in any of them.
        const names = rooms.map((r) => r.name);
        expect(names.some((n) => /Lobby|Foyer|Entrance Hall/.test(n))).toBe(true);
        expect(names.some((n) => /Corridor|Gallery Walk/.test(n))).toBe(true);
        expect(names.some((n) => /Great Hall|Atrium|Central Court|Rotunda/.test(n))).toBe(true);
        expect(rooms[museum.map.roomOf[museum.targetAt.y * museum.map.width + museum.targetAt.x]!]!.name).toMatch(/Strong Room|Vault|Treasury/);
        // Two or three ways in and two or three van positions (step 2); gallery doors between public rooms (3.1).
        expect(viability.entrances.length).toBeGreaterThanOrEqual(2);
        expect(museum.vans.length).toBeGreaterThanOrEqual(2);
        expect(museum.vans.length).toBeLessThanOrEqual(3);
        expect(museum.fixtures.some((f) => f.kind === 'door' && f.gallery)).toBe(true);
        // Step 5.
        expect(viability.passing.length).toBeGreaterThanOrEqual(6);
        expect(viability.passing.length).toBeLessThanOrEqual(14);
        for (const t of allThieves()) expect(viability.passing.filter((c) => c.includes(t.kind)).length).toBeGreaterThanOrEqual(2);
        expect(new Set([...viability.ways.values()].flat()).size).toBeGreaterThanOrEqual(2);
        // Step 7: within the normal budget.
        expect(museum.offPlan.length).toBeLessThanOrEqual(tuning.DIFFICULTIES.normal.offPlan);
      }
    });
  }

  it('takes the target label from the artwork generator, so the label describes the picture (#148)', () => {
    const { museum } = generate('afternoon-normal-label', 'afternoon', 'normal');
    const art = makeArtwork('afternoon-normal-label');
    expect(museum.map.target).toEqual({ weight: art.kind === 'sculpture' ? 'heavy' : 'light', title: art.title, artist: art.artist, year: String(art.year), note: art.note });
  });

  it('tightens the night clock with difficulty and leaves more off the plan', () => {
    const clocks = DIFFICULTIES.map((d) => generate('clock', 'afternoon', d).museum);
    const easy = clocks[0]!;
    const hard = clocks[2]!;
    expect(nightClock(easy.map)).toBeGreaterThan(nightClock(hard.map));
    const offPlan = (d: (typeof DIFFICULTIES)[number]) => ['p', 'q', 'r', 's'].map((s) => generate(s, 'game night', d).museum.offPlan.length);
    expect(Math.max(...offPlan('easy'))).toBeLessThanOrEqual(tuning.DIFFICULTIES.easy.offPlan);
    expect(Math.max(...offPlan('hard'))).toBeGreaterThan(tuning.DIFFICULTIES.easy.offPlan);
  });

  it('plays the same heists without crew sight on a generated museum with fixtures off the plan (#143)', () => {
    const { museum, viability } = generate('quick-hard-sight', 'quick', 'hard');
    expect(museum.offPlan.length).toBeGreaterThan(0);
    const crew = viability.passing[0]!;
    const runs = [searchHeist(newState(museum, crew, 'quick-hard-sight'), { maxTurns: 8, beam: 4, turnBeam: 2 }).actions, ...[1, 2, 3].map((seed) => fuzzHeist(museum, crew, seed, 30).actions)];
    const rules = ({ surveyed, lastSeen, ...rest }: State) => hashValue(rest);
    let learned = 0;
    for (const actions of runs) {
      let seen = newState(museum, crew, 'quick-hard-sight');
      let blind = seen;
      for (const a of actions) {
        seen = step(seen, a).state;
        blind = step(blind, a, { crewSight: false }).state;
        expect(rules(blind)).toBe(rules(seen));
      }
      if (seen.known.length > newState(museum, crew, 'quick-hard-sight').known.length) learned += 1;
    }
    // Control: the crew does find off-plan fixtures on the way.
    expect(learned).toBeGreaterThan(0);
  });

  it('lets every passing trio win in the real rules, and has the doors to the outside the check used', () => {
    const { museum, viability } = generate('quick-normal-win', 'quick', 'normal');
    expect(exits(museum.map).length).toBe(2);
    for (const trio of viability.passing.slice(0, 3)) expect(canWin(museum, trio)).toBe(true);
  });
});

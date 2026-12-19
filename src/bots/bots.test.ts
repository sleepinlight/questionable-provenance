import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeReplay, encodeReplay, handMadeMuseum, newState, parseMuseum, step, type ThiefKind } from '../sim/index.ts';
import { funMetrics, measureMuseum, readHeist, seatings, type BotRunner } from './fun.ts';
import { checkStep } from './invariants.ts';
import { fuzz } from './random.ts';
import { replayState } from './replay.ts';
import { searchHeist } from './search.ts';

const museum = handMadeMuseum('museum-1');

describe('search bot', () => {
  it('wins museum 1 with Muscle and Safecracker as fast as the hand-written replay, and its replay plays back to the win', () => {
    const r = searchHeist(newState(museum, ['muscle', 'safecracker', 'forger'], 'museum-1'));
    expect(r.won).toBe(true);
    expect(r.state.turn).toBeLessThanOrEqual(8);
    const replay = encodeReplay({ seed: 'museum-1', crew: ['muscle', 'safecracker', 'forger'], actions: r.actions });
    const played = replayState(museum, decodeReplay(replay));
    expect(played.status).toBe('won');
    expect(played.turn).toBe(r.state.turn);
  }, 30_000);

  // A post guard watches the case and nobody but the Grifter crosses its cone
  // unseen. The ghost win needs him to keep chatting it round while the others
  // reach the case behind its back (#102).
  it('wins the Grifter test room as a ghost by chatting the guard round', () => {
    const room = parseMuseum('grifter-test', readFileSync(new URL('../sim/test-museums/grifter-test.txt', import.meta.url), 'utf8'));
    const crew: ThiefKind[] = ['grifter', 'safecracker', 'muscle'];
    const r = searchHeist(newState(room, crew, 'grifter-test'));
    expect(r.won).toBe(true);
    expect(r.state.alarm).toBeNull();
    expect(r.actions.some((a) => a.kind === 'chat')).toBe(true);
    expect(replayState(room, decodeReplay(encodeReplay({ seed: 'grifter-test', crew, actions: r.actions }))).status).toBe('won');
  }, 30_000);

  // #154's test museum, but the cleaner walks the whole one-tile corridor to
  // the case and back, round through the cupboard at 4,3. Nobody can pass it
  // in the corridor. Starting in the cupboard, a thief can hold it there by
  // standing in the doorway; starting at the case end, the crew must wait off
  // its route until it turns into the cupboard (#156).
  it.each([
    ['from the cupboard', 'S 4,3 4,6 9,6'],
    ['from the case end', 'W 9,6 4,6 4,3'],
  ])('wins when night staff walk the whole of the only corridor, %s', (_, route) => {
    const corridor = parseMuseum(
      'corridor',
      [
        'target light Test | Nobody | 2026 | note',
        `staff c1 cleaner ${route}`,
        '---',
        '=VVV=========',
        ',,,,,,,,,,,,,',
        '#.###########',
        '#.##.########',
        '#.##.########',
        '#.##.########',
        '#.........T##',
        '#############',
      ].join('\n'),
    );
    const crew: ThiefKind[] = ['forger', 'muscle', 'safecracker'];
    const r = searchHeist(newState(corridor, crew, 'corridor'));
    expect(r.won).toBe(true);
    expect(replayState(corridor, decodeReplay(encodeReplay({ seed: 'corridor', crew, actions: r.actions }))).status).toBe('won');
  }, 30_000);
});

describe('fun metrics', () => {
  it('reads the hand-written museum 1 win: service door picked, case cracked, one close call, gap of 1 tile', () => {
    const replay = decodeReplay(
      'qp1~museum-1~MSF~Smove.pEEES_Smove.pSS_end_Spick.a7-5_end_Smove.pSSSS_Smove.pWWS_end_Smove.pSSEE_Smove.pSSS_end_Scrack.a8-14_end_Stake_Smove.pNNWW_end_Smove.pNNNN_Smove.pEENN_end_Smove.pNNNN_Smove.pWWN',
    );
    // On turn 6 the gallery guard walks to 8,12, two tiles from the Safecracker at 7,14,
    // then she walks past it through 7,12, one tile away.
    expect(readHeist(museum, replay.crew, replay.actions)).toEqual({
      won: true,
      turns: 8,
      route: 'door 7,5 by pick; case by crack; g1 avoided; g2 avoided',
      wayIn: 'door 7,5',
      closeCalls: 1,
      tightest: 1,
      ghost: true,
      clockLeft: 12, // 19 on the clock (30 scaled to 26 by 18), 7 turns ended
    });
  });

  it('fails a museum no crew wins and leaves metrics that need later issues unmeasured', () => {
    const rows = funMetrics({
      museum: 'museum-x',
      crews: [{ crew: ['muscle'], fastest: null, noGuards: 6 }],
      wins: [],
      fastest: null,
      noGuards: 6,
      searches: 2,
      luck: { heists: 100, won: 0 },
    });
    const verdict = (metric: string) => rows.find((r) => r.metric === metric)!.verdict;
    expect(verdict('Winnable')).toBe('out of range');
    expect(verdict('Ghost rate')).toBe('out of range');
    // All six thieves exist since #9, so crew spread is measured: no trio wins, so it is out of range.
    expect(verdict('Crew spread')).toBe('out of range');
    expect(verdict('Dominance')).toBe('not yet measurable');
    expect(verdict('Luck')).toBe('healthy');
  });

  it('checks the median winning heist against 18 to 25 turns, flagged only on tutorial museums', () => {
    const win = (turns: number) => ({ crew: ['muscle'], actions: [], replay: '', reading: { won: true, turns, route: `r${turns}`, wayIn: 'door', closeCalls: 1, tightest: 1, ghost: true, clockLeft: 6 } });
    const length = (museum: string, turns: number[]) =>
      funMetrics({ museum, crews: [{ crew: ['muscle'], fastest: 8, noGuards: 6 }], wins: turns.map(win), fastest: 8, noGuards: 6, searches: 1, luck: { heists: 1, won: 0 } }).find(
        (r) => r.metric === 'Heist length',
      )!;
    // Median 20 is in range; the mean, 16.7, is not.
    expect(length('museum-x', [8, 20, 22]).verdict).toBe('healthy');
    expect(length('museum-x', [17, 17, 30]).verdict).toBe('out of range');
    expect(length('museum-x', [26]).verdict).toBe('out of range');
    expect(length('museum-1', [8, 9]).range).toContain('flagged only on tutorial museums');
  });

  it('judges Clumsy hands against 20% to 60% of wins kept, inclusive, and not when unmeasured', () => {
    const clumsy = (k?: { wins: number; kept: number }) =>
      funMetrics({ museum: 'museum-x', crews: [], wins: [], fastest: null, noGuards: null, searches: 0, luck: { heists: 1, won: 0 }, ...(k ? { clumsy: { ...k, wired: k.wins } } : {}) }).find(
        (r) => r.metric === 'Clumsy hands',
      )!.verdict;
    expect([clumsy({ wins: 5, kept: 1 }), clumsy({ wins: 5, kept: 3 })]).toEqual(['healthy', 'healthy']);
    expect([clumsy({ wins: 5, kept: 4 }), clumsy({ wins: 6, kept: 1 }), clumsy({ wins: 3, kept: 0 })]).toEqual(['out of range', 'out of range', 'out of range']);
    expect(clumsy({ wins: 0, kept: 0 })).toBe('out of range');
    expect(clumsy()).toBe('not yet measurable');
  });
});

describe('fun metrics: waiting (#144)', () => {
  it('counts waiting for night staff: the run it compares against has no staff either', async () => {
    // No guards. A cleaner steps out of a cupboard into the one-tile corridor
    // to the case, so the crew waits for it; with staff left in, both runs
    // were the same and waiting read 0.
    const mop = parseMuseum(
      'mop',
      [
        'target light Test | Nobody | 2026 | note',
        'staff c1 cleaner S 4,3 4,6',
        '---',
        '=VVV=========',
        ',,,,,,,,,,,,,',
        '#.###########',
        '#.##.########',
        '#.##.########',
        '#.##.########',
        '#.........T##',
        '#############',
      ].join('\n'),
    );
    const m = await measureMuseum(mop, [['forger', 'muscle', 'safecracker']], { maxSearches: 0, randomHeists: 0 });
    expect(m.fastest).not.toBeNull();
    expect(m.noGuards).toBeLessThan(m.fastest!);
  });
});

describe('fun metrics: seating (#99)', () => {
  it('tries the crew as listed first, then every other seating exactly once', () => {
    const orders = seatings(['forger', 'muscle', 'safecracker']);
    expect(orders[0]).toEqual(['forger', 'muscle', 'safecracker']);
    expect(orders).toHaveLength(6);
    expect(new Set(orders.map((o) => o.join())).size).toBe(6);
    expect(orders.every((o) => [...o].sort().join() === 'forger,muscle,safecracker')).toBe(true);
  });
});

describe('fun metrics: playing in parallel (#143)', () => {
  it('reports the same as playing one at a time when searches finish out of order', async () => {
    // Two ways in, so route searches wall each one up in turn.
    const lab = parseMuseum(
      'two-doors',
      ['target light Test | Nobody | 2026 | note', 'room a Lab', 'guard g1 W 5,5 1,5', '---', 'VVV======', ',,,,,,,,,', '#+####+,,', '#aaaaaa#,', '#aaaaaa#,', '#aaaaaa#,', '#aaTaaa#,', '########,'].join('\n'),
    );
    const crews: ThiefKind[][] = [['forger', 'muscle', 'safecracker'], ['safecracker', 'forger', 'muscle']];
    const options = { maxSearches: 8, randomHeists: 400 };
    // Each job waits less than the one before, so the last one sent finishes first;
    // one aborted while it waits never plays.
    let sent = 0;
    const later = <T>(play: () => T, signal?: AbortSignal) =>
      new Promise<T>((done, fail) => {
        const timer = setTimeout(() => done(play()), Math.max(0, 40 - 2 * sent++));
        signal?.addEventListener('abort', () => {
          clearTimeout(timer);
          fail(signal.reason);
        });
      });
    const shuffled: BotRunner = { parallel: 3, search: (s, o, _, signal) => later(() => searchHeist(s, o), signal), fuzz: (o) => later(() => fuzz(o)) };
    const one = await measureMuseum(lab, crews, options);
    expect(one.wins.length).toBeGreaterThan(1);
    expect(one.luck.won).toBeGreaterThan(0);
    expect(await measureMuseum(lab, crews, options, shuffled)).toEqual(one);
  }, 60_000);
});

describe('fuzz', () => {
  it('plays 100 random heists clean, and the random bot reaches the target', () => {
    const r = fuzz({ museum, crews: [['muscle', 'safecracker', 'forger'], ['forger', 'safecracker', 'muscle']], heists: 100, maxTurns: 60 });
    expect(r.failures).toEqual([]);
    expect(r.outcomes.won + r.outcomes.lost + r.outcomes.capped).toBe(100);
    expect(r.actions.take).toBeGreaterThan(0);
  }, 30_000);

  it('plays the Acrobat clean through vents, a skylight and a cycling laser', () => {
    // Climb point, vent and beam all close to the van, so random play uses them (#8).
    const lab = parseMuseum(
      'acrobat-lab',
      [
        'target light Test | Nobody | 2026 | note',
        'room a Lab',
        'laser dark 1 1 1,4 2,4 3,4 4,4 5,4',
        'vent 1,3 5,5',
        'skylight 3,1 5,3',
        'guard g1 W 5,3 1,3',
        '---',
        'VVV======',
        ',,,,,,,,,',
        '#+#####,,',
        '#aaaaa#,,',
        '#aaaaa#,,',
        '#:BTQa#,,',
        '#######,,',
      ].join('\n'),
    );
    const r = fuzz({ museum: lab, crews: [['acrobat', 'muscle', 'safecracker'], ['acrobat', 'forger', 'muscle']], heists: 300, maxTurns: 60 });
    expect(r.failures).toEqual([]);
    expect(r.actions.crawl).toBeGreaterThan(0);
    expect(r.actions.climb).toBeGreaterThan(0);
  }, 60_000);

  it('catches a step that puts a thief in a wall without spending AP', () => {
    const before = newState(museum, ['muscle', 'safecracker', 'forger'], 'museum-1');
    const text = JSON.stringify(before);
    const action = { kind: 'move', thief: 'safecracker', path: ['E' as const] };
    const { state: after, events } = step(before, action);
    const broken = { ...after, crew: after.crew.map((t) => (t.kind === 'safecracker' ? { ...t, pos: { x: 2, y: 5 }, ap: 2 } : t)) };
    const rules = checkStep(before, text, action, broken, events, 2).map((v) => v.rule);
    expect(rules).toContain('terrain');
    expect(rules).toContain('ap');
    expect(checkStep(before, text, action, after, events, 2)).toEqual([]);
  });
});

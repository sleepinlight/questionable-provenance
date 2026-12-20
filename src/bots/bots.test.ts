import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allThieves, decodeReplay, encodeReplay, handMadeMuseum, newState, nightClock, parseMuseum, step, type ThiefKind } from '../sim/index.ts';
import { chaseHeist, funMetrics, measureMuseum, readHeist, seatings, type BotRunner } from './fun.ts';
import { checkStep } from './invariants.ts';
import { fuzz } from './random.ts';
import { replayState } from './replay.ts';
import { searchHeist } from './search.ts';

const museum = handMadeMuseum('museum-1');

describe('search bot', () => {
  it('wins museum 1 as a ghost before the night clock runs out, and its replay plays back to the win', () => {
    const r = searchHeist(newState(museum, ['muscle', 'safecracker', 'forger'], 'museum-1'));
    expect(r.won).toBe(true);
    expect(r.state.alarm).toBeNull();
    expect(r.state.turn).toBeLessThanOrEqual(nightClock(museum.map));
    const replay = encodeReplay({ seed: 'museum-1', crew: ['muscle', 'safecracker', 'forger'], actions: r.actions });
    const played = replayState(museum, decodeReplay(replay));
    expect(played.status).toBe('won');
    expect(played.turn).toBe(r.state.turn);
  }, 60_000);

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
  it('reads a museum 1 win through the service door: door forced, case smashed, two close calls, gap of 1 tile', () => {
    const replay = decodeReplay(
      'qp1~museum-1~MSF~Mmove.pSSS_Mmove.pWWW_end_Mmove.pW_end_Mforce.a7-5_Mmove.pSSS_end_Mmove.pSSS_Mmove.pWWS_end_Mmove.pSES_Mmove.pS_end_Mmove.pEEE_Mmove.pEE_end_Mmove.pESE_Mmove.pESS_end_Mmove.pE_Msmash.a15-18_end_Mtake_Mmove.pW_end_end_Mmove.pNNE_Mmove.pNNN_end_Mmove.pEEN_Mmove.pNWW_end_end_Mmove.pWWN_Mmove.pNWW_end_Mmove.pWWW_Mmove.pWNN_end_Mmove.pNNN_Mmove.pNNE_end_Mmove.pEEE',
    );
    // The force and the smash are loud but nobody sees the evidence, so the win is still a ghost.
    expect(readHeist(museum, replay.crew, replay.actions)).toEqual({
      won: true,
      turns: 17,
      route: 'door 7,5 by force; case by smash; g1 avoided; g2 avoided',
      wayIn: 'door 7,5',
      closeCalls: 2,
      tightest: 1,
      ghost: true,
      clockLeft: 5, // 21 on the clock (30 scaled by 48 of 68), 16 turns ended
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

describe('fun metrics: crew spread', () => {
  it('allows every trio to win the tutorial, but not another museum', () => {
    const kinds = allThieves().map((t) => t.kind);
    const trios = kinds.flatMap((a, i) => kinds.slice(i + 1).flatMap((b, j) => kinds.slice(i + j + 2).map((c) => [a, b, c])));
    const spread = (museum: string, winners: number) =>
      funMetrics({ museum, crews: trios.map((crew, i) => ({ crew, fastest: i < winners ? 9 : null, noGuards: 7 })), wins: [], fastest: 9, noGuards: 7, searches: 1, luck: { heists: 1, won: 0 } }).find(
        (r) => r.metric === 'Crew spread',
      )!.verdict;
    expect(trios).toHaveLength(20);
    expect(spread('museum-1', 20)).toBe('healthy');
    expect(spread('museum-x', 20)).toBe('out of range');
    expect(spread('museum-x', 14)).toBe('healthy');
    // Too few winning trios is still out of range on the tutorial.
    expect(spread('museum-1', 5)).toBe('out of range');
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

describe('the chase row (3.6)', () => {
  it('replays a win with the police arriving early: one turn before the escape the holder runs and wins, three turns before they are still inside', () => {
    // Museum 1's checked-in win (src/sim/museums/wins.ts).
    const win = decodeReplay('qp1~museum-1~MSF~Smove.pEEEE_Smove.pESSS_end_Smove.pSSES_Smove.pSSS_end_end_Smove.pWSSW_Smove.pWSS_end_Smove.pSWSS_Smove.pEES_end_Scrack.a15-18_end_Smove.pNW_Stake_end_end_Smove.pW_end_end_Smove.pNNEN_Smove.pNNEE_end_Smove.pNNEN_Smove.pNNNW_end_Smove.pNNNN_Smove.pNWWW_end_Smove.pW');
    const m = handMadeMuseum('museum-1');
    expect(chaseHeist(m, win.crew, win.actions, 1)).toEqual({ getaway: true, won: true });
    expect(chaseHeist(m, win.crew, win.actions, 3)).toEqual({ getaway: false, won: false });
  });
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

  it('plays the getaway chase clean, and every getaway ends (3.6)', () => {
    // Close to the van behind hedges, so heists reach the police with the piece in hand (#76).
    const yard = parseMuseum('getaway', readFileSync(new URL('../sim/test-museums/getaway.txt', import.meta.url), 'utf8'));
    const crews = [['muscle', 'safecracker', 'forger'], ['hacker', 'muscle', 'grifter'], ['safecracker', 'acrobat', 'muscle']];
    const r = fuzz({ museum: yard, crews, heists: 600, maxTurns: 60, chase: 'half' });
    expect(r.failures).toEqual([]);
    expect(r.outcomes.capped).toBe(0);
    expect(r.getaways.won).toBeGreaterThan(0);
    expect(r.getaways.lost).toBeGreaterThan(0);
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

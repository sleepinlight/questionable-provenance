// The Acrobat, lasers, vents and skylights (#8), on the skylight test museum.

import { describe, expect, it } from 'vitest';
import { newState, parseMuseum } from '../museum.ts';
import SKYLIGHT from '../test-museums/skylight.txt?raw';
import { check, legalActions } from '../step.ts';
import { renderText } from '../text.ts';
import { end, move, put, run, setup } from '../test-helpers.ts';
import type { Action, State } from '../types.ts';

const at = (x: number, y: number) => ({ x, y });
const crawl = (x: number, y: number): Action => ({ kind: 'crawl', thief: 'acrobat', at: at(x, y) });
const climb = (x: number, y: number): Action => ({ kind: 'climb', thief: 'acrobat', at: at(x, y) });

function start(): State {
  return newState(parseMuseum('skylight', SKYLIGHT), ['acrobat', 'muscle', 'safecracker'], 'skylight');
}

/** The Acrobat's route: round to the climb point, in by skylight, through the duct and the beam, smash, take, and back out. */
export const ROUTE: Action[] = [
  move('acrobat', 'SSEEE'), move('acrobat', 'EEEEE'), end,
  move('acrobat', 'EEEEE'), move('acrobat', 'EEEEE'), end,
  move('acrobat', 'SSSSS'), move('acrobat', 'SSSS'), end,
  climb(19, 12), move('acrobat', 'WWWWW'), end,
  move('acrobat', 'WWS'), crawl(3, 11), end,
  move('acrobat', 'SSEEE'), { kind: 'smash', thief: 'acrobat', at: at(6, 14) }, end,
  { kind: 'take', thief: 'acrobat' }, move('acrobat', 'NNWWW'), end,
  crawl(12, 13), move('acrobat', 'EEEEE'), end,
  move('acrobat', 'NEE'), climb(21, 12), end,
  move('acrobat', 'NNNNN'), move('acrobat', 'NNNNN'), end,
  move('acrobat', 'WWWWW'), move('acrobat', 'WWWWW'), end,
  move('acrobat', 'WWWWW'), move('acrobat', 'WN'),
];

describe('acrobat', () => {
  it('is the only thief who climbs, crawls or enters a lit beam', () => {
    let s = start();
    s = run(s, [move('acrobat', 'SSEEE')]).state;
    expect(legalActions(s).some((a) => a.kind === 'climb' || a.kind === 'crawl')).toBe(false);
    // A lit beam stops everyone else at its edge; the Acrobat walks through.
    const lab = setup(['laser lit 2 2 1,2'], ['VVV', '...', '...', '..T'], ['acrobat', 'muscle', 'safecracker']);
    expect(check(lab, move('muscle', 'SS'))).toMatch(/cannot enter/);
    expect(check(lab, move('acrobat', 'ESS'))).toBeNull();
  });

  it('trips the alarm when a beam lights under anyone else, and never under her', () => {
    const lab = setup(['laser dark 2 1 1,2'], ['VVV', '...', '...', '..T'], ['acrobat', 'muscle', 'safecracker']);
    const { state } = run(lab, [move('muscle', 'SS'), end]);
    expect(state.alarm?.cause).toBe('laser');
    const safe = run(lab, [move('acrobat', 'ESS'), end]).state;
    expect(safe.alarm).toBeNull();
  });

  it('wins the skylight museum by her route without the alarm', () => {
    const { state, events } = run(start(), ROUTE);
    expect(state.status).toBe('won');
    expect(state.alarm).toBeNull();
    expect(events.filter((e) => e.type === 'crawled')).toHaveLength(2);
    expect(events.filter((e) => e.type === 'climbed')).toHaveLength(2);
  });

  it('startles the lobby guard for anyone who walks in the front door, and starts the alarm if they stay', () => {
    const s = put(start(), 'muscle', 14, 3);
    const inside = run(s, [move('muscle', 'SS')]).state;
    expect(inside.alarm).toBeNull();
    expect(run(inside, [end]).state.alarm?.cause).toBe('close look');
  });

  it('prints its museum as text', () => {
    expect(renderText(start())).toContain('!');
  });
});

// The getaway chase (#76, SPEC 3.6): who runs when the police arrive, a run
// made and a run missed, the score of a win by chase, and that with the chase
// off the police still lose the heist as before.

import { describe, expect, it } from 'vitest';
import { actionChoices } from '../choices.ts';
import { parseMuseum, newState } from '../museum.ts';
import { decodeReplay, encodeReplay } from '../replay.ts';
import { hashValue } from '../rng.ts';
import { score } from '../score.ts';
import { challengeFor, check, legalActions, step } from '../step.ts';
import { end, move, put, setup } from '../test-helpers.ts';
import { SCORE } from '../tuning.ts';
import type { Action, State } from '../types.ts';
import { playerView } from '../view.ts';
import GETAWAY from '../test-museums/getaway.txt?raw';

// Van on the street, a row of hedges to vault, the target's case at 6,4.
const YARD = ['==VVV===', ',,,,,,,,', ',%%%%%,,', ',,,,,,,,', ',,,,,,T,'];

/** One turn before the police, with the Muscle holding the piece: 4 steps from the van over a hedge, the Safecracker 2, the Forger 7. */
function lastTurn(chase: boolean): State {
  const s = put(put(put(setup([], YARD), 'muscle', 5, 3), 'safecracker', 1, 1), 'forger', 7, 4);
  if (chase) s.chase = true;
  s.alarm = { police: 1, cause: 'night clock' };
  s.target = { at: null, holder: 'muscle' };
  return s;
}

const run = (thief: string, fumbles?: number): Action => ({ kind: 'run', thief, ...(fumbles ? { fumbles } : {}) });

describe('the police arrive (3.6)', () => {
  it('with the chase off, arrest everyone outside the van and lose the heist, as before the chase', () => {
    const r = step(lastTurn(false), end);
    expect(r.state.status).toBe('lost');
    expect(r.state.arrested).toEqual(['muscle', 'safecracker', 'forger']);
    expect(r.events.at(-1)).toEqual({ type: 'lost', reason: 'police' });
    expect(r.events.some((e) => e.type === 'getaway')).toBe(false);
  });

  it('with the chase on, start the getaway: thieves within range run, the holder last, and the police take the rest', () => {
    const r = step(lastTurn(true), end);
    expect(r.state.status).toBe('getaway');
    expect(r.state.runners).toEqual(['safecracker', 'muscle']);
    expect(r.state.arrested).toEqual(['forger']);
    expect(r.events.map((e) => e.type).slice(-3)).toEqual(['police', 'arrested', 'getaway']);
    expect(playerView(r.state).runners).toEqual(['safecracker', 'muscle']);
  });

  it('with the chase on, still lose at once when the holder is too far to run', () => {
    const s = put(lastTurn(true), 'muscle', 6, 3);
    s.target = { at: null, holder: 'forger' };
    const r = step(s, end);
    expect(r.state.status).toBe('lost');
    expect(r.state.arrested).toEqual(['muscle', 'safecracker', 'forger']);
    expect(r.state.runners).toBeUndefined();
  });

  it('leaves thieves in the van alone', () => {
    const r = step(put(lastTurn(true), 'safecracker', 3, 0), end);
    expect(r.state.runners).toEqual(['muscle']);
    expect(r.state.crew.map((t) => t.kind)).toEqual(['muscle', 'safecracker']);
  });
});

describe('the getaway (3.6)', () => {
  const getaway = () => step(lastTurn(true), end).state;

  it('offers only the next runner their run, which opens the one-try chase game', () => {
    const s = getaway();
    expect(legalActions(s)).toEqual([run('safecracker')]);
    expect(check(s, end)).toMatch(/police are here/);
    expect(check(s, move('safecracker', 'N'))).toMatch(/police are here/);
    expect(check(s, run('muscle'))).toMatch(/not their turn/);
    expect(check(s, run('safecracker', 2))).toMatch(/one try: one fumble at most/);
    expect(challengeFor(s, run('safecracker'))).toMatchObject({ game: 'run', once: true, wired: false, forgiven: 0, fixture: null });
    // The card lists the run only now, and every other action is off.
    const choices = actionChoices(s, 'safecracker');
    expect(choices.filter((c) => c.actions.length > 0).map((c) => c.kind)).toEqual(['run']);
    expect(choices.find((c) => c.kind === 'knock')?.why).toBe('the police are here: run for the van.');
    expect(actionChoices(lastTurn(true), 'safecracker').some((c) => c.kind === 'run')).toBe(false);
    expect(check(lastTurn(true), run('safecracker'))).toMatch(/only when the police arrive/);
  });

  it('a clean run reaches the van, vaulting the hedge; the holder reaching it wins, for less than a win before the police', () => {
    let r = step(getaway(), run('safecracker'));
    expect(r.state.crew.find((t) => t.kind === 'safecracker')!.pos).toEqual({ x: 2, y: 0 });
    expect(r.state.status).toBe('getaway');
    r = step(r.state, run('muscle'));
    expect(r.events.map((e) => e.type)).toEqual(['ran', 'moved', 'won']);
    expect(r.events[1]).toMatchObject({ type: 'moved', thief: 'muscle', path: [{ x: 5, y: 2 }, { x: 5, y: 1 }, { x: 5, y: 0 }, { x: 4, y: 0 }] });
    expect(r.state.status).toBe('won');
    expect(r.state.runners).toBeUndefined();
    const won = score(r.state)!;
    expect(won.parts).toContainEqual({ label: 'Getaway: police at the door', points: -SCORE.getaway });
    // The same heist won by the same thieves a moment before the police: only the getaway part differs.
    const before = score({ ...r.state, alarm: { police: 1, cause: 'night clock' } })!;
    expect(before.total - won.total).toBe(SCORE.getaway);
  });

  it('a stumble is an arrest: a runner without the piece costs score, the holder loses the heist', () => {
    let r = step(getaway(), run('safecracker', 1));
    expect(r.events.map((e) => e.type)).toEqual(['ran', 'arrested']);
    expect(r.state.arrested).toEqual(['forger', 'safecracker']);
    expect(r.state.status).toBe('getaway');
    const caught = step(r.state, run('muscle', 1));
    expect(caught.state.status).toBe('lost');
    expect(caught.events.at(-1)).toEqual({ type: 'lost', reason: 'arrested' });
    r = step(r.state, run('muscle'));
    expect(score(r.state)!.parts).toContainEqual({ label: '2 arrested', points: -2 * SCORE.arrested });
  });
});

// Two heists on the test museum, played with the chase on (the g after the crew), recorded by the random bot.
const CHASE_WON =
  'qp1~getaway~HMGg~Gmove.pS_Gmove.pEEES_end_Gmove.pNWW_Gmove.pEESS_Hmove.pESSS_Hmove.pSSEE_end_Gmove.pSSS_Gsmash.a8-6_Mmove.pSWW_Mmove.pEES_end_Mmove.pN_Gtake.f2_Mmove.pN_Gmove.pNNNN_end_Grun';
const CHASE_LOST =
  'qp1~getaway~MSFg~Smove.pSSSS_Smove.pSEES_Fmove.pES_Fmove.pEESS_Mmove.pESS_Mmove.pSSS_end_Mmove.pW_Fmove.pSSS_Fsmash.a8-6_end_Ftake_Fmove.pNNN_end_Frun.f1';

describe('getaway replays', () => {
  const museum = parseMuseum('getaway', GETAWAY);
  const play = (text: string) => {
    const r = decodeReplay(text);
    let s = newState(museum, r.crew, r.seed, { chase: r.chase });
    for (const a of r.actions) s = step(s, a).state;
    return s;
  };
  /** The same heist with the chase off: the runs never happen. */
  const chaseOff = (text: string) => {
    const r = decodeReplay(text);
    return encodeReplay({ seed: r.seed, crew: r.crew, actions: r.actions.filter((a) => a.kind !== 'run') });
  };

  it('record the chase in the replay and play back exactly', () => {
    expect(decodeReplay(CHASE_WON).chase).toBe(true);
    expect(encodeReplay(decodeReplay(CHASE_WON))).toBe(CHASE_WON);
    expect(decodeReplay('qp1~museum-1~MSF~end').chase).toBeUndefined();
    expect(() => decodeReplay('qp1~x~MSFq~end')).toThrow(/bad crew/);
    expect(play(CHASE_WON).status).toBe('won');
    expect(score(play(CHASE_WON))!.parts.map((p) => p.label)).toContain('Getaway: police at the door');
    expect(play(CHASE_LOST).status).toBe('lost');
    expect(play(CHASE_LOST).arrested).toEqual(['safecracker', 'muscle', 'forger']);
    expect(hashValue(play(CHASE_WON))).toBe(hashValue(play(CHASE_WON)));
  });

  it('end in a police loss with the chase off, as every replay from before the chase does', () => {
    for (const text of [CHASE_WON, CHASE_LOST]) {
      const s = play(chaseOff(text));
      expect(s.status).toBe('lost');
      expect(s.chase).toBeUndefined();
    }
  });
});

// The Grifter (section 4, #9): the staff disguise, how it ends, and chat,
// and the test room where he is the only clean way past a post guard.
// Crews are three (CREW_SIZE); the third thief waits in the van.

import { describe, expect, it } from 'vitest';
import roomText from './test-museums/grifter-test.txt?raw';
import { newState, parseMuseum } from './museum.ts';
import { decodeReplay } from './replay.ts';
import { check, step } from './step.ts';
import { end, move, put, run, setup } from './test-helpers.ts';
import type { Point, SimEvent, State } from './types.ts';
import { nextTurn, playerView } from './view.ts';
import { abilityChoices } from './choices.ts';

/** A 11 by 6 room under a strip of street. The target's case is at 11,7. */
const OPEN = [
  '=VVV=========',
  '#############',
  '#...........#',
  '#...........#',
  '#...........#',
  '#...........#',
  '#...........#',
  '#..........T#',
  '#############',
];

const at = (x: number, y: number): Point => ({ x, y });
const types = (events: SimEvent[]) => events.map((e) => e.type);
const guard = (state: State, id = 'g1') => state.guards.find((g) => g.id === id)!;
const chat = (x: number, y: number) => ({ kind: 'chat', thief: 'grifter', at: at(x, y) });
/** Open the target's case, so anyone next to it can take the target. */
const opened = (s: State) => {
  s.fixtures.find((f) => f.kind === 'case')!.open = true;
  return s;
};

describe('the disguise', () => {
  it('lets the Grifter walk up to a guard unseen, where anyone else gets a close look', () => {
    // Guard at a post facing west down the room.
    const s = put(setup(['guard g1 W 10,4'], OPEN, ['grifter', 'muscle', 'safecracker']), 'grifter', 2, 4);
    const r = run(s, [move('grifter', 'EEEE'), move('grifter', 'EEE')]);
    expect(r.state.crew[0]!.pos).toEqual(at(9, 4));
    expect(types(r.events)).toEqual(['moved', 'moved']);
    // The Muscle on the same walk is glimpsed, then gets a close look.
    const m = run(put(put(s, 'grifter', 1, 0), 'muscle', 2, 4), [move('muscle', 'EEE'), move('muscle', 'EEE')]);
    expect(m.state.alarm?.cause).toBe('close look');
  });

  // Guard facing south at 3,2: 8,7 is 5 ahead and 5 aside, so in its cone; 9,7 and the case at 11,7 are not.
  const corner = () => opened(put(put(setup(['guard g1 S 3,2'], OPEN, ['grifter', 'muscle', 'safecracker']), 'grifter', 10, 7), 'muscle', 10, 6));

  it('is off while he carries the target, and once seen carrying it, gone for good', () => {
    const disguise = (s: State) => abilityChoices(s, 'grifter').find((a) => a.key === 'disguise')!.why;
    expect(disguise(corner())).toBeNull();
    const carrying = step(corner(), { kind: 'take', thief: 'grifter' }).state;
    expect(disguise(carrying)).toBe('carrying the piece.');
    let r = run(corner(), [{ kind: 'take', thief: 'grifter' }, move('grifter', 'WW')]);
    expect(types(r.events)).toEqual(['targetTaken', 'moved', 'seen', 'unmasked', 'glimpsed', 'guardAlerted']);
    r = run(r.state, [end, move('grifter', 'EE'), { kind: 'hand', thief: 'grifter', at: at(10, 6) }]);
    expect(r.state.target.holder).toBe('muscle');
    expect(disguise(r.state)).toBe('his cover is blown for good.');
    // Empty-handed, he is still seen: the guard's second sighting starts the alarm.
    r.state.crew[0]!.ap = 1;
    expect(step(r.state, move('grifter', 'WW')).state.alarm?.cause).toBe('second sighting');
  });

  it('gives the card a reason that names nobody, even when the crew never saw who unmasked him', () => {
    // Two rooms: the guard that unmasked him stands behind the wall, out of the crew's sight.
    const ROOMS = ['=VVV=========', '#############', '#.....#.....#', '#.....#.....#', '#.....#.....#', '#.....#.....#', '#.....#....T#', '#############'];
    const s = put(setup(['guard g7 S 9,2'], ROOMS, ['grifter', 'muscle', 'safecracker']), 'grifter', 2, 4);
    s.crew[0]!.exposed = true;
    expect(playerView(s).guards).toEqual([]);
    const why = abilityChoices(s, 'grifter')[0]!.why;
    expect(why).toBe('his cover is blown for good.');
    expect(why).not.toMatch(/g7|guard|camera/);
  });

  it('comes back after he carries the target unseen and hands it off', () => {
    const r = run(corner(), [{ kind: 'take', thief: 'grifter' }, { kind: 'hand', thief: 'grifter', at: at(10, 6) }, end, move('grifter', 'WW')]);
    expect(abilityChoices(r.state, 'grifter')[0]!.why).toBeNull();
    expect(r.state.crew[0]).toMatchObject({ pos: at(8, 7) });
    expect(r.state.crew[0]!.exposed).toBeUndefined();
    expect(types(r.events)).not.toContain('seen');
  });

  it('ends when the alarm starts', () => {
    const s = put(put(setup(['guard g1 W 10,4'], OPEN, ['grifter', 'muscle', 'safecracker']), 'grifter', 6, 4), 'muscle', 9, 6);
    const r = step(s, move('muscle', 'N'));
    expect(r.state.alarm?.cause).toBe('close look');
    expect(r.state.inView).toContainEqual({ by: 'g1', thief: 'grifter' });
    expect(abilityChoices(r.state, 'grifter')[0]!.why).toBe('the alarm is on.');
  });
});

describe('chat', () => {
  // A guard walking a loop along row 4; the Grifter stands just north of 6,4.
  const patrol = () => put(put(setup(['guard g1 E 6,4 10,4'], OPEN, ['grifter', 'muscle', 'safecracker']), 'grifter', 6, 3), 'muscle', 2, 6);

  it('turns an adjacent guard to face him at once, then holds it in place through the security phase', () => {
    const r = step(patrol(), chat(6, 4));
    expect(r.events).toEqual([
      { type: 'chatted', thief: 'grifter', guard: 'g1', at: at(6, 4) },
      { type: 'guardTurned', guard: 'g1', facing: 'N' },
    ]);
    expect(r.state.crew[0]!.ap).toBe(1);
    expect(playerView(patrol()).guards[0]!.held).toBe(false);
    expect(playerView(r.state).guards[0]!.held).toBe(true);
    const after = step(r.state, end);
    // Its phase is over: the view no longer marks it held.
    expect(playerView(after.state).guards[0]!.held).toBe(false);
    expect(guard(after.state)).toMatchObject({ pos: at(6, 4), facing: 'N', mode: 'patrol' });
    expect(types(after.events)).not.toContain('guardMoved');
    // The turn after, it is back on its rounds.
    expect(guard(step(after.state, end).state).pos).toEqual(at(8, 4));
  });

  it('shows the held guard standing still, facing him, in the next-turn forecast', () => {
    const before = nextTurn(patrol());
    expect(before.guardPaths).toEqual([{ guard: 'g1', from: at(6, 4), path: [at(7, 4), at(8, 4)] }]);
    const held = nextTurn(step(patrol(), chat(6, 4)).state);
    expect(held.guardPaths).toEqual([]);
    expect(held.watched).toContainEqual(at(6, 3));
    expect(held.watched).not.toContainEqual(at(8, 4));
  });

  it('keeps the guard looking his way while another thief slips past behind it', () => {
    // The Muscle walks along row 5, past the guard's back, while it faces north.
    const s = put(step(patrol(), chat(6, 4)).state, 'muscle', 3, 5);
    const r = run(s, [move('muscle', 'EEE'), end]);
    expect(r.state.alarm).toBeNull();
    expect(types(r.events)).not.toContain('seen');
    expect(guard(r.state).facing).toBe('N');
  });

  it('needs the guard next to him, and the disguise', () => {
    const s = patrol();
    expect(check(put(patrol(), 'grifter', 6, 2), chat(6, 4))).toMatch(/not next to the guard/);
    expect(check(s, { kind: 'chat', thief: 'muscle', at: at(6, 4) })).toMatch(/Muscle cannot chat/);
    s.crew[0]!.exposed = true;
    expect(check(s, chat(6, 4))).toMatch(/out of disguise/);
  });

  it('never holds a hunter: the alarm ends the chat', () => {
    // After the chat, a second guard at a post gets a close look at the Muscle.
    let s = setup(['guard g1 E 6,4 10,4', 'guard g2 S 2,4'], OPEN, ['grifter', 'muscle', 'safecracker']);
    s = put(put(s, 'grifter', 6, 3), 'muscle', 1, 7);
    s = step(s, chat(6, 4)).state;
    s = step(s, move('muscle', 'N')).state; // 1,6 is 2 ahead of g2 and 1 aside
    expect(s.alarm?.cause).toBe('close look');
    expect(playerView(s).guards.find((g) => g.id === 'g1')!.held).toBe(false);
    const r = step(s, end);
    expect(guard(r.state).mode).toBe('hunt');
    expect(guard(r.state).pos).not.toEqual(at(6, 4));
  });
});

/**
 * The Grifter test room's ghost win: the Grifter walks past the post guard and
 * chats it round to face him, south and away from the case, three times, while the Safecracker cracks the case
 * (her whole turn), takes the piece and walks it out behind the guard's back.
 */
export const GRIFTER_TEST_GHOST =
  'qp1~grifter-test~GSM~Gmove.pSSWW_Gmove.pSSSE_Smove.pSSWW_Smove.pWSSS_end_Gmove.pEEEE_Gmove.pESE_Smove.pE_end_Gchat.a7-5_Smove.pENEE_Smove.pEEE_end_Gchat.a7-5_Scrack.a8-4_end_Gchat.a7-5_Stake_Smove.pWWWW_end_Smove.pWSW_Smove.pWNNN_end_Smove.pEENN';

describe('the Grifter test room', () => {
  const play = (text: string) => {
    const r = decodeReplay(text);
    let s = newState(parseMuseum('grifter-test', roomText), r.crew, r.seed);
    const events: SimEvent[] = [];
    for (const a of r.actions) {
      if (check(s, a)) break; // the rest of the plan no longer applies
      const out = step(s, a);
      s = out.state;
      events.push(...out.events);
    }
    return { state: s, events };
  };

  it('is won by the checked-in replay with no alarm and nobody seen', () => {
    const { state, events } = play(GRIFTER_TEST_GHOST);
    expect(state).toMatchObject({ status: 'won', turn: 7, alarm: null });
    expect(types(events)).not.toContain('seen');
  });

  it('is not, without the chats: the Safecracker is seen at the case', () => {
    const { state, events } = play(GRIFTER_TEST_GHOST.replace(/Gchat\.a7-5_/g, ''));
    expect(events).toContainEqual(expect.objectContaining({ type: 'seen', thief: 'safecracker', by: 'g1' }));
    expect(state.alarm).not.toBeNull();
    expect(state.status).not.toBe('won');
  });
});

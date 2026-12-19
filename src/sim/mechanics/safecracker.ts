// The Safecracker (section 4): picks a mechanical lock silently over a whole
// turn, and opens a display case silently: 1 AP, or the whole turn for the
// case holding the target (Andy, #86).

import { register } from '../registry.ts';
import { ACTION_AP, CRACK_TARGET_AP, MOVE, PICK_AP } from '../tuning.ts';
import { fixtureOf } from '../world.ts';
import { closedCaseNextTo, closedCaseOptions, holdsTarget } from './display-case.ts';
import { challengeOn } from './wiring.ts';
import { lockedDoorNextTo, lockedDoorOptions } from './door.ts';

register({
  id: 'safecracker',
  thief: { kind: 'safecracker', letter: 'S', name: 'Safecracker', move: MOVE.safecracker, heavy: 'slow' },
  actions: [
    {
      kind: 'pick',
      label: 'Pick lock',
      note: 'Open a locked mechanical door silently. You stay at the door while you work.',
      needs: 'stand next to a locked door.',
      cost: PICK_AP,
      skill: true,
      thieves: ['safecracker'],
      check: (state, action, thief) => lockedDoorNextTo(state, action.at, thief.pos),
      apply(ctx, action, thief) {
        fixtureOf(ctx.state, action.at!, 'door')!.locked = false;
        ctx.emit({ type: 'doorPicked', thief: thief.kind, at: { ...action.at! } });
      },
      options: (state, thief) => lockedDoorOptions({ kind: 'pick' }, state, thief),
      challenge: (state, action) => challengeOn(state, 'pins', fixtureOf(state, action.at!, 'door')!),
    },
    {
      kind: 'crack',
      label: 'Open case',
      note: 'Open a display case silently. The case holding the target takes the whole turn.',
      needs: 'stand next to a closed display case.',
      cost: ACTION_AP,
      costOf: (state, action) => (action.at && holdsTarget(state, action.at) ? CRACK_TARGET_AP : ACTION_AP),
      skill: true,
      thieves: ['safecracker'],
      check: (state, action, thief) => closedCaseNextTo(state, action.at, thief.pos),
      apply(ctx, action, thief) {
        fixtureOf(ctx.state, action.at!, 'case')!.open = true;
        ctx.emit({ type: 'caseOpened', thief: thief.kind, at: { ...action.at! } });
      },
      options: (state, thief) => closedCaseOptions('crack', state, thief),
      challenge: (state, action) => challengeOn(state, 'dial', fixtureOf(state, action.at!, 'case')!),
    },
  ],
});

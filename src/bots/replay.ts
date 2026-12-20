// The replay bot (SPEC.md section 9): plays a replay's actions in order.

import { newState, step } from '../sim/index.ts';
import type { Museum, Replay, SimEvent, State } from '../sim/index.ts';

/** The state after every action of the replay. Throws on the first illegal action. */
export function replayState(museum: Museum, replay: Replay): State {
  let state = newState(museum, replay.crew, replay.seed, { chase: replay.chase });
  for (const a of replay.actions) state = step(state, a).state;
  return state;
}

/** Each state along a replay, with the action and events that led to it; the first has none. */
export function replaySteps(museum: Museum, replay: Replay): { state: State; action: Replay['actions'][number] | null; events: SimEvent[] }[] {
  let state = newState(museum, replay.crew, replay.seed, { chase: replay.chase });
  const out: { state: State; action: Replay['actions'][number] | null; events: SimEvent[] }[] = [{ state, action: null, events: [] }];
  for (const a of replay.actions) {
    const r = step(state, a);
    state = r.state;
    out.push({ state, action: a, events: r.events });
  }
  return out;
}

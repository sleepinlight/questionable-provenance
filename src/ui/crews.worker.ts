// Works out which crews can win a museum (winningCrews, src/sim) off the main
// thread (#113). With six thieves that is 20 full searches, over a second, so
// the case screen and the debrief ask here through crews.ts and show the
// answer when it comes. Only crews.ts starts this file.

import { crewCount, winningCrews, type ThiefKind } from '../sim/index.ts';
import { museumFor } from './seeds.ts';

/** Every crew that can win the museum, out of how many crews there are; null if the seed plays no museum. */
export type CrewsAnswer = { winners: ThiefKind[][]; crews: number } | null;

self.onmessage = (e: MessageEvent<string>) => {
  const museum = museumFor(e.data);
  const answer: CrewsAnswer = museum ? { winners: winningCrews(museum), crews: crewCount(museum) } : null;
  self.postMessage(answer);
};

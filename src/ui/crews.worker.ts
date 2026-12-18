// Counts the crews that can win a museum (winningCrews, src/sim) off the main
// thread, for the debrief's "N other crews can pull this off" (#113). With six
// thieves that is 20 full searches, over a second, so the debrief shows at
// once and fills the line in when this answers.

import { crewCount, winningCrews, type ThiefKind } from '../sim/index.ts';
import { museumFor } from './seeds.ts';

/** What the debrief asks: the museum's seed and its own crew, to leave out. */
export interface CrewsQuestion {
  seed: string;
  crew: ThiefKind[];
}

/** How many other crews can win, out of how many crews there are; null if the seed plays no museum. */
export type CrewsAnswer = { others: number; crews: number } | null;

const team = (crew: readonly ThiefKind[]) => [...crew].sort().join('+');

self.onmessage = (e: MessageEvent<CrewsQuestion>) => {
  const museum = museumFor(e.data.seed);
  const mine = team(e.data.crew);
  const answer: CrewsAnswer = museum
    ? { others: winningCrews(museum).filter((c) => team(c) !== mine).length, crews: crewCount(museum) }
    : null;
  self.postMessage(answer);
};

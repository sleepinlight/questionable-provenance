// Answers crewReport (src/sim) off the main thread (#113, #169). The first
// answer on a museum judges every crew, 20 full searches with six thieves and
// over a second, so the case screen and the debrief ask here through crews.ts
// and show the answer when it comes. Only crews.ts starts this file.

import { crewReport, type CrewReport, type Museum, type ThiefKind } from '../sim/index.ts';
import { museumFor } from './seeds.ts';

/** A question: the report on this crew, or with no crew, only start working the museum out. */
export type CrewsQuestion = { seed: string; crew: ThiefKind[] | null };
/** The report on the crew asked about; report is null if the seed plays no museum. */
export type CrewsReply = { crew: ThiefKind[]; report: CrewReport | null };

// One museum object per seed, so crewReport's per-museum memory serves every later question.
const museums = new Map<string, Museum | null>();

self.onmessage = (e: MessageEvent<CrewsQuestion>) => {
  const { seed, crew } = e.data;
  if (!museums.has(seed)) museums.set(seed, museumFor(seed));
  const museum = museums.get(seed)!;
  if (!crew) {
    // Any crew will do: the first report on a museum works out every winning crew, and crewReport remembers them.
    if (museum) crewReport(museum, []);
    return;
  }
  const reply: CrewsReply = { crew, report: museum ? crewReport(museum, crew) : null };
  self.postMessage(reply);
};

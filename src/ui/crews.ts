// Asks the crews worker (crews.worker.ts) the crewReport question, so the
// screens never run the search on the main thread (#113, #169).

import type { CrewReport, ThiefKind } from '../sim/index.ts';
import type { CrewsQuestion, CrewsReply } from './crews.worker.ts';

/** A crew as a set: the same three thieves in any seating. */
export const crewKey = (crew: readonly ThiefKind[]) => [...crew].sort().join('+');

export interface CrewReports {
  /** Asks for this crew's report; the answer comes to onReport. */
  ask(crew: readonly ThiefKind[]): void;
  /** Stops the worker. */
  stop(): void;
}

/**
 * Starts working out this seed's museum at once. onReport runs with each
 * crew asked about and its report, or null if the seed plays no museum or the
 * worker fails; after a failure it answers null for every crew.
 */
export function crewReports(seed: string, onReport: (crew: ThiefKind[], report: CrewReport | null) => void): CrewReports {
  const worker = new Worker(new URL('./crews.worker.ts', import.meta.url), { type: 'module' });
  const asked: ThiefKind[][] = [];
  let failed = false;
  const post = (crew: ThiefKind[] | null) => worker.postMessage({ seed, crew } satisfies CrewsQuestion);
  worker.onmessage = (e: MessageEvent<CrewsReply>) => {
    asked.splice(asked.findIndex((c) => crewKey(c) === crewKey(e.data.crew)), 1);
    onReport(e.data.crew, e.data.report);
  };
  // A worker that fails to load or throws must not leave a screen waiting.
  worker.onerror = () => {
    failed = true;
    worker.terminate();
    for (const crew of asked.splice(0)) onReport(crew, null);
  };
  post(null);
  return {
    ask(crew) {
      if (failed) return onReport([...crew], null);
      asked.push([...crew]);
      post([...crew]);
    },
    stop: () => worker.terminate(),
  };
}

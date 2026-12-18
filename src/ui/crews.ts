// Asks the crews worker (crews.worker.ts) which crews can win a museum, so the
// screens never run the search on the main thread (#113).

import type { ThiefKind } from '../sim/index.ts';
import type { CrewsAnswer } from './crews.worker.ts';

export type { CrewsAnswer };

/** A crew as a set: the same three thieves in any seating. */
export const crewKey = (crew: readonly ThiefKind[]) => [...crew].sort().join('+');

/**
 * Starts the search for this seed; onAnswer runs once with the answer, or
 * with null if the seed plays no museum or the worker fails. Returns a
 * function that stops it.
 */
export function askWinningCrews(seed: string, onAnswer: (answer: CrewsAnswer) => void): () => void {
  const worker = new Worker(new URL('./crews.worker.ts', import.meta.url), { type: 'module' });
  const done = (answer: CrewsAnswer) => {
    worker.terminate();
    onAnswer(answer);
  };
  worker.onmessage = (e: MessageEvent<CrewsAnswer>) => done(e.data);
  // A worker that fails to load or throws must not leave a screen waiting.
  worker.onerror = () => done(null);
  worker.postMessage(seed);
  return () => worker.terminate();
}

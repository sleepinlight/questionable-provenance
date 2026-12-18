// A worker thread for the fun command (tools/main.ts): plays searches and
// random heists it is sent. Like qp.mjs, it loads the bots through Vite's
// module runner because src/sim uses import.meta.glob.
import { parentPort } from 'node:worker_threads';
import { runnerImport } from 'vite';

const { module: bots } = await runnerImport(new URL('../src/bots/index.ts', import.meta.url).pathname, { logLevel: 'error' });
const play = { search: (o) => bots.searchHeist(o.start, o.options), fuzz: (o) => bots.fuzz(o) };

parentPort.on('message', ({ kind, input }) => {
  try {
    parentPort.postMessage({ result: play[kind](input) });
  } catch (e) {
    parentPort.postMessage({ error: e instanceof Error ? e.stack : String(e) });
  }
});
parentPort.postMessage({ ready: true });

#!/usr/bin/env node
// Command line entry: `node tools/qp.mjs <command> ...`. src/sim loads its
// mechanics and museums with import.meta.glob, so the tools run through Vite's
// module runner instead of plain Node.
import { runnerImport } from 'vite';

const { module } = await runnerImport(new URL('./main.ts', import.meta.url).pathname, { logLevel: 'error' });
process.exitCode = await module.main(process.argv.slice(2));

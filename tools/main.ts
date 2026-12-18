// Command line tools (SPEC.md sections 9 and 10). Run through Vite with
// `node tools/qp.mjs <command>`; that file explains why.
//
//   replay <replay> [--every]                 play a replay; print the final state, or every turn
//   text <museum | replay>                    print a museum's start, or a replay's end, as text
//   fuzz [--heists N] [--turns N] [--museum id] [--crews MS,M] [--seed N]
//                                             random heists with every invariant checked every step
//   search <museum> <crew> [--beam N] [--turn-beam N] [--moves N] [--turns N]
//                                             the search bot plays one heist and prints its replay
//   tournament [--museums a,b] [--crews MS,SM] [--turns N]
//                                             the search bot over every museum and crew, as a table
//   fun [--museums a,b] [--searches N] [--heists N] [--turns N]
//                                             fun metrics per museum against their healthy ranges, as Markdown;
//                                             exits 1 if a museum cannot be won
//
// A museum is a hand-made id such as museum-1 or a path to a museum .txt file.
// A crew is thief letters, such as MS.

import { basename } from 'node:path';
import { readFileSync } from 'node:fs';
import { funMetrics, measureMuseum } from '../src/bots/fun.ts';
import { INVARIANTS } from '../src/bots/invariants.ts';
import { fuzz } from '../src/bots/random.ts';
import { replaySteps } from '../src/bots/replay.ts';
import { searchHeist } from '../src/bots/search.ts';
import {
  allThieves,
  decodeReplay,
  encodeReplay,
  handMadeIds,
  handMadeMuseum,
  newState,
  parseMuseum,
  renderText,
  type Museum,
  type ThiefKind,
} from '../src/sim/index.ts';

type Args = { positional: string[]; flags: Map<string, string> };

function parseArgs(argv: string[]): Args {
  const positional: string[] = [];
  const flags = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (!a.startsWith('--')) positional.push(a);
    else if (argv[i + 1] === undefined || argv[i + 1]!.startsWith('--')) flags.set(a.slice(2), 'true');
    else flags.set(a.slice(2), argv[++i]!);
  }
  return { positional, flags };
}

function num(args: Args, name: string, fallback: number): number {
  const v = args.flags.get(name);
  if (v === undefined) return fallback;
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`--${name} needs a positive whole number`);
  return n;
}

/** A hand-made museum by id, or a museum file by path; its id is the file name. */
export function loadMuseum(ref: string): Museum {
  if (handMadeIds.includes(ref)) return handMadeMuseum(ref);
  if (ref.endsWith('.txt')) return parseMuseum(basename(ref, '.txt'), readFileSync(ref, 'utf8'));
  throw new Error(`no museum ${ref}: use one of ${handMadeIds.join(', ')} or a .txt path`);
}

export function parseCrew(letters: string): ThiefKind[] {
  return [...letters].map((l) => {
    const t = allThieves().find((d) => d.letter === l);
    if (!t) throw new Error(`no thief with letter ${l}`);
    return t.kind;
  });
}

/** Every ordered-by-letter crew of up to `size` thieves, such as M, S, MS. */
function allCrews(size: number): ThiefKind[][] {
  const kinds = allThieves().map((t) => t.kind);
  const out: ThiefKind[][] = [];
  const pick = (from: number, crew: ThiefKind[]) => {
    if (crew.length > 0) out.push(crew);
    if (crew.length === size) return;
    for (let i = from; i < kinds.length; i++) pick(i + 1, [...crew, kinds[i]!]);
  };
  pick(0, []);
  return out;
}

const letters = (crew: ThiefKind[]) => crew.map((k) => allThieves().find((t) => t.kind === k)!.letter).join('');

function cmdReplay(args: Args, out: (s: string) => void): number {
  const text = args.positional[0];
  if (!text) throw new Error('usage: replay <replay> [--every]');
  const replay = decodeReplay(text);
  const steps = replaySteps(loadMuseum(replay.seed), replay);
  if (args.flags.has('every')) {
    for (const s of steps) if (s.action === null || s.action.kind === 'end' || s === steps[steps.length - 1]) out(renderText(s.state) + '\n');
  } else out(renderText(steps[steps.length - 1]!.state));
  const last = steps[steps.length - 1]!.state;
  out(`${replay.actions.length} actions, ${last.status} on turn ${last.turn}`);
  return 0;
}

function cmdText(args: Args, out: (s: string) => void): number {
  const ref = args.positional[0];
  if (!ref) throw new Error('usage: text <museum | replay>');
  if (ref.includes('~')) return cmdReplay({ positional: [ref], flags: new Map() }, out);
  const museum = loadMuseum(ref);
  out(renderText(newState(museum, allThieves().slice(0, museum.start.length).map((t) => t.kind), museum.map.id)));
  return 0;
}

function cmdFuzz(args: Args, out: (s: string) => void): number {
  const museum = loadMuseum(args.flags.get('museum') ?? 'museum-1');
  const crews = args.flags.has('crews')
    ? args.flags.get('crews')!.split(',').map(parseCrew)
    : allCrews(Math.min(3, museum.start.length));
  const heists = num(args, 'heists', 5000);
  const maxTurns = num(args, 'turns', 60);
  const r = fuzz({ museum, crews, heists, maxTurns, seed: num(args, 'seed', 1) });
  out('Invariants checked after every step:');
  for (const [id, text] of Object.entries(INVARIANTS)) out(`  ${id.padEnd(12)} ${text}`);
  out('');
  out(`${museum.map.id}, crews ${crews.map(letters).join(' ')}, turn cap ${maxTurns}`);
  out(`${r.heists} heists, ${r.steps} steps in ${(r.ms / 1000).toFixed(1)} s (${((r.ms / r.steps) * 1000).toFixed(0)} µs per step)`);
  out(`won ${r.outcomes.won}, lost ${r.outcomes.lost}, reached the turn cap ${r.outcomes.capped}`);
  out(`actions: ${Object.entries(r.actions).sort().map(([k, n]) => `${k} ${n}`).join(', ')}`);
  if (r.failures.length === 0) {
    out('clean: no invariant broken');
    return 0;
  }
  const byRule = new Map<string, typeof r.failures>();
  for (const f of r.failures) for (const v of f.violations) byRule.set(v.rule, [...(byRule.get(v.rule) ?? []), f]);
  out(`${r.failures.length} heists broke an invariant:`);
  for (const [rule, fs] of byRule) {
    const first = fs[0]!;
    out(`  ${rule}: ${fs.length} heists. First, heist ${first.heist}: ${first.violations.find((v) => v.rule === rule)!.detail}`);
    out(`    ${first.replay}`);
  }
  return 1;
}

function cmdSearch(args: Args, out: (s: string) => void): number {
  const [ref, crewText] = args.positional;
  if (!ref || !crewText) throw new Error('usage: search <museum> <crew> [--beam N] [--turns N]');
  const museum = loadMuseum(ref);
  const crew = parseCrew(crewText);
  const r = searchHeist(newState(museum, crew, museum.map.id), { beam: num(args, 'beam', 16), turnBeam: num(args, 'turn-beam', 8), moves: num(args, 'moves', 3), maxTurns: num(args, 'turns', 40) });
  out(renderText(r.state));
  out(`${r.won ? 'won' : 'no win found'} on turn ${r.state.turn}, ${r.actions.length} actions, ${r.msPerTurn.toFixed(0)} ms per turn searched`);
  out(encodeReplay({ seed: museum.map.id, crew, actions: r.actions }));
  return r.won ? 0 : 1;
}

function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function cmdTournament(args: Args, out: (s: string) => void): number {
  const museums = (args.flags.get('museums')?.split(',') ?? [...handMadeIds]).map(loadMuseum);
  const size = Math.min(3, ...museums.map((m) => m.start.length));
  const crews = args.flags.has('crews') ? args.flags.get('crews')!.split(',').map(parseCrew) : allCrews(size);
  const maxTurns = num(args, 'turns', 40);
  out(`${museums.length} museums: ${museums.map((m) => m.map.id).join(', ')}`);
  out('crew  played  won  win rate  median turns  ms/turn  flag');
  for (const crew of crews) {
    const turns: number[] = [];
    let played = 0;
    let ms = 0;
    for (const museum of museums) {
      if (crew.length > museum.start.length) continue;
      const r = searchHeist(newState(museum, crew, museum.map.id), { maxTurns });
      played += 1;
      ms += r.msPerTurn;
      if (r.won) turns.push(r.state.turn);
    }
    const rate = played ? turns.length / played : 0;
    const flag = rate > 0.8 ? 'above 80%' : rate < 0.1 ? 'below 10%' : '';
    out(
      `${letters(crew).padEnd(4)}  ${String(played).padStart(6)}  ${String(turns.length).padStart(3)}  ${(rate * 100).toFixed(0).padStart(7)}%  ${String(median(turns) ?? '-').padStart(12)}  ${(ms / Math.max(1, played)).toFixed(0).padStart(7)}  ${flag}`,
    );
  }
  return 0;
}

function cmdFun(args: Args, out: (s: string) => void): number {
  const museums = (args.flags.get('museums')?.split(',') ?? [...handMadeIds]).map(loadMuseum);
  const options = { maxSearches: num(args, 'searches', 60), randomHeists: num(args, 'heists', 600), randomTurns: num(args, 'turns', 30) };
  const t0 = performance.now();
  out('# Fun metrics');
  out('');
  out('Proxies for fun from the Fun metrics artifact: the search bot plays every crew, the random bot plays for luck.');
  out('A museum no crew can win fails the check; other metrics out of range are flagged for a person to read.');
  let unwinnable = 0;
  for (const museum of museums) {
    const crews = allCrews(Math.min(3, museum.start.length));
    const m = measureMuseum(museum, crews, options);
    const rows = funMetrics(m);
    if (rows.find((r) => r.metric === 'Winnable')!.verdict !== 'healthy') unwinnable += 1;
    const flagged = rows.filter((r) => r.verdict === 'out of range').map((r) => r.metric);
    out('');
    out(`## ${museum.map.id}: ${museum.map.name}`);
    out('');
    out(flagged.length ? `**Out of range: ${flagged.join(', ')}.**` : 'Every measurable metric is in range.');
    out('');
    out('| Metric | Value | Healthy range | Verdict |');
    out('| --- | --- | --- | --- |');
    for (const r of rows) out(`| ${r.metric} | ${r.value} | ${r.range} | ${r.verdict === 'out of range' ? '**out of range**' : r.verdict} |`);
    out('');
    out('| Crew | Fastest win | With no guards or staff |');
    out('| --- | --- | --- |');
    for (const c of m.crews) out(`| ${letters(c.crew)} | ${c.fastest ?? 'none found'} | ${c.noGuards ?? 'none found'} |`);
    out('');
    out(`Winning routes found (${m.searches} searches; close calls, tightest gap in tiles):`);
    out('');
    for (const w of m.wins) {
      out(`- ${letters(w.crew)}, ${w.reading.turns} turns: ${w.reading.route}. close calls ${w.reading.closeCalls}, tightest gap ${w.reading.tightest ?? '-'}.`);
      out(`  \`${w.replay}\``);
    }
  }
  out('');
  out(`${museums.length} museums in ${((performance.now() - t0) / 1000).toFixed(0)} s.`);
  return unwinnable > 0 ? 1 : 0;
}

const COMMANDS: Record<string, (args: Args, out: (s: string) => void) => number> = {
  replay: cmdReplay,
  text: cmdText,
  fuzz: cmdFuzz,
  search: cmdSearch,
  tournament: cmdTournament,
  fun: cmdFun,
};

export async function main(argv: string[], out: (s: string) => void = (s) => console.log(s)): Promise<number> {
  const [name = '', ...rest] = argv;
  const cmd = COMMANDS[name];
  if (!cmd) {
    out(`usage: node tools/qp.mjs <${Object.keys(COMMANDS).join(' | ')}> ...`);
    return 2;
  }
  try {
    return cmd(parseArgs(rest), out);
  } catch (e) {
    out((e as Error).message);
    return 2;
  }
}

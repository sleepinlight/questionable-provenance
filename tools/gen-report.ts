// The generator report (#10, SPEC.md 6.2): generate museums for each size
// and difficulty and print, as Markdown, the acceptance rate, why attempts
// were thrown away, how many trios pass per museum, how often each thief
// appears in passing trios, and which ways in they use. Then the bot
// confirmation (6.2 step 6): the search bot plays a sampled passing trio on
// some museums, in any seating, and every trio it cannot win is listed with
// its replay as a disagreement with the graph check. For each win it also
// plays with the guards taken away, so the waiting-for-guards metric (the
// fun report's) shows per size and difficulty.

import { seatings, searchHeist, type SearchResult } from '../src/bots/index.ts';
import { generate, type DifficultyName, type SizeName } from '../src/gen/index.ts';
import { allThieves, encodeReplay, newState, type State, type ThiefKind } from '../src/sim/index.ts';

export interface GenReportOptions {
  museums: number;
  /** Museums per preset whose sampled trio the search bot plays. */
  confirm: number;
  sizes: SizeName[];
  difficulties: DifficultyName[];
  /** Seeds are `${prefix}${n}`. */
  prefix: string;
  /** Plays one search; the default plays in this thread. */
  search?: (start: State) => Promise<SearchResult> | SearchResult;
}

const letters = (crew: readonly ThiefKind[]) => crew.map((k) => allThieves().find((t) => t.kind === k)!.letter).join('');
const pct = (n: number, of: number) => `${of ? Math.round((n / of) * 100) : 0}%`;

function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** A trio picked from the seed, so the same report always plays the same trios. */
function sample<T>(seed: string, items: readonly T[]): T {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return items[h % items.length]!;
}

export async function genReport(o: GenReportOptions, out: (s: string) => void): Promise<number> {
  const search = o.search ?? ((start: State) => searchHeist(start));
  const thieves = allThieves();
  const t0 = performance.now();
  out('# Generator report');
  out('');
  out(`${o.museums} museums for each size and difficulty; the search bot plays one passing trio on the first ${o.confirm} of each.`);
  out('');
  out('| Size | Difficulty | Museums | Attempts | Acceptance | Passing trios per museum (min, median, max) | ms per museum |');
  out('| --- | --- | --- | --- | --- | --- | --- |');

  type Row = { size: SizeName; difficulty: DifficultyName; seeds: string[]; passing: ThiefKind[][][]; ways: string[][]; rejected: Map<string, number>; attempts: number; ms: number };
  const rows: Row[] = [];
  for (const size of o.sizes) {
    for (const difficulty of o.difficulties) {
      const row: Row = { size, difficulty, seeds: [], passing: [], ways: [], rejected: new Map(), attempts: 0, ms: 0 };
      const start = performance.now();
      for (let i = 0; i < o.museums; i++) {
        const seed = `${size.replace(/\s+/g, '')}-${difficulty}-${o.prefix}${i}`;
        const g = generate(seed, size, difficulty);
        row.seeds.push(seed);
        row.attempts += g.attempts;
        row.passing.push(g.viability.passing);
        row.ways.push([...new Set([...g.viability.ways.values()].flat())]);
        for (const r of g.rejected) {
          const why = r.replace(/\d+/g, 'n').replace(/ and .* are the same size/, ': two neighbouring rooms the same size').replace(/^layout: .* (has|is) /, 'layout: a room $1 ');
          row.rejected.set(why, (row.rejected.get(why) ?? 0) + 1);
        }
      }
      row.ms = (performance.now() - start) / o.museums;
      rows.push(row);
      const counts = row.passing.map((p) => p.length);
      out(
        `| ${size} | ${difficulty} | ${o.museums} | ${row.attempts} | ${pct(o.museums, row.attempts)} | ${Math.min(...counts)}, ${median(counts)}, ${Math.max(...counts)} | ${row.ms.toFixed(0)} |`,
      );
    }
  }

  const all = rows.flatMap((r) => r.passing);
  out('');
  out('## Passing trios per museum');
  out('');
  out('| Passing trios | Museums |');
  out('| --- | --- |');
  const hist = new Map<number, number>();
  for (const p of all) hist.set(p.length, (hist.get(p.length) ?? 0) + 1);
  for (const [n, m] of [...hist].sort((a, b) => a[0] - b[0])) out(`| ${n} | ${m} |`);

  out('');
  out('## How often each thief appears in passing trios');
  out('');
  out('Share of all passing trios with the thief, and of museums where the thief is in every passing trio (the museum needs them).');
  out('');
  out('| Thief | In passing trios | Needed by museums |');
  out('| --- | --- | --- |');
  const trios = all.flat();
  for (const t of thieves) {
    const needed = all.filter((p) => p.length > 0 && p.every((c) => c.includes(t.kind))).length;
    out(`| ${t.name} | ${pct(trios.filter((c) => c.includes(t.kind)).length, trios.length)} | ${pct(needed, all.length)} |`);
  }

  out('');
  out('## Ways in used by passing trios');
  out('');
  const ways = new Map<string, number>();
  for (const w of rows.flatMap((r) => r.ways)) for (const name of w) ways.set(name, (ways.get(name) ?? 0) + 1);
  for (const [name, n] of [...ways].sort((a, b) => b[1] - a[1])) out(`- ${name}: ${pct(n, all.length)} of museums`);

  out('');
  out('## Why attempts were thrown away');
  out('');
  const rejected = new Map<string, number>();
  for (const r of rows) for (const [why, n] of r.rejected) rejected.set(why, (rejected.get(why) ?? 0) + n);
  for (const [why, n] of [...rejected].sort((a, b) => b[1] - a[1]).slice(0, 15)) out(`- ${n}: ${why}`);

  out('');
  out('## Bot confirmation');
  out('');
  out('The search bot plays one passing trio per museum, chosen from the seed, trying every seating until one wins. A trio the graph check passes and the bot cannot win is a disagreement. For each win it also plays the same seating with the guards gone: waiting for guards is the difference in turns.');
  out('');
  out('| Size | Difficulty | Played | Won | Disagreements | Median turns to win | Median waiting for guards |');
  out('| --- | --- | --- | --- | --- | --- | --- |');
  const disagreements: string[] = [];
  // Every preset's museums play at once, so a slow search in one preset does not hold up the rest.
  const confirmed = await Promise.all(
    rows.map((r) =>
      Promise.all(
        r.seeds.slice(0, o.confirm).map(async (seed, i) => {
          const passing = r.passing[i]!;
          const trio = sample(seed, passing);
          const g = generate(seed, r.size, r.difficulty);
          for (const seat of seatings(trio)) {
            const won = await search(newState(g.museum, seat, seed));
            if (!won.won) continue;
            const calm = await search(newState({ ...g.museum, guards: [], npcs: [] }, seat, seed));
            return { trio, won: true as const, turns: won.state.turn, waiting: calm.won ? won.state.turn - calm.state.turn : null };
          }
          const last = await search(newState(g.museum, trio, seed));
          // The graph check leaves guards out by design, so the first question is whether they decide it.
          let calm: number | null = null;
          for (const seat of seatings(trio)) {
            const c = await search(newState({ ...g.museum, guards: [], npcs: [] }, seat, seed));
            if (c.won) {
              calm = c.state.turn;
              break;
            }
          }
          const why = calm !== null ? `wins with the guards removed (turn ${calm}), so the guards decide it` : 'no win even with the guards removed';
          disagreements.push(`- ${seed} (${r.size}, ${r.difficulty}), ${letters(trio)}: no win in any seating; ${why}. Best try: \`${encodeReplay({ seed, crew: trio, actions: last.actions })}\``);
          return { trio, won: false as const, turns: null, waiting: null };
        }),
      ),
    ),
  );
  let played = 0;
  rows.forEach((r, i) => {
    const results = confirmed[i]!;
    played += results.length;
    const won = results.filter((x) => x.won);
    out(
      `| ${r.size} | ${r.difficulty} | ${results.length} | ${won.length} | ${results.length - won.length} | ${median(won.map((x) => x.turns!)) ?? '-'} | ${median(won.flatMap((x) => (x.waiting === null ? [] : [x.waiting]))) ?? '-'} |`,
    );
  });
  out('');
  out('Wins per thief: of the sampled trios with the thief in them, how many the bot won.');
  out('');
  out('| Thief | Sampled | Won |');
  out('| --- | --- | --- |');
  const results = confirmed.flat();
  for (const t of thieves) {
    const mine = results.filter((x) => x.trio.includes(t.kind));
    out(`| ${t.name} | ${mine.length} | ${mine.filter((x) => x.won).length} |`);
  }
  out('');
  out(disagreements.length ? `${disagreements.length} of ${played} sampled trios disagree with the graph check:` : `No disagreements in ${played} sampled trios.`);
  for (const d of disagreements) out(d);
  out('');
  out(`${rows.length * o.museums} museums in ${((performance.now() - t0) / 1000).toFixed(0)} s.`);
  return disagreements.length > 0 ? 1 : 0;
}

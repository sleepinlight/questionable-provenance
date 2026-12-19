// Files GitHub issues for the scheduled fun report (#195), as
// `node tools/qp.mjs fun-issues <findings dir> <museum,museum,...> <run url>`.
// Each museum's job writes <findings dir>/<museum>.json with `fun --findings`;
// a museum without one failed or timed out. A museum has at most one open
// issue. Each issue carries a key of its findings, so a later run with the
// same findings files nothing, even after a person closes the issue.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const LABEL = 'fun finding';

export interface MuseumFindings {
  museum: string;
  name: string;
  outOfRange: { metric: string; value: string; range: string }[];
}

export interface Issue {
  number: number;
  state: 'OPEN' | 'CLOSED';
  body: string;
}

export type IssueAction = { kind: 'create'; museum: string; key: string } | { kind: 'update'; number: number; museum: string; key: string };

const marker = (key: string) => `<!-- fun-finding ${key} -->`;

/** A museum's findings as a key: its id and the metrics out of range, not their values, which drift as the rules change. */
export function findingKey(f: MuseumFindings): string {
  return `${f.museum}:${f.outOfRange.map((x) => x.metric).sort().join('|')}`;
}

/**
 * What to do with each museum's findings, given the issues already labelled
 * LABEL: nothing when an issue with the same findings exists, open or closed;
 * otherwise update the museum's open issue, or create one.
 */
export function planIssues(results: MuseumFindings[], existing: Issue[]): IssueAction[] {
  const actions: IssueAction[] = [];
  for (const r of results) {
    if (r.outOfRange.length === 0) continue;
    const key = findingKey(r);
    if (existing.some((i) => i.body.includes(marker(key)))) continue;
    const open = existing.find((i) => i.state === 'OPEN' && i.body.includes(`<!-- fun-finding ${r.museum}:`));
    actions.push(open ? { kind: 'update', number: open.number, museum: r.museum, key } : { kind: 'create', museum: r.museum, key });
  }
  return actions;
}

function issueBody(r: MuseumFindings, key: string, runUrl: string): string {
  return [
    `The scheduled fun report on main found metrics out of range in ${r.museum} (${r.name}). [Run](${runUrl}).`,
    '',
    '| Metric | Value | Healthy range |',
    '| --- | --- | --- |',
    ...r.outOfRange.map((f) => `| ${f.metric} | ${f.value} | ${f.range} |`),
    '',
    `Reproduce with \`node tools/qp.mjs fun --museums ${r.museum}\`. If the finding is expected, close this issue: the scheduled run files nothing new while the same metrics stay out of range.`,
    '',
    marker(key),
  ].join('\n');
}

export function fileFunIssues([dir, museums, runUrl]: string[], out: (s: string) => void): number {
  if (!dir || !museums || !runUrl) throw new Error('usage: fun-issues <findings dir> <museum,museum,...> <run url>');
  const gh = (...args: string[]) => execFileSync('gh', args, { encoding: 'utf8' });
  const results: MuseumFindings[] = museums.split(',').map((museum) => {
    const file = join(dir, `${museum}.json`);
    if (existsSync(file)) return (JSON.parse(readFileSync(file, 'utf8')) as MuseumFindings[])[0]!;
    return { museum, name: museum, outOfRange: [{ metric: 'Fun report', value: 'the run failed or timed out', range: 'finishes' }] };
  });
  const existing = JSON.parse(gh('issue', 'list', '--label', LABEL, '--state', 'all', '--limit', '1000', '--json', 'number,state,body')) as Issue[];
  for (const a of planIssues(results, existing)) {
    const r = results.find((x) => x.museum === a.museum)!;
    const title = `Fun report: ${a.museum} has ${r.outOfRange.map((f) => f.metric).join(', ')} out of range`;
    if (a.kind === 'create') {
      out(gh('issue', 'create', '--label', LABEL, '--title', title, '--body', issueBody(r, a.key, runUrl)).trim());
    } else {
      gh('issue', 'edit', String(a.number), '--title', title, '--body', issueBody(r, a.key, runUrl));
      gh('issue', 'comment', String(a.number), '--body', `The findings changed in [this run](${runUrl}); the description shows the new ones.`);
      out(`updated #${a.number}`);
    }
  }
  return 0;
}

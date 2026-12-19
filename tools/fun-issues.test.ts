import { describe, expect, it } from 'vitest';
import { findingKey, planIssues, type Issue, type MuseumFindings } from './fun-issues.ts';

const found = (museum: string, ...metrics: string[]): MuseumFindings => ({ museum, name: museum, outOfRange: metrics.map((metric) => ({ metric, value: 'v', range: 'r' })) });
const issue = (number: number, state: Issue['state'], f: MuseumFindings): Issue => ({ number, state, body: `text\n<!-- fun-finding ${findingKey(f)} -->` });

describe('fun report issues (#195)', () => {
  it('files nothing again for the same findings, open or closed, even when their values change', () => {
    const open = issue(1, 'OPEN', found('museum-2', 'Ghost rate', 'Heist length'));
    const closed = issue(2, 'CLOSED', found('museum-1', 'Waiting'));
    const now = [found('museum-2', 'Heist length', 'Ghost rate'), { ...found('museum-1', 'Waiting'), outOfRange: [{ metric: 'Waiting', value: 'other', range: 'r' }] }];
    expect(planIssues(now, [open, closed])).toEqual([]);
  });

  it("updates a museum's open issue when its findings change, and never takes another museum's issue for its own", () => {
    const open = issue(7, 'OPEN', found('museum-10', 'Waiting'));
    const actions = planIssues([found('museum-10', 'Waiting', 'Luck'), found('museum-1', 'Luck'), found('quick-easy-0')], [open]);
    expect(actions).toEqual([
      { kind: 'update', number: 7, museum: 'museum-10', key: 'museum-10:Luck|Waiting' },
      { kind: 'create', museum: 'museum-1', key: 'museum-1:Luck' },
    ]);
  });

  it('files a failed or timed-out run again once its earlier issue is closed, but not while it is open', () => {
    const crash = found('quick-easy-0', 'Fun report');
    expect(planIssues([crash], [issue(3, 'CLOSED', crash)])).toEqual([{ kind: 'create', museum: 'quick-easy-0', key: 'quick-easy-0:Fun report' }]);
    expect(planIssues([crash], [issue(3, 'CLOSED', crash), issue(4, 'OPEN', crash)])).toEqual([]);
  });
});

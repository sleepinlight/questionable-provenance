import { describe, expect, it } from 'vitest';
import { handMadeIds, savedIds } from '../sim/index.ts';
import { museumFor, presetOf, randomSeed, savedMuseums } from './seeds.ts';

describe('museumFor (#191)', () => {
  it('plays a saved museum of the picked size and difficulty, and any museum when none is saved', () => {
    for (const tag of ['abc234', 'k3x9qa', 'zz2299']) {
      expect(museumFor(`quick-hard-${tag}`)?.map.id).toBe('quick-hard-0');
      expect(museumFor(`afternoon-easy-${tag}`)?.map.id).toBe('afternoon-easy-1');
    }
    expect(museumFor(randomSeed('game night', 'hard'))).not.toBeNull();
    expect(museumFor('museum-1')?.map.id).toBe('museum-1');
    // Saved museums are not tutorials: the title screen lists only hand-made ones.
    expect(handMadeIds).not.toContain('quick-hard-0');
    expect(savedIds).toContain('quick-hard-0');
  });

  it('lists every saved museum with the size and difficulty its seed names, smallest and easiest first (#193)', () => {
    const list = savedMuseums();
    expect(list.map((m) => m.id).sort()).toEqual([...savedIds]);
    expect(list.map((m) => `${m.size} ${m.difficulty}`)).toEqual(['quick easy', 'quick normal', 'quick hard', 'afternoon easy', 'afternoon normal', 'afternoon hard']);
    expect(list.find((m) => m.id === 'quick-hard-0')?.name).toBe('The Vellgarth Museum');
    // Only the two museums vetted for the demo are out of beta (#225).
    expect(list.filter((m) => !m.beta).map((m) => m.id)).toEqual(['quick-normal-3', 'afternoon-normal-0']);
  });

  it('reads back the size and difficulty randomSeed writes, and nothing from other seeds', () => {
    expect(presetOf(randomSeed('game night', 'hard'))).toEqual({ size: 'game night', difficulty: 'hard' });
    expect(presetOf('quick-normal-3')).toEqual({ size: 'quick', difficulty: 'normal' });
    for (const seed of ['museum-1', 'daily-2026-12-19', 'huge-hard-abc234', 'quick-normal', 'quick-normal-a-b']) expect(presetOf(seed)).toBeNull();
  });
});

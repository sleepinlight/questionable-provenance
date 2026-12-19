import { describe, expect, it } from 'vitest';
import { handMadeIds, savedIds } from '../sim/index.ts';
import { museumFor, randomSeed } from './seeds.ts';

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
});

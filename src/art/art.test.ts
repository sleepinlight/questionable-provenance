import { describe, expect, it } from 'vitest';
import { makeArtwork } from './index.ts';
import { addToCollection, loadCollection, provenance, type Acquisition } from './collection.ts';
import { REAL_SURNAMES } from './words.ts';

const seeds = (n: number) => Array.from({ length: n }, (_, i) => String(i + 1));

describe('makeArtwork', () => {
  it('gives the same piece for the same seed, and a different one for another', () => {
    expect(makeArtwork('halloran-7')).toEqual(makeArtwork('halloran-7'));
    expect(makeArtwork('halloran-7')).not.toEqual(makeArtwork('halloran-8'));
  });

  it('uses every style across a wall of 40', () => {
    expect(new Set(seeds(40).map((s) => makeArtwork(s).style)).size).toBe(5);
  });

  it('never gives an artist a real artist surname', () => {
    for (const s of seeds(3000)) {
      const surname = makeArtwork(s).artist.split(' ').at(-1)!.toLowerCase();
      expect(REAL_SURNAMES.has(surname), makeArtwork(s).artist).toBe(false);
    }
  });

  it('rarely repeats a title on a wall of 40', () => {
    const titles = seeds(40).map((s) => makeArtwork(s).title);
    expect(titles.length - new Set(titles).size).toBeLessThanOrEqual(3);
  });
});

describe('collection', () => {
  const memory = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  };
  const piece: Acquisition = { seed: '12', museum: 'Halloran Gallery', crew: ['Muscle', 'Forger', 'Hacker'], turns: 14, alarm: false, arrested: 0 };

  it('writes the provenance line from SPEC.md section 8', () => {
    expect(provenance(piece)).toBe('Provenance: Halloran Gallery. Acquired in 14 turns by Muscle, Forger and Hacker. No witnesses.');
    expect(provenance({ ...piece, alarm: true, arrested: 2 })).toBe(
      'Provenance: Halloran Gallery. Acquired in 14 turns by Muscle, Forger and Hacker. Two of the crew stayed behind.',
    );
  });

  it('keeps the newest piece first and replaces a piece stolen twice', () => {
    const store = memory();
    addToCollection(store, piece);
    addToCollection(store, { ...piece, seed: '13' });
    const after = addToCollection(store, { ...piece, turns: 9 });
    expect(after.map((p) => [p.seed, p.turns])).toEqual([['12', 9], ['13', 14]]);
    expect(loadCollection(store)).toEqual(after);
  });

  it('survives corrupt storage', () => {
    const store = memory();
    store.setItem('questionable-provenance.collection.v1', '{not json');
    expect(loadCollection(store)).toEqual([]);
    store.setItem('questionable-provenance.collection.v1', JSON.stringify([piece, { seed: 4 }]));
    expect(loadCollection(store)).toEqual([piece]);
  });

  it("keeps the stolen target's label and skips a malformed one", () => {
    const store = memory();
    const label = { title: 'Quiet Arithmetic No. 4', artist: 'Ines Marchetti', year: '1971', note: 'Oil on board.' };
    store.setItem('questionable-provenance.collection.v1', JSON.stringify([{ ...piece, label }, { ...piece, seed: '13', label: { title: 'x' } }]));
    expect(loadCollection(store)).toEqual([{ ...piece, label }]);
  });
});

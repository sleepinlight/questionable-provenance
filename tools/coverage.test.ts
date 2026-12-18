// Registry coverage (the writing-code skill, rule 8): every action, fixture
// and thief the simulation registers has its presentation in each place that
// shows it, and no presentation table names an action the simulation does not
// have. A new mechanic that forgets an icon or a drawing fails here, not in a
// playtest.

import { describe, expect, it } from 'vitest';
import { ABILITY_ICONS, ACTION_ICONS, CREW } from '../src/crew/index.ts';
import { thiefColour } from '../src/look/index.ts';
import { lookOf as flatLook } from '../src/render2d/fixtures/index.ts';
import { lookOf as modelLook } from '../src/render3d/fixtures/index.ts';
import { THIEVES } from '../src/render3d/theme.ts';
import { allMechanics, allThieves, actionDef } from '../src/sim/index.ts';

const actions = allMechanics().flatMap((m) => (m.actions ?? []).map((a) => a.kind));
const fixtures = allMechanics().flatMap((m) => (m.fixtures ?? []).map((f) => f.kind as string));

describe('registry coverage', () => {
  it('gives every registered action a card icon, and names no other action', () => {
    expect(actions.filter((k) => !(k in ACTION_ICONS))).toEqual([]);
    expect(Object.keys(ACTION_ICONS).filter((k) => !actions.includes(k))).toEqual([]);
  });

  it('gives every registered ability a card icon, and names no other ability', () => {
    const abilities = allThieves().flatMap((t) => (t.abilities ?? []).map((a) => a.key));
    expect(abilities.filter((k) => !(k in ABILITY_ICONS))).toEqual([]);
    expect(Object.keys(ABILITY_ICONS).filter((k) => !abilities.includes(k))).toEqual([]);
  });

  it('drops a planned crew skill once the simulation registers it', () => {
    const planned = Object.values(CREW).flatMap((c) => c.planned.flatMap((p) => (p.kind ? [p.kind] : [])));
    expect(planned.filter((k) => actionDef(k))).toEqual([]);
  });

  it('draws every registered fixture in both views', () => {
    expect(fixtures.filter((k) => !flatLook(k as never))).toEqual([]);
    expect(fixtures.filter((k) => !modelLook(k as never))).toEqual([]);
  });

  it('gives every registered thief a portrait, a colour and a 3D figure', () => {
    const kinds = allThieves().map((t) => t.kind);
    expect(kinds.filter((k) => !CREW[k])).toEqual([]);
    expect(kinds.filter((k) => thiefColour(k) === thiefColour('no-such-thief'))).toEqual([]);
    expect(kinds.filter((k) => !THIEVES[k])).toEqual([]);
  });
});

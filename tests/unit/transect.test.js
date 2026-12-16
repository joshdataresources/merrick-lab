import { describe, expect, it } from 'vitest';
import data from '../../src/data/design.json';
import { polyArea } from '../../src/layout/clip.js';
import { readDesign } from '../../src/layout/design.js';
import { fits, replay } from '../../src/layout/edits.js';
import { DECK_LEVELS, ZONES } from '../../src/rules/zones.js';

const plan = readDesign(data);
const run = (...ops) => replay(plan, data.links, ops);
const id = (name) => plan.findIndex((b) => b.name === name);
const step = (i, n) => Array.from({ length: Math.abs(n) }, () => ({ do: n > 0 ? 'more' : 'less', id: i }));
const put = (i, as) => ({ do: 'put', id: i, as });
const openIn = (z) => plan.find((b) => b.open && b.zone === z).id;
const ok = (b) => {
  expect(Math.max(...b.layers.map((l) => l.y1)), b.name).toBeCloseTo(b.H, 5);
  for (const l of b.layers) if (l.y0 > 0) expect(b.layers.some((m) => Math.abs(m.y1 - l.y0) < 0.5), `${b.name} at ${l.y0}`).toBe(true);
};

describe('zones', () => {
  it('come from the regulating plan, also where the model says something else', () => {
    expect([plan[id('Boulevard, lot 6')].zone, plan[id('Boulevard, lot 6')].transect]).toEqual(['T5', 'T4']);
    expect(plan[id('Long garage')].zone).toBe('deck');
    expect(plan.every((b) => b.zone)).toBe(true);
  });

  it('have the floors in the deck\'s transect slide', () => {
    expect(['T5', 'T4', 'T3'].map((z) => ZONES[z].floors)).toEqual([[6, 8], [4, 6], [2, 3]]);
    expect(DECK_LEVELS).toBe(2);
    expect(ZONES.commercial.floors).toBe(undefined);
  });
});

describe('two types of mass, a building and parking', () => {
  it('follows the zone as a building: six floors in T5', () => {
    const i = id('Two-level parking deck'),
      b = run(put(i, 'building'))[i];
    expect([b.name, b.deck, b.floors, b.lost]).toEqual(['Former two-level parking deck', false, 6, { n: 367, about: false }]);
    expect(b.H).toBeCloseTo(14 + 5 * 11.6, 1);
    expect(polyArea(b.layers[0].polys[0])).toBeCloseTo(polyArea(plan[i].foot[0]), 0);
    ok(b);
  });

  it('gets two levels as parking, on the ground the building stood on', () => {
    const i = id('Grocery building'),
      b = run(put(i, 'deck'))[i];
    expect([b.name, b.deck, b.floors, b.H]).toEqual(['Grocery building, now parking', true, 2, expect.closeTo(22.8, 1)]);
    ok(b);
  });

  it('brings back what was there when switched back, for everything that is drawn', () => {
    for (const b of plan.filter((x) => !x.open)) {
      const [to, back] = b.deck || b.lot ? ['building', 'deck'] : ['deck', 'building'];
      ok(run(put(b.id, to))[b.id]);
      expect(run(put(b.id, to), put(b.id, back))[b.id], b.name).toEqual(run()[b.id]);
    }
  });

  it('works on open lots, by zone', () => {
    expect(['T3', 'T4', 'T5', 'commercial'].map((z) => run(put(openIn(z), 'building'))[openIn(z)].floors)).toEqual([3, 4, 6, 1]);
    expect(run(put(openIn('T3'), 'deck'))[openIn('T3')]).toMatchObject({ name: 'New parking', deck: true, floors: 2 });
    expect(run(put(openIn('T3'), 'castle'))).toEqual(run());
  });

  it('takes one floor or level at a time, and leaves the rest alone', () => {
    const i = id('Park East, lot 1'),
      P = run(...step(i, 2));
    expect([P[i].floors, P.filter((b) => b.changed).map((b) => b.id)]).toEqual([10, [i]]);
    expect(run(...step(i, 2), ...step(i, -2))).toEqual(run());
    const d = id('Long garage');
    expect(run(...step(d, 1))[d]).toMatchObject({ deck: true, floors: 5 });
  });

  it('reads changes saved when floors had uses', () => {
    const i = id('Park East, lot 1');
    expect(run({ do: 'more', id: i, use: 'parking' }, { do: 'more', id: i, use: 'shops' }, { do: 'less', id: i, use: 'homes' })[i]).toMatchObject({ deck: false, floors: 9 });
  });
});

describe('the transect', () => {
  it('fills the open lots by zone and skips the ones with no rule', () => {
    const P = run({ do: 'fill' });
    expect(P.filter((b) => b.open).map((b) => b.zone)).toEqual([...Array(8).fill('commercial'), 'park', 'public']);
    for (const b of P.filter((x) => x.made)) {
      expect([!!b.deck, b.floors]).toEqual({ T3: [false, 3], T4: [false, 4], T5: [false, 6], deck: [true, 2] }[b.zone]);
      ok(b);
    }
    expect(P.filter((b) => !b.made && b.changed)).toEqual([]);
  });

  it('keeps what was already built on an open lot', () => {
    const i = openIn('T3');
    expect(run(put(i, 'deck'), { do: 'fill' })[i].deck).toBe(true);
  });

  it('fits one building to its zone', () => {
    const i = id('Residential row'),
      b = run({ do: 'match', id: i })[i];
    expect([plan[i].zone, plan[i].floors, b.floors]).toEqual(['T4', 3, 4]);
    ok(b);
    const tall = id('T-5');
    expect([plan[tall].floors, run({ do: 'match', id: tall })[tall].floors]).toEqual([11, 8]);
  });

  it('leaves a building that already fits, and parking, as they are', () => {
    for (const n of ['Park East, lot 1', 'Long garage', 'Courtyard parking']) {
      expect(fits(run()[id(n)]), n).toBe(true);
      expect(run({ do: 'match', id: id(n) }), n).toEqual(run());
    }
    expect(fits(run()[id('Residential row')])).toBe(false);
  });

  it('fits every building with a rule at once', () => {
    const P = run({ do: 'matchAll' });
    for (const b of P.filter((x) => x.layers.length)) ok(b);
    for (const b of P.filter((x) => !x.deck && x.layers.length && ZONES[x.zone].floors)) {
      const [lo, hi] = ZONES[b.zone].floors;
      expect(b.floors >= lo && b.floors <= hi, b.name).toBe(true);
    }
    expect(P[id('Long garage')].changed).toBe(false);
  });
});

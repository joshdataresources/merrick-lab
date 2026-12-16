import { describe, expect, it } from 'vitest';
import data from '../../src/data/design.json';
import { polyArea } from '../../src/layout/clip.js';
import { readDesign } from '../../src/layout/design.js';
import { fits, homesIn, parkingArea, replay, uses } from '../../src/layout/edits.js';
import { DECK_LEVELS, ZONES } from '../../src/rules/zones.js';

const plan = readDesign(data);
const run = (...ops) => replay(plan, data.links, ops);
const id = (name) => plan.findIndex((b) => b.name === name);
const more = (i, use, n = 1) => Array.from({ length: n }, () => ({ do: 'more', id: i, use }));
const less = (i, use, n = 1) => Array.from({ length: n }, () => ({ do: 'less', id: i, use }));
const put = (i, as) => ({ do: 'put', id: i, as });
const mix = (b) => [b.shops, b.park, homesIn(b)];
const area = (b) => b.foot.reduce((a, p) => a + polyArea(p), 0);
const openIn = (z) => plan.find((b) => b.open && b.zone === z).id;
const ok = (b) => {
  expect(Math.max(...b.layers.map((l) => l.y1)), b.name).toBeCloseTo(b.H, 5);
  expect(b.shops + b.park + homesIn(b), b.name).toBe(b.floors);
  expect(Math.min(...mix(b)), b.name).toBeGreaterThanOrEqual(0);
  for (const l of b.layers) if (l.y0 > 0) expect(b.layers.some((m) => Math.abs(m.y1 - l.y0) < 0.5), `${b.name} at ${l.y0}`).toBe(true);
  // the uses run from the ground to the roof with no gap
  const u = uses(b);
  expect(u[0].y0, b.name).toBe(0);
  expect(u[u.length - 1].y1, b.name).toBeCloseTo(b.H, 5);
  u.slice(1).forEach((x, i) => expect(x.y0, b.name).toBeCloseTo(u[i].y1, 5));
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

describe('what is on each floor', () => {
  it('starts with shops on the ground where the plan asks for them, and homes above', () => {
    const P = run();
    expect(mix(P[id('Park East, lot 1')])).toEqual([1, 0, 7]);
    expect(mix(P[id('Residential row')])).toEqual([0, 0, 3]);
    expect(mix(P[id('Homes along the deck')])).toEqual([0, 0, 4]);
    expect(mix(P[id('Long garage')])).toEqual([0, 4, 0]);
    expect(mix(P[id('Two-level parking deck')])).toEqual([0, 2, 0]);
    for (const b of P.filter((x) => x.layers.length)) ok(b);
  });

  it('stacks shops, then parking, then homes', () => {
    const i = id('Park East, lot 1'),
      b = run(...more(i, 'parking'))[i];
    expect([mix(b), b.floors, b.deck]).toEqual([[1, 1, 7], 9, false]);
    expect(uses(b).map((u) => u.use)).toEqual(['shops', 'parking', ...Array(7).fill('homes')]);
    ok(b);
  });

  it('changes one building and leaves the one next to it alone', () => {
    const i = id('Park East, lot 1'),
      P = run(...more(i, 'parking', 2), ...less(i, 'homes', 2));
    expect([mix(P[i]), P[i].floors]).toEqual([[1, 2, 5], 8]);
    expect(P.filter((b) => b.changed).map((b) => b.id)).toEqual([i]);
  });

  it('gives back exactly what was there when a step is reversed', () => {
    for (const b of plan.filter((x) => x.layers.length))
      for (const use of ['homes', 'parking', 'shops']) {
        expect(run(...more(b.id, use, 2), ...less(b.id, use, 2))[b.id], `${b.name} ${use}`).toEqual(run()[b.id]);
        ok(run(...more(b.id, use, 2))[b.id]);
      }
  });

  it('does not take the last reversal for a different one', () => {
    const i = id('Park East, lot 1'),
      b = run(...more(i, 'parking'), ...less(i, 'homes'))[i];
    expect([mix(b), b.changed]).toEqual([[1, 1, 6], true]);
  });

  it('puts homes and shops into a parking deck, which is then a building with parking', () => {
    for (const n of ['Two-level parking deck', 'Long garage']) {
      const i = id(n),
        d = plan[i],
        b = run(...more(i, 'homes', 3))[i];
      expect([b.deck, mix(b)], n).toEqual([false, [0, d.floors, 3]]);
      expect(parkingArea(b), n).toBeCloseTo(d.floors * area(d), -2);
      expect(b.lost, n).toBe(undefined);
      ok(b);
      const s = run(...more(i, 'shops'))[i];
      expect([s.deck, mix(s)], n).toEqual([true, [1, d.floors, 0]]);
      ok(s);
    }
  });

  it('is a deck again when the homes are gone and parking is left', () => {
    const i = id('Park East, lot 1'),
      b = run(...more(i, 'parking', 2), ...less(i, 'homes', 7))[i];
    expect([b.deck, mix(b)]).toEqual([true, [1, 2, 0]]);
    expect(area(b)).toBeGreaterThan(1000);
    ok(b);
  });

  it('keeps one floor of a building, and takes a deck down to the ground', () => {
    const i = id('Park East, lot 1'),
      b = run(...less(i, 'homes', 20), ...less(i, 'shops', 5))[i];
    expect(mix(b)).toEqual([1, 0, 0]);
    const d = id('Long garage');
    expect([run(...less(d, 'parking', 9))[d].lot, run(...less(d, 'homes', 2))[d].changed]).toEqual([true, false]);
  });

  it('starts anything on surface parking', () => {
    const i = id('Courtyard parking');
    for (const [use, H] of [['parking', 11.4], ['homes', 14], ['shops', 14]]) {
      const b = run(...more(i, use))[i];
      expect([b.lot, b.deck, b.floors, b.H], use).toEqual([false, use === 'parking', 1, H]);
    }
  });
});

describe('a building where a deck is, and a deck where a building is', () => {
  it('follows the zone: T5 gets six floors with shops and a parking level', () => {
    const i = id('Two-level parking deck'),
      b = run(put(i, 'building'))[i];
    expect([b.name, b.deck, mix(b)]).toEqual(['Former two-level parking deck', false, [1, 1, 4]]);
    expect(b.H).toBeCloseTo(14 + 11.4 + 4 * 11.6, 1);
    expect(polyArea(b.layers[0].polys[0])).toBeCloseTo(polyArea(plan[i].foot[0]), 0);
    ok(b);
  });

  it('gives a deck two levels on the ground the building stood on', () => {
    const i = id('Grocery building'),
      b = run(put(i, 'deck'))[i];
    expect([b.name, b.deck, mix(b), b.H]).toEqual(['Grocery building, now parking', true, [0, 2, 0], expect.closeTo(22.8, 1)]);
    ok(b);
  });

  it('brings back what was there when swapped back, for every building and deck', () => {
    for (const b of plan.filter((x) => x.layers.length)) {
      const [to, back] = b.deck ? ['building', 'deck'] : ['deck', 'building'];
      ok(run(put(b.id, to))[b.id]);
      expect(run(put(b.id, to), put(b.id, back))[b.id], b.name).toEqual(run()[b.id]);
    }
  });

  it('counts the spaces lost only when no parking is left', () => {
    const i = id('Two-level parking deck');
    expect(run(put(i, 'building'))[i].lost).toBe(undefined);
    expect(run(put(i, 'building'), ...less(i, 'parking'))[i].lost).toBe(367);
  });

  it('works on surface parking and on open lots', () => {
    const i = id('Courtyard parking');
    expect(mix(run(put(i, 'building'))[i])).toEqual([1, 1, 4]);
    expect(mix(run(put(i, 'deck'))[i])).toEqual([0, 2, 0]);
    expect(run(put(i, 'deck'))[i].name).toBe('Courtyard parking');
    expect(['T3', 'T4', 'T5', 'commercial', 'deck'].map((z) => mix(run(put(openIn(z), 'building'))[openIn(z)]))).toEqual([[0, 0, 3], [1, 0, 3], [1, 1, 4], [1, 0, 0], [0, 0, 1]]);
    expect(run(put(openIn('T3'), 'deck'))[openIn('T3')].name).toBe('New parking');
    expect(run(put(openIn('T3'), 'castle'))).toEqual(run());
  });
});

describe('the transect', () => {
  it('fills the open lots by zone and skips the ones with no rule', () => {
    const P = run({ do: 'fill' }),
      left = P.filter((b) => b.open);
    expect(left.map((b) => b.zone)).toEqual(Array(8).fill('commercial'));
    for (const b of P.filter((x) => x.made)) {
      expect(mix(b)).toEqual({ T3: [0, 0, 3], T4: [1, 0, 3], T5: [1, 1, 4], deck: [0, 2, 0] }[b.zone]);
      ok(b);
    }
    expect(P.filter((b) => !b.made && b.changed)).toEqual([]);
  });

  it('keeps what was already built on an open lot', () => {
    const i = openIn('T3'),
      P = run(put(i, 'deck'), { do: 'fill' });
    expect(P[i].deck).toBe(true);
  });

  it('fits one building to its zone', () => {
    const i = id('Residential row'),
      b = run({ do: 'match', id: i })[i];
    expect([plan[i].zone, plan[i].floors, mix(b)]).toEqual(['T4', 3, [1, 0, 3]]);
    ok(b);
    const tall = id('T-5');
    expect([plan[tall].floors, run({ do: 'match', id: tall })[tall].floors]).toEqual([11, 8]);
  });

  it('leaves a building that already fits, and decks, as they are', () => {
    for (const n of ['Park East, lot 1', 'Long garage']) {
      expect(fits(run()[id(n)]), n).toBe(true);
      expect(run({ do: 'match', id: id(n) }), n).toEqual(run());
    }
    expect(fits(run()[id('Residential row')])).toBe(false);
  });

  it('keeps up to two parking levels in T5 and none in T4', () => {
    const five = id('Park East, lot 1'),
      four = id('Residential row');
    expect(run(...more(five, 'parking', 3), { do: 'match', id: five })[five]).toMatchObject({ shops: 1, park: 2, floors: 8 });
    expect(run(...more(four, 'parking'), { do: 'match', id: four })[four]).toMatchObject({ shops: 1, park: 0, floors: 4 });
  });

  it('fits every building with a rule at once', () => {
    const P = run({ do: 'matchAll' });
    for (const b of P.filter((x) => x.layers.length)) ok(b);
    for (const b of P.filter((x) => !x.deck && x.layers.length && ZONES[x.zone] && ZONES[x.zone].floors)) {
      const [lo, hi] = ZONES[b.zone].floors;
      expect(b.floors >= lo && b.floors <= hi, b.name).toBe(true);
      expect(b.shops, b.name).toBe(ZONES[b.zone].shops);
    }
    expect(P[id('Long garage')].changed).toBe(false);
  });
});

it('gives a combined building the first one\'s floors and uses', () => {
  const a = id('Boulevard, lot 6'),
    b = run(...more(a, 'parking'), { do: 'combine', id: a, with: id('Boulevard, lot 7') })[a];
  expect(mix(b)).toEqual([1, 1, 6]);
  ok(b);
});

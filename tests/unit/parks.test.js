import { describe, expect, it } from 'vitest';
import data from '../../src/data/design.json';
import { polyArea } from '../../src/layout/clip.js';
import { readDesign, readRoom, readSites } from '../../src/layout/design.js';
import { fits, replay, ruleOf, spacesIn, treesLeft, usualFloors } from '../../src/layout/edits.js';
import { againstToday } from '../../src/ui/spaces.js';

const plan = [...readDesign(data), ...readSites(data)],
  each = usualFloors(plan).perSpace;
const run = (...ops) => replay(plan, [...data.links, ...data.siteLinks], ops, data.lots, readRoom(data));
const id = (name) => plan.findIndex((b) => b.name === name);
const PARK = id('Park along Sunrise'),
  FEST = id('Festival area');
const area = (b) => b.foot.reduce((a, p) => a + polyArea(p), 0);

describe('the parks along Sunrise', () => {
  it('can be built on, between the tracks and the highway', () => {
    for (const [i, zone, whole] of [[PARK, 'park', 93026], [FEST, 'public', 108050]]) {
      const b = plan[i];
      expect([b.open, b.zone, b.park]).toEqual([true, zone, true]);
      expect(area(b)).toBeGreaterThan(0.6 * whole);
      expect(area(b)).toBeLessThan(whole);
      for (const [, y] of b.foot.flatMap((p) => p[0])) expect(y > -437 && y < -344).toBe(true);
    }
    expect(plan.filter((b) => b.park)).toHaveLength(2);
  });

  it('come last of the design\'s own lots, so layouts saved before can be renumbered', () => {
    expect([PARK, FEST].sort((a, b) => a - b)).toEqual([data.buildings.length - 2, data.buildings.length - 1]);
  });

  it('take housing at the height of the plan\'s house lots, or two levels of parking', () => {
    const b = run({ do: 'put', id: PARK, as: 'building' })[PARK];
    expect([b.name, b.floors, ruleOf(b), fits(b)]).toEqual(['New building', 3, undefined, true]);
    const d = run({ do: 'drop', as: 'deck', ids: [FEST] })[FEST];
    expect([d.deck, d.floors, spacesIn(d, each).about]).toEqual([true, 2, true]);
    expect(spacesIn(d, each).n).toBeCloseTo((2 * area(plan[FEST])) / each, 0);
  });

  it('stay parks when the open lots are filled, and until something is put there', () => {
    const P = run({ do: 'fill' });
    expect([P[PARK].open, P[FEST].open]).toEqual([true, true]);
    expect(run({ do: 'put', id: PARK, as: 'deck' }, { do: 'erase', id: PARK })[PARK]).toEqual(run()[PARK]);
  });

  it('lose their trees only where something is built', () => {
    const trees = [];
    for (let k = 0; k < data.trees.length; k += 5) trees.push([data.trees[k], data.trees[k + 1]]);
    expect(treesLeft(trees, run())).toHaveLength(trees.length);
    const lost = (...ops) => {
        const left = new Set(treesLeft(trees, run(...ops)));
        return trees.filter((t) => !left.has(t));
      },
      deck = { do: 'put', id: FEST, as: 'deck' },
      whole = lost(deck);
    // also the ones right at its edge, with no room left between it and the tracks
    expect(whole).toHaveLength(trees.filter(([x, y]) => x > -1272 && x < -66 && y > -425 && y < -354).length);
    // pulled in, it leaves the trees on the rest of the park
    const east = Math.max(...plan[FEST].foot[0][0].map((c) => c[0])),
      part = lost(deck, { do: 'pull', id: FEST, side: 'east', by: -500 });
    expect(part).toEqual(whole.filter(([x]) => x < east - 500 + 3));
    expect(part.length).toBeLessThan(whole.length - 5);
  });

  it('can hold housing on one part and parking on the rest', () => {
    const P = run({ do: 'put', id: FEST, as: 'deck' }, { do: 'pull', id: FEST, side: 'east', by: -500 }),
      rest = P.find((b) => b.slot === FEST && b.open);
    expect(rest).toBeDefined();
    const Q = run({ do: 'put', id: FEST, as: 'deck' }, { do: 'pull', id: FEST, side: 'east', by: -500 }, { do: 'put', id: rest.id, as: 'building' });
    expect([Q[FEST].deck, Q[rest.id].deck, Q[rest.id].floors]).toEqual([true, false, 3]);
  });
});

describe('the parking near the train today', () => {
  it('is compared with the board in plain words', () => {
    expect(againstToday([{ n: 1394.6, about: true }])).toBe('about 205 fewer');
    expect(againstToday([{ n: 1701, about: true }])).toBe('about 100 more');
    expect(againstToday([])).toBe('1,600 fewer');
    expect(againstToday([{ n: 1601, about: true }])).toBe('about the same');
    expect(againstToday([{ n: 1600, about: false }])).toBe('the same');
  });
});

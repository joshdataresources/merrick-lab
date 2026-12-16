import { describe, expect, it } from 'vitest';
import data from '../../src/data/design.json';
import { meets, polyArea } from '../../src/layout/clip.js';
import { readDesign } from '../../src/layout/design.js';
import { housesGone, neighbors, parkingArea, replay, treesLeft } from '../../src/layout/edits.js';

const plan = readDesign(data);
const run = (...ops) => replay(plan, data.links, ops);
const step = (id, n) => Array.from({ length: Math.abs(n) }, () => ({ do: n > 0 ? 'add' : 'remove', id }));
const id = (name) => plan.findIndex((b) => b.name === name);
const area = (b) => b.foot.reduce((a, p) => a + polyArea(p), 0);
const areaAt = (b, y) => b.layers.filter((l) => l.y0 < y && l.y1 > y).reduce((a, l) => a + l.polys.reduce((s, p) => s + polyArea(p), 0), 0);
const open = plan.filter((b) => b.open);
const build = (i, as = 'building') => ({ do: 'build', id: i, as });
// two house lots next to each other on one block, each with a house
const [A, B] = data.links.find(([i, j]) => [i, j].every((k) => plan[k].open && plan[k].zone === 'T3' && plan[k].houses.length === 1 && area(plan[k]) < 6000));

describe('lots with no new building', () => {
  it('are offered in the plan\'s denser zones, and never under something that is there', () => {
    const n = (z) => open.filter((b) => b.zone === z).length;
    expect([n('T3'), n('T4'), n('T5'), n('commercial'), n('deck'), n('park'), n('public')]).toEqual([48, 6, 1, 8, 2, 1, 1]);
    const built = plan.filter((b) => !b.open).flatMap((b) => b.foot || b.layers.filter((l) => l.y0 === 0).flatMap((l) => l.polys));
    const road = data.land.road.map((p) => p.map((r) => r.reduce((o, v, i) => (i % 2 ? [...o.slice(0, -1), [o[o.length - 1][0], v / 10]] : [...o, [v / 10, 0]]), [])));
    for (const b of open) {
      expect(area(b), `lot ${b.on}`).toBeGreaterThan(1500);
      for (const p of b.foot) expect(meets(p, [...built, ...road]), `lot ${b.on}`).toBe(false);
    }
  });

  it('come after everything that is drawn, so changes saved before still fit', () => {
    expect(plan.findIndex((b) => b.open)).toBe(plan.length - open.length);
  });

  it('stay as they are until something is built', () => {
    for (const b of open) expect(run(...step(b.id, 2), { do: 'convert', id: b.id }, { do: 'clear', id: b.id })[b.id].changed).toBe(false);
    expect(housesGone(run()).size).toBe(0);
  });
});

describe('building on a lot', () => {
  it('puts a one-floor building on the whole lot, as tall as most ground floors in the design', () => {
    const b = run(build(A))[A];
    expect([b.name, b.open, b.floors, b.H, b.changed]).toEqual(['New building', false, 1, 14, true]);
    expect(areaAt(b, 5)).toBeCloseTo(area(plan[A]), 0);
  });

  it('puts one level of parking on it instead, as tall as most parking levels in the design', () => {
    const b = run(build(A, 'parking'))[A];
    expect([b.name, b.open, b.deck, b.floors, b.H]).toEqual(['New parking', false, true, 1, 11.4]);
  });

  it('takes floors like any other building', () => {
    const b = run(build(A), ...step(A, 3))[A];
    expect([b.floors, b.H]).toEqual([4, expect.closeTo(14 + 3 * 11.6, 1)]);
    expect(run(build(A), ...step(A, 3), ...step(A, -3))[A]).toEqual(run(build(A))[A]);
  });

  it('swaps between a building and parking, with the floor heights of each', () => {
    const three = [build(A), ...step(A, 2)],
      p = run(...three, { do: 'convert', id: A })[A];
    expect([p.name, p.deck, p.floors, p.H]).toEqual(['New parking', true, 3, expect.closeTo(3 * 11.4, 1)]);
    expect(run(...three, { do: 'convert', id: A }, { do: 'convert', id: A })[A]).toEqual(run(...three)[A]);
    const up = run(...three, { do: 'convert', id: A }, ...step(A, 1), { do: 'convert', id: A })[A];
    expect([up.name, up.floors, up.H]).toEqual(['New building', 4, expect.closeTo(14 + 3 * 11.6, 1)]);
  });

  it('takes down the house and the trees on that lot only', () => {
    const P = run(build(A));
    expect([...housesGone(P)]).toEqual(plan[A].houses);
    const trees = [];
    for (let k = 0; k < data.trees.length; k += 5) trees.push([data.trees[k], data.trees[k + 1]]);
    const gone = trees.length - treesLeft(trees, P).length;
    expect(gone).toBeGreaterThanOrEqual(0);
    expect(gone).toBeLessThan(12);
  });

  it('can be cleared again, whatever was done to it', () => {
    expect(run(build(A), ...step(A, 3), { do: 'convert', id: A }, { do: 'clear', id: A })).toEqual(run());
    // a combined building gives every lot back
    expect(run(build(A), { do: 'combine', id: A, with: B }, { do: 'clear', id: A })).toEqual(run());
  });

  it('only clears lots that were open to begin with', () => {
    const i = id('T-5');
    expect(run(...step(i, 1), { do: 'clear', id: i })[i].floors).toBe(12);
  });

  it('only builds where nothing is built yet', () => {
    const i = id('T-5');
    expect(run(build(i))).toEqual(run());
    expect(run(build(A), ...step(A, 2), build(A, 'parking'))[A].floors).toBe(3);
    expect(run({ do: 'build', id: A, as: 'castle' })).toEqual(run());
  });

  it('combines with the open lot next to it, and both houses go', () => {
    const P = run(build(A), ...step(A, 1), { do: 'combine', id: A, with: B });
    expect([P[A].name, P[A].floors, P[B].into]).toEqual(['New building, combined', 2, A]);
    expect(areaAt(P[A], 5)).toBeGreaterThan(area(plan[A]) + area(plan[B]) - 30);
    expect([...housesGone(P)].sort()).toEqual([...plan[A].houses, ...plan[B].houses].sort());
    expect(new Set(P[A].on)).toEqual(new Set([...plan[A].on, ...plan[B].on]));
  });

  it('builds on every open lot, as a building or as parking', () => {
    for (const as of ['building', 'parking']) {
      const P = run(...open.flatMap((b) => [build(b.id, as), ...step(b.id, 2)]));
      for (const b of open) {
        expect(P[b.id].floors, `lot ${b.on}`).toBe(3);
        expect(areaAt(P[b.id], P[b.id].H - 1), `lot ${b.on}`).toBeCloseTo(area(b), 0);
      }
    }
  });
});

describe('parking levels', () => {
  it('adds a level as tall as the one it copies, and loses the count of spaces', () => {
    const i = id('Long garage'),
      b = run(...step(i, 1))[i];
    expect([b.deck, b.floors, b.H]).toEqual([true, 5, expect.closeTo(46 + 11.7, 1)]);
    const j = id('Two-level parking deck'),
      c = run(...step(j, 1))[j];
    expect([c.floors, c.H, c.stalls]).toEqual([3, expect.closeTo(21.5 + 11.4, 1), undefined]);
    expect(run(...step(j, 1), ...step(j, -1))[j]).toEqual(run()[j]);
  });

  it('goes down to surface parking and back up', () => {
    const i = id('Two-level parking deck'),
      one = run(...step(i, -1))[i],
      flat = run(...step(i, -2))[i];
    expect([one.floors, one.H, one.deck]).toEqual([1, 11.4, true]);
    expect([flat.floors, flat.H, flat.deck, flat.lot, flat.layers]).toEqual([0, 0, false, true, []]);
    expect(run(...step(i, -5))[i]).toEqual(flat);
    expect(run(...step(i, -2), ...step(i, 2))[i]).toEqual(run()[i]);
  });

  it('turns a surface lot into a deck', () => {
    const i = id('Courtyard parking'),
      b = run(...step(i, 2))[i];
    expect([b.name, b.deck, b.lot, b.floors, b.H]).toEqual(['Courtyard parking', true, false, 2, expect.closeTo(22.8, 1)]);
    expect(areaAt(b, 15)).toBeCloseTo(area(plan[i]), 0);
  });

  it('clears the trees on a deck whose roof moved', () => {
    const trees = [];
    for (let k = 0; k < data.trees.length; k += 5) trees.push([data.trees[k], data.trees[k + 1]]);
    expect(treesLeft(trees, run(...step(id('Two-level parking deck'), 1)))).toHaveLength(trees.length - 12);
  });

  it('turns a building into parking with the same shape, and back', () => {
    const i = id('Grocery building'),
      b = run({ do: 'convert', id: i })[i];
    expect([b.name, b.deck, b.floors, b.H]).toEqual(['Grocery building, now parking', true, 7, plan[i].H]);
    expect(b.layers).toEqual(plan[i].layers);
    expect(run({ do: 'convert', id: i }, { do: 'convert', id: i })[i]).toEqual(run()[i]);
    const down = run({ do: 'convert', id: i }, ...step(i, -2), { do: 'convert', id: i })[i];
    expect([down.name, down.deck, down.floors, down.lost]).toEqual(['Grocery building', false, 5, undefined]);
  });

  it('measures the parking on every level, with the open one on the two-level deck\'s roof', () => {
    const two = id('Two-level parking deck'),
      four = id('Long garage'),
      flat = id('Courtyard parking');
    for (const [i, n] of [[two, 2], [four, 4], [flat, 1]]) expect(parkingArea(run()[i]), plan[i].name).toBeCloseTo(n * area(plan[i]), -1);
    expect(parkingArea(run(...step(two, 1))[two])).toBeCloseTo(3 * area(plan[two]), -1);
  });

  it('remembers the spaces that were there when a changed deck becomes a building', () => {
    const i = id('Two-level parking deck');
    expect(run(...step(i, 1), { do: 'convert', id: i })[i].lost).toEqual({ n: 367, about: false });
  });

  it('combines parking with the lot next door into one bigger deck', () => {
    const P = run(build(A, 'parking'), ...step(A, 1), { do: 'combine', id: A, with: B });
    expect([P[A].deck, P[A].floors, P[A].H, P[B].into]).toEqual([true, 2, expect.closeTo(22.8, 1), A]);
    expect(area(P[A])).toBeGreaterThan(area(plan[A]) + area(plan[B]) - 30);
    // surface parking stays flat
    const flat = run(build(A, 'parking'), ...step(A, -1), { do: 'combine', id: A, with: B })[A];
    expect([flat.lot, flat.H, flat.layers]).toEqual([true, 0, []]);
    expect(area(flat)).toBeGreaterThan(area(plan[A]) + area(plan[B]) - 30);
  });

  it('never leaves a gap or an empty level, whatever is done', () => {
    for (const b of plan.filter((p) => !p.open))
      for (const ops of [[{ do: 'convert', id: b.id }, ...step(b.id, 2)], [{ do: 'convert', id: b.id }, ...step(b.id, -2)], [...step(b.id, 2), { do: 'convert', id: b.id }], [...step(b.id, -1), { do: 'convert', id: b.id }, ...step(b.id, 1), { do: 'convert', id: b.id }]]) {
        const c = run(...ops)[b.id];
        if (c.lot) continue;
        expect(Math.max(...c.layers.map((l) => l.y1)), b.name).toBeCloseTo(c.H, 5);
        expect(c.floors, b.name).toBeGreaterThan(0);
        for (const l of c.layers) if (l.y0 > 0) expect(c.layers.some((m) => Math.abs(m.y1 - l.y0) < 0.5), `${b.name} at ${l.y0}`).toBe(true);
      }
  });
});

it('offers open lots as neighbors, but an open lot has to be built on first', () => {
  expect(neighbors(run(build(A)), data.links, A)).toContain(B);
  expect(run({ do: 'combine', id: A, with: B })).toEqual(run());
});

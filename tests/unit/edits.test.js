import { describe, expect, it } from 'vitest';
import data from '../../src/data/design.json';
import { join, polyArea } from '../../src/layout/clip.js';
import { readDesign } from '../../src/layout/design.js';
import { neighbors, replay, treesLeft } from '../../src/layout/edits.js';

const plan = readDesign(data);
const run = (...ops) => replay(plan, data.links, ops);
const add = (id, n = 1) => Array.from({ length: Math.abs(n) }, () => ({ do: n > 0 ? 'add' : 'remove', id }));
const id = (name) => plan.findIndex((b) => b.name === name);
const areaAt = (b, y) => b.layers.filter((l) => l.y0 < y && l.y1 > y).reduce((a, l) => a + l.polys.reduce((s, p) => s + polyArea(p), 0), 0);
const homes = plan.filter((b) => !b.deck && !b.lot);

describe('adding and removing floors', () => {
  it('changes nothing until something is changed', () => {
    expect(run().map((b) => [b.name, b.H, b.floors, b.layers])).toEqual(plan.map((b) => [b.name, b.H, b.floors, b.layers]));
    expect(run().some((b) => b.changed)).toBe(false);
  });

  it('adds a floor as tall as the one it copies', () => {
    const i = id('Boulevard, lot 6'),
      b = run(...add(i))[i];
    expect([b.floors, b.H, b.changed]).toEqual([8, expect.closeTo(84.4 + 11.6, 1), true]);
  });

  it('removes a floor and brings the height down with it', () => {
    const i = id('Boulevard, lot 6'),
      b = run(...add(i, -2))[i];
    expect(b.floors).toBe(5);
    expect(b.H).toBeCloseTo(61.1, 1);
  });

  it('keeps a stepped top when floors go in or out below it', () => {
    const i = id('T-5'),
      was = plan[i],
      up = run(...add(i, 2))[i],
      down = run(...add(i, -3))[i];
    expect([up.floors, down.floors]).toEqual([13, 8]);
    for (const b of [up, down]) {
      expect(areaAt(b, b.H - 1)).toBeCloseTo(areaAt(was, was.H - 1), 0);
      expect(areaAt(b, b.H - 15)).toBeCloseTo(areaAt(was, was.H - 15), 0);
    }
  });

  it('puts back exactly what was removed', () => {
    for (const b of homes) {
      const n = b.floors - 1,
        again = run(...add(b.id, -n), ...add(b.id, n))[b.id];
      expect(again.layers, b.name).toEqual(b.layers);
      expect([again.H, again.floors, again.changed], b.name).toEqual([b.H, b.floors, false]);
    }
  });

  it('counts a building as unchanged again once an added floor is taken back out', () => {
    for (const b of homes) expect(run(...add(b.id, 3), ...add(b.id, -3))[b.id], b.name).toEqual(run()[b.id]);
  });

  it('starts over when asked, and that can be undone like any other change', () => {
    const i = id('T-5');
    expect(run(...add(i, 3), { do: 'reset' })).toEqual(run());
    expect(run(...add(i, 3), { do: 'reset' }, ...add(i))[i].floors).toBe(12);
  });

  it('stops at one floor', () => {
    for (const b of homes) {
      const one = run(...add(b.id, -30))[b.id];
      expect(one.floors, b.name).toBe(1);
      expect(one.H, b.name).toBeGreaterThan(9);
      expect(one.H, b.name).toBeLessThan(24);
    }
  });

  it('never leaves a gap or a floor hanging, whatever is added or removed', () => {
    for (const b of homes)
      for (const n of [4, -1, -2, -3, -5, -8]) {
        const c = run(...add(b.id, n))[b.id];
        expect(Math.max(...c.layers.map((l) => l.y1)), b.name).toBeCloseTo(c.H, 5);
        expect(Math.min(...c.layers.map((l) => l.y0)), b.name).toBe(0);
        for (const l of c.layers) {
          expect(l.y1, b.name).toBeGreaterThan(l.y0);
          if (l.y0 > 0) expect(c.layers.some((m) => Math.abs(m.y1 - l.y0) < 0.5), `${b.name} ${n} at ${l.y0}`).toBe(true);
        }
      }
  });
});

describe('converting parking', () => {
  it('turns a deck into a building with the same outline and levels, and counts the spaces lost', () => {
    const i = id('Two-level parking deck'),
      b = run({ do: 'convert', id: i })[i];
    expect([b.name, b.deck, b.floors, b.H, b.lost]).toEqual(['Former two-level parking deck', false, 1, 21.5, 367]);
    const g = id('Long garage'),
      c = run({ do: 'convert', id: g })[g];
    expect([c.floors, c.H, c.lost]).toEqual([4, 46, null]); // the model gives no count for this one
    expect(areaAt(c, 5)).toBeCloseTo(areaAt(plan[g], 5), -3);
  });

  it('fills the slot where the car ramp was', () => {
    const b = plan[id('Two-level parking deck')];
    // the model leaves a slot 29 ft wide and 192 ft long in a deck of 119,703 sq ft
    expect(polyArea(b.foot[0])).toBeGreaterThan(119_703 + 29 * 192 - 500);
    expect(areaAt(b, 5)).toBeCloseTo(polyArea(b.foot[0]), 0);
  });

  it('starts a building on a surface lot with one ground floor, as tall as most in the design', () => {
    const i = id('Courtyard parking'),
      b = run({ do: 'convert', id: i })[i];
    expect([b.lot, b.floors, b.H]).toEqual([false, 1, 14]);
    expect(areaAt(b, 5)).toBeCloseTo(polyArea(plan[i].foot[0]), 0);
  });

  it('adds upper floors at the usual upper floor height, not the tall ground floor height', () => {
    const i = id('Two-level parking deck'),
      b = run({ do: 'convert', id: i }, ...add(i, 2))[i];
    expect(b.floors).toBe(3);
    expect((b.H - 21.5) / 2).toBeGreaterThan(11);
    expect((b.H - 21.5) / 2).toBeLessThan(12);
  });

  it('leaves parking alone until it is converted', () => {
    const i = id('Long garage');
    expect(run(...add(i, 3))[i]).toEqual(run()[i]);
  });

  it('clears the trees that stood on the parking, and no others', () => {
    const trees = [];
    for (let k = 0; k < data.trees.length; k += 5) trees.push([data.trees[k], data.trees[k + 1]]);
    expect(treesLeft(trees, run())).toHaveLength(trees.length);
    expect(treesLeft(trees, run({ do: 'convert', id: id('Two-level parking deck') }))).toHaveLength(trees.length - 12);
    // with the new buildings hidden, only the 12 on the deck's roof go. The raised park keeps its trees
    expect(treesLeft(trees, run(), true)).toHaveLength(trees.length - 12);
  });
});

describe('combining lots', () => {
  const a = id('Boulevard, lot 6'),
    b = id('Boulevard, lot 7');

  it('offers only lots that sit side by side', () => {
    const names = neighbors(run(), data.links, a).map((i) => plan[i].name);
    expect(names.sort()).toEqual(['Boulevard, lot 5', 'Boulevard, lot 7', 'Two-level parking deck']);
  });

  it('makes one building with the first one\'s floors', () => {
    const P = run({ do: 'combine', id: a, with: b }),
      c = P[a];
    expect([c.name, c.floors, c.H]).toEqual(['Boulevard, lots 6 and 7', 7, 84.4]);
    expect(P[b].into).toBe(a);
    expect(P[b].layers).toEqual([]);
    for (const y of [5, 80]) {
      const l = c.layers.filter((m) => m.y0 < y && m.y1 > y);
      expect(l.flatMap((m) => m.polys), 'one shape').toHaveLength(1);
      expect(areaAt(c, y)).toBeCloseTo(areaAt(plan[a], 5) + areaAt(plan[b], 5), -2);
    }
  });

  it('stands on the original lots of both', () => {
    const c = run({ do: 'combine', id: a, with: b })[a];
    expect(new Set(c.on)).toEqual(new Set([...plan[a].on, ...plan[b].on]));
    expect(c.on).toHaveLength(new Set(c.on).size);
  });

  it('keeps going: a combined building has both sets of neighbors and can take more floors', () => {
    const ops = [{ do: 'combine', id: a, with: b }],
      names = neighbors(run(...ops), data.links, a).map((i) => plan[i].name);
    expect(names.sort()).toEqual(['Boulevard, lot 5', 'Boulevard, lot 8', 'Two-level parking deck']);
    const c = run(...ops, { do: 'combine', id: id('Boulevard, lot 8'), with: a }, ...add(id('Boulevard, lot 8')));
    expect(c[id('Boulevard, lot 8')].name).toBe('Boulevard, lots 6, 7 and 8');
    expect(c[id('Boulevard, lot 8')].floors).toBe(7);
    expect([c[a].into, c[b].into]).toEqual([id('Boulevard, lot 8'), id('Boulevard, lot 8')]);
  });

  it('takes in parking next door, which stops being parking', () => {
    const i = data.links.map(([p, q]) => [p, q]).find(([p, q]) => plan[p].name === 'Building' && plan[q].name === 'Courtyard parking')[0],
      lot = id('Courtyard parking'),
      P = run({ do: 'combine', id: i, with: lot });
    expect(P[lot].into).toBe(i);
    expect(P[i].floors).toBe(plan[i].floors);
    expect(areaAt(P[i], 5)).toBeGreaterThan(areaAt(plan[i], 5) + polyArea(plan[lot].foot[0]));
    expect(P[i].lost).toBe(null);
  });

  it('joins every pair side by side into whole floors, with no slivers', () => {
    for (const [i, j] of data.links) {
      const ops = plan[i].deck || plan[i].lot ? [{ do: 'convert', id: i }] : [],
        c = run(...ops, { do: 'combine', id: i, with: j })[i],
        tag = `${plan[i].name} + ${plan[j].name}`,
        ground = c.layers.filter((l) => l.y0 === 0).flatMap((l) => l.polys),
        drawn = [i, j].map((k) => join(plan[k].foot || plan[k].layers.filter((l) => l.y0 === 0).flatMap((l) => l.polys)).length);
      // some buildings are drawn in two pieces, so joining them can leave two, but never more than before
      expect(ground.length, tag).toBeLessThan(drawn[0] + drawn[1]);
      expect(c.H, tag).toBeCloseTo(run(...ops)[i].H, 5);
      for (const l of c.layers) for (const p of l.polys) expect(polyArea(p), tag).toBeGreaterThan(25);
    }
  });

  it('ignores a pair that is not side by side', () => {
    expect(run({ do: 'combine', id: a, with: id('T-5') })).toEqual(run());
  });
});

it('skips changes it does not understand, such as ones saved by an older version', () => {
  expect(run({ do: 'paint', id: 3 }, { do: 'add', id: 9999 }, { do: 'combine', id: 1, with: 1 })).toEqual(run());
});

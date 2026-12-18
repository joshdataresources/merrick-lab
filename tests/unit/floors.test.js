import { describe, expect, it } from 'vitest';
import data from '../../src/data/design.json';
import { readDesign, readRoom, readSites } from '../../src/layout/design.js';
import { MOST_FLOORS, replay, spread } from '../../src/layout/edits.js';

const plan = [...readDesign(data), ...readSites(data)];
const run = (...ops) => replay(plan, [...data.links, ...data.siteLinks], ops, data.lots, readRoom(data));
const id = (name) => plan.findIndex((b) => b.name === name);
const floors = (i, n) => ({ do: 'floors', id: i, n });
const step = (i, n) => Array.from({ length: Math.abs(n) }, () => ({ do: n > 0 ? 'more' : 'less', id: i }));
const GROCERY = id('Grocery building'),
  DECK = id('Two-level parking deck'),
  COURT = id('Courtyard parking'),
  RIDER = id('Library Row, lot 3');

describe('setting how many floors', () => {
  it('gives the same building as adding or removing them one at a time', () => {
    expect(plan[GROCERY].floors).toBe(7);
    expect(run(floors(GROCERY, 10))[GROCERY]).toEqual(run(...step(GROCERY, 3))[GROCERY]);
    expect(run(floors(GROCERY, 4))[GROCERY]).toEqual(run(...step(GROCERY, -3))[GROCERY]);
  });

  it('works on every building and deck, up and down', () => {
    for (const b of plan.filter((x) => !x.open && !x.site)) {
      for (const n of [1, 3, 12]) {
        const c = run(floors(b.id, n))[b.id];
        expect(c.floors, b.name).toBe(n);
        expect(Math.max(...c.layers.map((l) => l.y1)), b.name).toBeCloseTo(c.H, 5);
      }
    }
  });

  it('leaves it as drawn when the number is the one it has, or comes back to it', () => {
    expect(run(floors(GROCERY, 7))[GROCERY].changed).toBe(false);
    expect(run(floors(GROCERY, 9), floors(GROCERY, 7))[GROCERY].changed).toBe(false);
  });

  it('keeps one floor on a building, and takes parking down to a surface lot', () => {
    expect(run(floors(GROCERY, 0))[GROCERY].floors).toBe(1);
    expect([run(floors(DECK, 0))[DECK].lot, run(floors(DECK, 0))[DECK].floors]).toEqual([true, 0]);
    expect([run(floors(COURT, 3))[COURT].deck, run(floors(COURT, 3))[COURT].floors]).toEqual([true, 3]);
  });

  it('stops at a number no one means, and skips what is not a number', () => {
    expect(run(floors(GROCERY, 5000))[GROCERY].floors).toBe(MOST_FLOORS);
    for (const n of [undefined, null, 'x', NaN, 4.5, -2]) expect(run(floors(GROCERY, n))[GROCERY].changed, `${n}`).toBe(false);
    const open = plan.find((b) => b.open).id;
    expect(run(floors(open, 5))[open]).toEqual(run()[open]);
  });

  it('lifts a building that stands on the deck', () => {
    const mid = (b) => [0, 1].map((k) => (Math.min(...b.map((p) => p[k])) + Math.max(...b.map((p) => p[k]))) / 2),
      from = mid(plan[RIDER].layers[0].polys[0][0]),
      put = { do: 'move', id: RIDER, by: [200 - from[0], 300 - from[1]] };
    expect(run(put)[RIDER].under).toBe(DECK);
    const P = run(put, floors(DECK, 4));
    expect([P[RIDER].under, P[RIDER].up]).toEqual([DECK, P[DECK].H]);
  });
});

it('measures how wide and how deep something is at its widest', () => {
  expect(spread([[[[0, 0], [100, 0], [100, 40], [0, 40]]]])).toEqual([100, 40]);
  expect(spread(plan[DECK].foot).map(Math.round)).toEqual([507, 376]);
});

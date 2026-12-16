import { describe, expect, it } from 'vitest';
import data from '../../src/data/design.json';
import { overlap, pairs, polyArea } from '../../src/layout/clip.js';
import { readDesign } from '../../src/layout/design.js';
import { housesGone, keepOn, neighbors, replay, treesLeft } from '../../src/layout/edits.js';

const plan = readDesign(data);
const run = (...ops) => replay(plan, data.links, ops, data.lots);
const id = (name) => plan.findIndex((b) => b.name === name);
const move = (i, ...by) => ({ do: 'move', id: i, by });
const ground = (b) => b.layers.filter((l) => l.y0 === 0).flatMap((l) => l.polys);
const corner = (b) => (b.layers.length ? b.layers[0].polys : b.foot)[0][0][0];
const middle = (polys) => {
  const p = polys.flatMap((q) => q[0]);
  return [0, 1].map((k) => (Math.min(...p.map((c) => c[k])) + Math.max(...p.map((c) => c[k]))) / 2);
};
/** What it takes to put the middle of one over the middle of another. */
const onto = (a, b) => middle(b).map((v, k) => v - middle(a)[k]);
const houses = data.houses.length / 15;
const boxes = Array.from({ length: houses }, (_, h) => data.houses.slice(h * 15, h * 15 + 4).map((v) => v / 10));
const trees = [];
for (let k = 0; k < data.trees.length; k += 5) trees.push([data.trees[k], data.trees[k + 1]]);

const A = id('Grocery building'),
  DECK = id('Two-level parking deck'),
  SMALL = id('Library Row, lot 3');

describe('moving one mass', () => {
  it('moves that one and nothing else', () => {
    for (const i of [A, DECK, id('Courtyard parking')]) {
      const was = run(),
        P = run(move(i, 100, -40));
      expect(corner(P[i]), plan[i].name).toEqual([expect.closeTo(corner(was[i])[0] + 100, 5), expect.closeTo(corner(was[i])[1] - 40, 5)]);
      expect([P[i].H, P[i].floors, P[i].changed]).toEqual([was[i].H, was[i].floors, true]);
      was.forEach((b, j) => j !== i && expect(P[j], b.name).toEqual(b));
    }
  });

  it('adds up, one drag after another, and goes back where it was drawn', () => {
    expect(run(move(A, 100, 0), move(A, -30, 20))[A].at).toEqual([70, 20]);
    expect(run(move(A, 100, 0), { do: 'back', id: A })).toEqual(run());
    expect(run(move(A, 100, 0), { do: 'reset' })).toEqual(run());
  });

  it('keeps its place when its floors or its type change', () => {
    const P = run(move(A, 100, 0), { do: 'more', id: A }, { do: 'put', id: A, as: 'deck' });
    expect([P[A].deck, P[A].at]).toEqual([true, [100, 0]]);
    const back = run(move(A, 100, 0), { do: 'more', id: A }, { do: 'less', id: A })[A];
    expect(corner(back)).toEqual(corner(run(move(A, 100, 0))[A]));
    // a change made before the move is kept too, and undone in place
    expect(run({ do: 'more', id: A }, move(A, 100, 0), { do: 'less', id: A })[A].at).toEqual([100, 0]);
  });

  it('leaves an open lot where it is, and skips a move that makes no sense', () => {
    const open = plan.find((b) => b.open).id;
    expect(run(move(open, 50, 50))).toEqual(run());
    expect(run({ do: 'move', id: A })).toEqual(run());
  });

  it('can be cleared or undone with the lot it was built on', () => {
    const open = plan.find((b) => b.open).id;
    expect(run({ do: 'put', id: open, as: 'building' }, move(open, 300, 0), { do: 'clear', id: open })).toEqual(run());
  });

  it('is not next to its old neighbors any more', () => {
    const P = run(move(SMALL, 0, 400)),
      next = id('Library Row, lot 4');
    expect(neighbors(run(), data.links, SMALL)).toContain(next);
    expect(neighbors(P, data.links, SMALL)).toEqual([]);
    expect(neighbors(P, data.links, next)).not.toContain(SMALL);
    expect(run(move(SMALL, 0, 400), { do: 'combine', id: next, with: SMALL })[SMALL].into).toBe(undefined);
  });
});

describe('where it lands', () => {
  const T3 = plan.find((b) => b.open && b.zone === 'T3' && b.houses.length === 1);

  it('takes the zone and the lots under it, and drops a walking time that no longer fits', () => {
    const P = run(move(SMALL, ...onto(ground(plan[SMALL]), T3.foot)));
    expect([plan[SMALL].zone, P[SMALL].zone]).toEqual(['T5', 'T3']);
    expect(P[SMALL].on).toContain(T3.on[0]);
    expect(P[SMALL].min).toBe(undefined);
    // and the rule of that zone
    expect(run(move(SMALL, ...onto(ground(plan[SMALL]), T3.foot)), { do: 'match', id: SMALL })[SMALL].floors).toBe(3);
  });

  it('has no zone off the lots', () => {
    const [x0, y0] = data.base.map((v) => v / 10),
      [x, y] = middle(ground(plan[SMALL])),
      b = run(move(SMALL, 1000 - x, -490 - y))[SMALL]; // the middle of Sunrise Hwy
    expect(x0 < 1000 && y0 < -490).toBe(true);
    expect([b.zone, b.on]).toEqual([undefined, []]);
  });

  it('takes the houses and trees under it, and no others', () => {
    const P = run(move(SMALL, ...onto(ground(plan[SMALL]), T3.foot))),
      gone = housesGone(P, boxes);
    expect(gone.size).toBeGreaterThan(0);
    for (const h of gone) {
      const [a, b, c, d] = boxes[h];
      expect(overlap(ground(P[SMALL]), [[[[a, b], [c, b], [c, d], [a, d]]]])).toBeGreaterThan(0.25 * (c - a) * (d - b));
    }
    expect(housesGone(run(), boxes).size).toBe(0);
    expect(treesLeft(trees, P).length).toBeLessThanOrEqual(trees.length);
    // the trees on the deck's roof do not hang in the air when the deck has moved
    expect(treesLeft(trees, run(move(DECK, 3000, 0))).length).toBeLessThanOrEqual(trees.length - 12);
  });

  it('keeps an open lot free of a second building when the lots are filled', () => {
    const P = run(move(SMALL, ...onto(ground(plan[SMALL]), T3.foot)), { do: 'fill' });
    // the building covers all of this small lot, so it is off the board
    expect([P[T3.id].made, P[T3.id].into]).toEqual([undefined, null]);
    expect(run({ do: 'fill' })[T3.id].made).toBe(true);
  });
});

describe('a building on parking', () => {
  const on = move(SMALL, ...onto(ground(plan[SMALL]), plan[DECK].foot));

  it('stands on the roof of the deck it is dropped on', () => {
    const b = run(on)[SMALL];
    expect([b.up, b.under]).toEqual([plan[DECK].H, DECK]);
    expect([b.H, b.layers[0].y0]).toEqual([plan[SMALL].H, 0]);
  });

  it('goes up and down with the deck, and back to the ground when the deck goes', () => {
    expect(run(on, { do: 'more', id: DECK })[SMALL].up).toBeCloseTo(21.5 + 11.4, 1);
    expect(run(on, move(DECK, 2000, 0))[SMALL].up).toBe(undefined);
    expect(run(on, { do: 'put', id: DECK, as: 'building' })[SMALL].up).toBe(undefined);
    expect(run(on, { do: 'less', id: DECK }, { do: 'less', id: DECK })[SMALL].up).toBe(undefined);
  });

  it('does not lift anything that is drawn, or parking', () => {
    expect(run().some((b) => b.up)).toBe(false);
    const g = id('Long garage');
    expect(run(move(g, ...onto(ground(plan[g]), plan[DECK].foot)))[g].up).toBe(undefined);
  });

  it('needs at least half of the building over the deck', () => {
    const [x0] = [Math.min(...plan[DECK].foot[0][0].map((c) => c[0]))],
      [dx, dy] = onto(ground(plan[SMALL]), plan[DECK].foot),
      cx = middle(plan[DECK].foot)[0];
    expect(run(move(SMALL, dx - (cx - x0) - 5, dy))[SMALL].up).toBe(undefined);
  });
});

it('keeps a mass that is dragged on the model, from end to end', () => {
  const base = data.base.map((v) => v / 10),
    reach = (b) => [0, 1].flatMap((k) => [Math.min, Math.max].map((f) => f(...ground(b).flatMap((p) => p[0].map((c) => c[k])))));
  for (const i of [id('Grocery building'), SMALL])
    for (const far of [[-9000, 0], [9000, 9000], [0, -9000]]) {
      const [x0, x1, y0, y1] = reach(run(move(i, ...keepOn(plan[i], far, base)))[i]);
      expect(x0 >= base[0] - 0.1 && y0 >= base[1] - 0.1 && x1 <= base[2] + 0.1 && y1 <= base[3] + 0.1, plan[i].name).toBe(true);
    }
  expect(keepOn(plan[SMALL], [12.34, -5], base)).toEqual([12.3, -5]);
  // one that is drawn past the edge can stay there, but goes no further
  const g = plan[id('Long garage')],
    wide = [0, base[1], 100, base[3]];
  expect(keepOn(g, [0, 0], wide)).toEqual([0, 0]);
});

it('measures how much ground two shapes share', () => {
  const sq = (x, y, s) => [[[x, y], [x + s, y], [x + s, y + s], [x, y + s]]];
  expect(overlap([sq(0, 0, 10)], [sq(5, 5, 10)])).toBeCloseTo(25);
  expect(overlap([sq(0, 0, 10)], [sq(20, 0, 10)])).toBe(0);
  expect(overlap([sq(0, 0, 10)], [])).toBe(0);
  expect(overlap([sq(0, 0, 10)], [sq(0, 0, 10)])).toBeCloseTo(polyArea(sq(0, 0, 10)));
  expect(pairs([10, 20])).toEqual([[1, 2]]);
});

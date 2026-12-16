import { describe, expect, it } from 'vitest';
import data from '../../src/data/design.json';
import { minus, overlap, pairs, polyArea } from '../../src/layout/clip.js';
import { readDesign, readRoom, readSites } from '../../src/layout/design.js';
import { housesGone, parkingArea, replay, snap, treesLeft } from '../../src/layout/edits.js';

const drawn = readDesign(data),
  plan = [...drawn, ...readSites(data)],
  links = [...data.links, ...data.siteLinks],
  room = readRoom(data);
const run = (...ops) => replay(plan, links, ops, data.lots, room);
const id = (name) => plan.findIndex((b) => b.name === name);
const area = (polys) => polys.reduce((a, p) => a + polyArea(p), 0);
const ground = (b) => b.layers.filter((l) => l.y0 === 0).flatMap((l) => l.polys);
const on = (P) => P.filter((b) => b.into === undefined);
const lot = (k) => plan.findIndex((b) => (b.open || b.site) && b.on[0] === k); // by its number in the regulating plan
const drop = (as, ...ids) => ({ do: 'drop', as, ids });
const pull = (i, side, by) => ({ do: 'pull', id: i, side, by });
const trees = [];
for (let k = 0; k < data.trees.length; k += 5) trees.push([data.trees[k], data.trees[k + 1]]);
const ok = (b) => {
  expect(Math.max(...b.layers.map((l) => l.y1)), b.name).toBeCloseTo(b.H, 5);
  expect(Math.min(...b.layers.map((l) => l.y0)), b.name).toBe(0);
  for (const l of b.layers) if (l.y0 > 0) expect(b.layers.some((m) => Math.abs(m.y1 - l.y0) < 0.5), `${b.name} at ${l.y0}`).toBe(true);
};

const EMPTY = { do: 'empty' },
  DECK = id('Two-level parking deck'),
  GROCERY = id('Grocery building'),
  BROWN = lot(498); // the big lot in the middle of T5

describe('the lots under the buildings', () => {
  it('are not on the board until it is cleared', () => {
    expect(data.sites.length).toBe(88);
    expect(on(run())).toHaveLength(drawn.length);
    expect(run().filter((b) => b.site).every((b) => b.into === null && !b.open)).toBe(true);
  });

  it('stay off the streets, and do not overlap', () => {
    const feet = on(run(EMPTY)).map((b) => b.foot);
    feet.forEach((f, i) => feet.forEach((g, j) => i < j && expect(overlap(f, g), `${i} ${j}`).toBeLessThan(150))); // traced by hand, so a foot or so
    const main = [[[[-40, 800], [0, 800], [0, 1200], [-40, 1200]]], [[[-700, -540], [700, -540], [700, -460], [-700, -460]]]]; // Merrick Ave, Sunrise Hwy
    for (const f of feet) expect(overlap(f, main)).toBe(0);
  });
});

describe('clearing the board', () => {
  it('leaves only open lots', () => {
    const P = on(run(EMPTY));
    expect(P.every((b) => b.open && !b.changed)).toBe(true);
    expect(P).toHaveLength(67 + 88);
  });

  it('also takes away what was added, moved or combined', () => {
    const open = plan.find((b) => b.open).id;
    expect(run({ do: 'put', id: open, as: 'deck' }, { do: 'move', id: GROCERY, by: [50, 0] }, { do: 'combine', id: id('Boulevard, lot 6'), with: id('Boulevard, lot 7') }, EMPTY)).toEqual(run(EMPTY));
  });

  it('keeps the trees and houses on the lots, without the ones on the decks\' roofs', () => {
    expect(treesLeft(trees, run(EMPTY)).length).toBeGreaterThan(trees.length - 40);
    expect(treesLeft(trees, run(EMPTY)).length).toBeLessThanOrEqual(trees.length - 12);
    expect(housesGone(run(EMPTY)).size).toBe(0);
  });

  it('gives the whole design back', () => {
    expect(run(EMPTY, drop('deck', BROWN), { do: 'reset' })).toEqual(run());
  });

  it('can be filled by zone in one go', () => {
    const P = on(run(EMPTY, { do: 'fill' }));
    for (const b of P.filter((x) => !x.open)) {
      expect([!!b.deck, b.floors], b.zone).toEqual({ T3: [false, 3], T4: [false, 4], T5: [false, 6], deck: [true, 2] }[b.zone]);
      ok(b);
    }
    expect(new Set(P.filter((b) => b.open).map((b) => b.zone))).toEqual(new Set(['commercial', 'park', 'public']));
  });
});

describe('dropping a building or parking', () => {
  it('fills the lot it lands on, by the zone', () => {
    const b = run(EMPTY, drop('building', BROWN))[BROWN];
    expect([b.name, b.deck, b.floors, b.changed]).toEqual(['New building', false, 6, true]);
    expect(area(ground(b))).toBeCloseTo(area(plan[BROWN].foot), -1);
    const p = run(EMPTY, drop('deck', BROWN))[BROWN];
    expect([p.name, p.deck, p.floors]).toEqual(['New parking', true, 2]);
    ok(b);
    ok(p);
  });

  it('covers several lots next to each other with one mass', () => {
    const three = [502, 503, 505].map(lot),
      P = run(EMPTY, drop('deck', ...three)),
      b = P[three[0]];
    expect([b.deck, b.floors, P[three[1]].into, P[three[2]].into]).toEqual([true, 2, three[0], three[0]]);
    expect(ground(b)).toHaveLength(1);
    expect(area(ground(b))).toBeGreaterThan(three.reduce((a, i) => a + area(plan[i].foot), 0) - 60);
    // in any order, as long as they touch in the end
    expect(area(ground(run(EMPTY, drop('deck', three[0], three[2], three[1]))[three[0]]))).toBeCloseTo(area(ground(b)), -1);
  });

  it('leaves out a lot across the street', () => {
    const P = run(EMPTY, drop('deck', BROWN, lot(561)));
    expect([P[BROWN].deck, P[lot(561)].open]).toEqual([true, true]);
  });

  it('puts the other type in place of a building or parking that is there', () => {
    expect(run(drop('deck', GROCERY))[GROCERY]).toMatchObject({ deck: true, floors: 2 });
    expect(run(drop('building', GROCERY))).toEqual(run());
  });

  it('is skipped when there is nothing to drop it on', () => {
    expect(run({ do: 'drop', as: 'deck' }, drop('deck', 9999), drop('castle', BROWN))).toEqual(run());
    expect(run(drop('deck', BROWN))).toEqual(run()); // that lot is under the design's buildings
  });
});

describe('erasing one', () => {
  it('opens the ground it stood on, so the same parking can go back', () => {
    const P = run({ do: 'erase', id: DECK }),
      b = P[DECK];
    expect([b.open, b.layers, b.into]).toEqual([true, [], undefined]);
    expect(area(b.foot)).toBeCloseTo(area(plan[DECK].foot), -1);
    P.forEach((x, i) => i !== DECK && expect(x, x.name).toEqual(run()[i]));
    expect(treesLeft(trees, P)).toHaveLength(trees.length - 12);
    const again = run({ do: 'erase', id: DECK }, drop('deck', DECK))[DECK];
    expect([again.deck, again.floors]).toEqual([true, 2]);
    expect(parkingArea(again)).toBeCloseTo(parkingArea(run()[DECK]), -2);
  });

  it('takes parking over the building that was erased beside it', () => {
    const six = id('Boulevard, lot 6'),
      P = run({ do: 'erase', id: six }, { do: 'combine', id: DECK, with: six });
    expect(P[six].into).toBe(DECK);
    expect(parkingArea(P[DECK])).toBeGreaterThan(parkingArea(run()[DECK]));
  });

  it('gives the open lot back, whatever was built on it', () => {
    const open = plan.find((b) => b.open).id;
    expect(run({ do: 'put', id: open, as: 'building' }, { do: 'more', id: open }, { do: 'erase', id: open })).toEqual(run());
    expect(run(EMPTY, drop('deck', ...[502, 503].map(lot)), { do: 'erase', id: lot(502) })).toEqual(run(EMPTY));
  });

  it('does nothing to a lot that is open', () => {
    expect(run({ do: 'erase', id: plan.find((b) => b.open).id })).toEqual(run());
  });
});

describe('stretching one over more lots', () => {
  const start = [EMPTY, drop('deck', lot(503))],
    at = run(...start)[lot(503)],
    reach = (b, k) => Math.max(...ground(b).flatMap((p) => p[0].map((c) => c[k])));

  it('moves one side out, over the next lot', () => {
    const b = run(...start, pull(lot(503), 'north', 25))[lot(503)];
    expect(reach(b, 1)).toBeCloseTo(reach(at, 1) + 25, 0);
    expect(reach(b, 0)).toBeCloseTo(reach(at, 0), 0);
    expect([b.deck, b.floors, ground(b).length]).toEqual([true, 2, 1]);
    ok(b);
  });

  it('stops at the street and at the next building', () => {
    const far = run(...start, pull(lot(503), 'east', 500))[lot(503)];
    expect(reach(far, 0)).toBeLessThan(-60); // the sidewalk on Merrick Ave
    const P = run(EMPTY, drop('building', lot(499)), drop('deck', lot(503)), pull(lot(503), 'north', 300));
    expect(overlap(ground(P[lot(503)]), ground(P[lot(499)]))).toBeLessThan(30);
  });

  it('takes even a small step into the ground of a building that was erased', () => {
    const six = id('Boulevard, lot 6'),
      was = run({ do: 'erase', id: six }),
      now = run({ do: 'erase', id: six }, pull(DECK, 'west', 10));
    expect(area(now[DECK].foot) - area(was[DECK].foot)).toBeGreaterThan(200);
  });

  it('moves one side in, and back out to where it was', () => {
    const b = run(...start, pull(lot(503), 'west', -60))[lot(503)];
    expect(area(ground(b))).toBeLessThan(area(ground(at)) - 2000);
    // the lot lines are traced by hand, so a foot of the alley can come along
    expect(Math.abs(area(ground(run(...start, pull(lot(503), 'west', -60), pull(lot(503), 'west', 60))[lot(503)])) - area(ground(at)))).toBeLessThan(150);
    // never down to nothing
    expect(area(ground(run(...start, pull(lot(503), 'west', -900))[lot(503)]))).toBeCloseTo(area(ground(at)), 0);
  });

  it('works on every building and deck that is drawn, on each side', () => {
    const before = run();
    for (const b of drawn.filter((x) => !x.open))
      for (const side of ['north', 'south', 'east', 'west'])
        for (const by of [20, -8]) {
          const c = run(pull(b.id, side, by))[b.id];
          if (!c.lot) ok(c);
          const [now, was] = [c, before[b.id]].map((x) => (x.lot ? area(x.foot) : area(ground(x))));
          if (by > 0) expect(now, `${b.name} ${side}`).toBeGreaterThan(was - 10);
          else expect(now, `${b.name} ${side}`).toBeLessThan(was + 10);
        }
  });

  it('leaves what is left of a lot it runs over, and takes the lot when nothing is', () => {
    const next = lot(502),
      P = run(...start, pull(lot(503), 'north', 12));
    expect([P[next].open, P[next].taken]).toEqual([true, true]);
    expect(area(P[next].foot)).toBeLessThan(area(plan[next].foot) - 1000);
    expect(run(...start, pull(lot(503), 'north', 200))[next].into).toBe(null);
  });

  it('works after a move, and the two undo separately', () => {
    const i = id('Library Row, lot 3'),
      P = run({ do: 'move', id: i, by: [0, 1200] }, pull(i, 'east', -10));
    expect(P[i].at).toEqual([0, 1200]);
    expect(area(ground(P[i]))).toBeLessThan(area(ground(run()[i])));
  });

  it('snaps to the edge of a lot that is close', () => {
    const b = run(...start)[lot(503)],
      lots = on(run(EMPTY)).map((x) => x.foot),
      top = Math.max(...plan[lot(502)].foot[0][0].map((c) => c[1])) - reach(b, 1);
    expect(snap(b, 'north', top - 5, lots)).toBeCloseTo(top, 1);
    expect(snap(b, 'north', top - 15, lots)).toBeCloseTo(top - 15, 1);
  });
});

describe('splitting a lot', () => {
  const half = [EMPTY, drop('deck', BROWN), pull(BROWN, 'east', -250)],
    open = (P) => P.findIndex((b) => b.open && b.into === undefined && b.slot === BROWN);

  it('opens the rest of the lot when its parking is pulled in', () => {
    const P = run(...half),
      rest = P[open(P)];
    expect(rest.id).toBe(open(P));
    expect([rest.name, rest.zone]).toEqual(['Original lot', 'T5']);
    expect(area(rest.foot) + area(ground(P[BROWN]))).toBeCloseTo(area(plan[BROWN].foot), -3);
    expect(overlap(rest.foot, ground(P[BROWN]))).toBeLessThan(5);
  });

  it('cuts straight across, also on a lot with a notch', () => {
    const P = run(...half),
      was = plan[BROWN].foot,
      right = Math.max(...was[0][0].map((c) => c[0])) - 250,
      left = minus(was, [[[[right, -2000], [5000, -2000], [5000, 2000], [right, 2000]]]]);
    expect(area(ground(P[BROWN]))).toBeCloseTo(area(left), -2);
    // and the rest is one piece on the other side of that line
    const rest = P[open(P)].foot;
    expect(rest).toHaveLength(1);
    expect(Math.min(...rest[0][0].map((c) => c[0]))).toBeCloseTo(right, 0);
  });

  it('puts a building on the rest, and opens what that one leaves over too', () => {
    const i = open(run(...half)),
      P = run(...half, drop('building', i));
    expect([P[i].deck, P[i].floors, P[BROWN].deck]).toEqual([false, 6, true]);
    expect(open(P)).toBe(-1);
    const Q = run(...half, drop('building', i), pull(i, 'north', -200)),
      j = open(Q);
    expect(j).toBeGreaterThan(i);
    expect(run(...half, drop('building', i), pull(i, 'north', -200), drop('deck', j))[j].deck).toBe(true);
    // each stays what it was
    expect(area(ground(run(...half, drop('building', i), pull(i, 'north', -200), drop('deck', j))[i]))).toBeCloseTo(area(ground(Q[i])), 0);
  });

  it('is one lot again when the pieces are erased', () => {
    const i = open(run(...half));
    expect(run(...half, drop('building', i), { do: 'erase', id: i }, { do: 'erase', id: BROWN })).toEqual(run(EMPTY));
    // the parking goes first, and the building keeps its part
    const P = run(...half, drop('building', i), { do: 'erase', id: BROWN });
    expect(P[BROWN].open).toBe(true);
    expect(overlap(P[BROWN].foot, ground(P[i]))).toBeLessThan(5);
  });

  it('opens the ground a building was moved away from', () => {
    const P = run({ do: 'move', id: GROCERY, by: [0, 900] }),
      i = P.findIndex((b) => b.open && b.slot === GROCERY);
    expect(area(P[i].foot)).toBeCloseTo(area(ground(plan[GROCERY])), -1);
    expect(run({ do: 'move', id: GROCERY, by: [0, 900] }, drop('deck', i))[i]).toMatchObject({ deck: true, floors: 2 });
  });
});

it('cuts one shape out of another and drops what is too thin to use', () => {
  const sq = (x, y, w, h = w) => [[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]];
  expect(area(minus([sq(0, 0, 100)], [sq(50, 0, 100)]))).toBeCloseTo(5000);
  expect(minus([sq(0, 0, 100)], [sq(4, 0, 200, 100)])).toEqual([]);
  expect(minus([sq(0, 0, 100)], [])).toEqual([sq(0, 0, 100)]);
  // a big piece with a long thin tail is still worth building on
  expect(area(minus([sq(0, 0, 1000, 60)], [sq(60, 4, 1000, 100)]))).toBeCloseTo(3600 + 940 * 4);
  expect(area(minus([sq(0, 0, 100)], [sq(4, 0, 200, 100)], true))).toBeCloseTo(400);
  expect(pairs([0, 10])).toEqual([[0, 1]]);
});

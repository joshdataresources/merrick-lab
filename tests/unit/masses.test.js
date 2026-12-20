import { describe, expect, it } from 'vitest';
import { join, minus, overlap, pairs, polyArea } from '../../src/layout/clip.js';
import { neighbors } from '../../src/layout/board.js';
import { fits, housesGone, MOST_FLOORS, parkingArea, snap, spacesIn, spread, staysGone, treesLeft } from '../../src/layout/edits.js';
import { area, board, data, drawn, drop, EMPTY, ground, id, land, lot, lots, NEW, on, only, run as all, solid, state } from './helpers.js';

const FREE = { do: 'hold', on: false };
/** The board after some changes, with floors that can go outside the zone's numbers. */
const run = (...ops) => all(FREE, ...ops).P;
const plain = run();
const step = (i, n) => Array.from({ length: Math.abs(n) }, () => ({ do: n > 0 ? 'more' : 'less', id: i }));
const floors = (i, n) => ({ do: 'floors', id: i, n });
const put = (i, as) => ({ do: 'put', id: i, as });
const move = (i, ...by) => ({ do: 'move', id: i, by });
const pull = (i, side, by) => ({ do: 'pull', id: i, side, by });
const areaAt = (b, y) => b.layers.filter((l) => l.y0 < y && l.y1 > y).reduce((a, l) => a + area(l.polys), 0);
const middle = (polys) => [0, 1].map((k) => { const v = polys.flatMap((p) => p[0].map((c) => c[k])); return (Math.min(...v) + Math.max(...v)) / 2; });
/** What it takes to put the middle of one over the middle of another. */
const onto = (a, b) => middle(b).map((v, k) => v - middle(a)[k]);
const homes = drawn.filter((b) => !b.deck && !b.lot);
const each = board.usual.perSpace;
const GROCERY = id('Grocery building'),
  DECK = id('Two-level parking deck'),
  COURT = id('Courtyard parking'),
  GARAGE = id('Long garage'),
  SMALL = id('Library Row, lot 3');
const trees = Array.from({ length: data.trees.length / 5 }, (_, i) => data.trees.slice(i * 5, i * 5 + 3));
const boxes = Array.from({ length: data.houses.length / 15 }, (_, h) => data.houses.slice(h * 15, h * 15 + 4).map((v) => v / 10));

describe('floors', () => {
  it('copies a floor, or takes one out, and the height goes with it', () => {
    const i = id('Boulevard, lot 6');
    expect(run(...step(i, 1))[i]).toMatchObject({ floors: 8, H: expect.closeTo(84.4 + 11.6, 1), changed: true });
    expect(run(...step(i, -2))[i]).toMatchObject({ floors: 5, H: expect.closeTo(61.1, 1) });
  });

  it('keeps a stepped top when floors go in or out below it', () => {
    const i = id('T-5');
    for (const [n, f] of [[2, 13], [-3, 8]]) {
      const b = run(...step(i, n))[i];
      expect(b.floors).toBe(f);
      expect(areaAt(b, b.H - 1)).toBeCloseTo(areaAt(drawn[i], drawn[i].H - 1), 0);
      expect(areaAt(b, b.H - 15)).toBeCloseTo(areaAt(drawn[i], drawn[i].H - 15), 0);
    }
  });

  it('puts back exactly what was removed or added', () => {
    for (const b of homes) {
      const n = b.floors - 1;
      expect(run(...step(b.id, -n), ...step(b.id, n))[b.id], b.name).toEqual(plain[b.id]);
      expect(run(...step(b.id, 3), ...step(b.id, -3))[b.id], b.name).toEqual(plain[b.id]);
    }
  });

  it('gives the same as a number that is typed, with no gaps, up and down', () => {
    expect(run(floors(GROCERY, 10))[GROCERY]).toEqual(run(...step(GROCERY, 3))[GROCERY]);
    for (const b of on(plain))
      for (const n of [1, 3, 12]) {
        const c = run(floors(b.id, n))[b.id];
        expect([c.floors, solid(c)], b.name).toEqual([n, true]);
      }
  });

  it('stops at one floor, at a surface lot, and at a number no one means', () => {
    expect(run(floors(GROCERY, 0))[GROCERY].floors).toBe(1);
    expect(run(floors(DECK, 0))[DECK]).toMatchObject({ lot: true, floors: 0, layers: [] });
    expect(run(floors(COURT, 3))[COURT]).toMatchObject({ deck: true, floors: 3 });
    expect(run(floors(GROCERY, 5000))[GROCERY].floors).toBe(MOST_FLOORS);
    for (const n of [undefined, null, 'x', NaN, 4.5, -2, 7]) expect(run(floors(GROCERY, n)), `${n}`).toEqual(plain);
  });

  it('starts over when asked, and can go on from there', () => {
    const i = id('T-5');
    expect(run(...step(i, 3), { do: 'blender' }, ...step(i, 1))[i].floors).toBe(12);
  });
});

describe('a building or parking', () => {
  it('follows the zone as a building, gets two levels as parking, and comes back as it was', () => {
    expect(run(put(DECK, 'building'))[DECK]).toMatchObject({ name: 'Former two-level parking deck', deck: false, floors: 6, lost: { n: 367, about: false }, H: expect.closeTo(14 + 5 * 11.6, 1) });
    expect(run(put(GROCERY, 'deck'))[GROCERY]).toMatchObject({ name: 'Grocery building, now parking', deck: true, floors: 2, H: expect.closeTo(22.8, 1) });
    for (const b of drawn) {
      const [to, back] = b.deck || b.lot ? ['building', 'deck'] : ['deck', 'building'];
      expect(solid(run(put(b.id, to))[b.id]), b.name).toBe(true);
      expect(run(put(b.id, to), put(b.id, back))[b.id], b.name).toEqual(plain[b.id]);
    }
  });

  it('comes back where it was moved to', () => {
    expect(run(...only(GROCERY), put(GROCERY, 'deck'), move(GROCERY, -50, 0), put(GROCERY, 'building'))[GROCERY]).toMatchObject({ deck: false, floors: 7, at: [-50, 0] });
  });

  it('fills the slot where the car ramp was', () => {
    // the model leaves a slot 29 ft wide and 192 ft long in a deck of 119,703 sq ft
    expect(area(drawn[DECK].foot)).toBeGreaterThan(119_703 + 29 * 192 - 500);
  });

  it('goes down to surface parking and back up, one level at a time', () => {
    expect(run(...step(DECK, -1))[DECK]).toMatchObject({ floors: 1, H: 11.4, deck: true });
    expect(run(...step(DECK, -5))[DECK]).toEqual(run(...step(DECK, -2))[DECK]);
    expect(run(...step(DECK, -2), ...step(DECK, 2))[DECK]).toEqual(plain[DECK]);
    expect(run(...step(COURT, 2))[COURT]).toMatchObject({ name: 'Courtyard parking', deck: true, lot: false, floors: 2 });
  });
});

describe('parking spaces', () => {
  const n = (b) => spacesIn(b, each);
  it('are the stalls in the model, or the rate of the two-level deck', () => {
    expect(n(plain[DECK])).toEqual({ n: 367, about: false });
    expect(n(plain[id('Parking deck with homes')])).toEqual({ n: 4 * 3 * 21, about: false }); // four levels, three rows of 21
    expect(Math.round(each)).toBe(681);
    expect(n(plain[GARAGE])).toEqual({ n: parkingArea(plain[GARAGE]) / each, about: true });
  });

  it('follow the levels and the ground, and come back as drawn', () => {
    expect(Math.round(n(run(...step(DECK, 1))[DECK]).n)).toBe(551);
    expect(n(run(...step(DECK, 1), ...step(DECK, -1))[DECK])).toEqual({ n: 367, about: false });
    expect(run(...only(DECK), move(DECK, 10, 0))[DECK]).toMatchObject({ at: [10, 0], stalls: 367 });
    const b = run(pull(DECK, 'east', -60))[DECK];
    expect(n(b).n).toBeCloseTo((367 * parkingArea(b)) / parkingArea(drawn[DECK]), 5);
  });

  it('do not drop when parking with different rates is merged', () => {
    const i = homes.find((b) => neighbors(state(put(b.id, 'deck')), COURT).includes(b.id)).id,
      alone = n(run(put(i, 'deck'))[i]).n,
      P = run(put(i, 'deck'), { do: 'merge', ids: [i, COURT] });
    expect(P[COURT].into).toBe(i);
    expect(n(P[i]).n).toBeGreaterThan(alone + 2 * 94 - 1);
  });

  it('measure every level, with the open one on the two-level deck\'s roof', () => {
    for (const [i, k] of [[DECK, 2], [GARAGE, 4], [COURT, 1]]) expect(parkingArea(plain[i]) / area(drawn[i].foot)).toBeCloseTo(k, 2);
  });
});

describe('merging', () => {
  it('gives one building with the first one\'s floors, on the lots of both', () => {
    const [a, b] = ['Boulevard, lot 6', 'Boulevard, lot 7'].map(id),
      P = run({ do: 'merge', ids: [a, b] });
    expect(P[a]).toMatchObject({ name: 'Boulevard, lots 6 and 7', floors: 7, H: 84.4 });
    expect([P[b].into, ground(P[a]).length, solid(P[a])]).toEqual([a, 1, true]);
    expect(new Set(P[a].on)).toEqual(new Set([...plain[a].on, ...plain[b].on]));
    const c = id('Boulevard, lot 8');
    expect(run({ do: 'merge', ids: [a, b, c] })[a].name).toBe('Boulevard, lots 6, 7 and 8');
  });

  it('leaves parking next door to a building as it is', () => {
    const i = homes.find((b) => neighbors(state(put(b.id, 'deck')), COURT).includes(b.id)).id;
    expect(neighbors(state(), i)).not.toContain(COURT);
    expect(run({ do: 'merge', ids: [i, COURT] })).toEqual(plain);
  });

  it('joins every pair side by side into whole floors, with no slivers', () => {
    const S = state();
    for (const a of on(plain))
      for (const j of neighbors(S, a.id).filter((k) => k > a.id && k < drawn.length)) {
        const c = run({ do: 'merge', ids: [a.id, j] })[a.id],
          was = [a.id, j].map((k) => join(ground(plain[k])).length);
        expect(ground(c).length, `${a.name} + ${drawn[j].name}`).toBeLessThan(was[0] + was[1]);
        expect(solid(c), `${a.name} + ${drawn[j].name}`).toBe(true);
        for (const l of c.layers) for (const p of l.polys) expect(polyArea(p)).toBeGreaterThan(25);
      }
  });
});

describe('where something stands after a move', () => {
  const T3 = lots(plain).find((c) => c.zone === 'T3' && c.houses.length === 1),
    there = move(SMALL, ...onto(ground(drawn[SMALL]), T3.foot));

  it('sets its zone and its lots', () => {
    const P = run(there);
    expect([drawn[SMALL].zone, P[SMALL].zone]).toEqual(['T5', 'T3']);
    expect(P[SMALL].on).toContain(T3.on[0]);
    expect(run(there, { do: 'match', id: SMALL })[SMALL].floors).toBe(3);
    // the middle of Sunrise Hwy is no place for it
    expect(run(move(SMALL, ...onto(ground(drawn[SMALL]), [[[[990, -500], [1010, -500], [1010, -480], [990, -480]]]])))).toEqual(plain);
  });

  it('takes down the houses, the trees and the buildings under it, and no others', () => {
    const P = run(there),
      gone = housesGone(P, boxes);
    expect(gone.size).toBeGreaterThan(0);
    for (const h of gone) {
      const [a, b, c, d] = boxes[h];
      expect(overlap(ground(P[SMALL]), [[[[a, b], [c, b], [c, d], [a, d]]]])).toBeGreaterThan(25);
    }
    expect([housesGone(plain, boxes).size, staysGone(plain, board.stays).size]).toEqual([0, 0]);
    // an existing building goes once its lot gets another zone and something is built there
    const church = lots(plain).find((c) => c.zone === 'church' && overlap(c.foot, board.stays[3].ground) > 100).id,
      over = staysGone(run({ do: 'zone', ids: [church], to: 'T5' }, drop('building', church)), board.stays);
    expect([...over]).toContain(3);
    // the main park goes only when it is cleared
    const main = board.stays.findIndex((s) => s.main);
    expect([staysGone(plain, board.stays, true), staysGone(plain, board.stays)].map((s) => s.has(main))).toEqual([true, false]);
    expect(treesLeft(trees, plain, drawn)).toHaveLength(trees.length);
    // the 12 trees on the deck's roof do not hang in the air when the deck has changed
    expect(treesLeft(trees, run(...step(DECK, 1)), drawn)).toHaveLength(trees.length - 12);
    expect(treesLeft(trees, plain, drawn, true)).toHaveLength(trees.length - 12);
  });

  it('can be the roof of a deck, for at least half of the building', () => {
    const go = onto(ground(drawn[SMALL]), drawn[DECK].foot),
      half = middle(drawn[DECK].foot)[0] - Math.min(...drawn[DECK].foot[0][0].map((c) => c[0]));
    expect(run(move(SMALL, ...go))[SMALL]).toMatchObject({ up: drawn[DECK].H, under: DECK, H: drawn[SMALL].H });
    // let go over the edge of the deck it comes to stand on it, and further out it does not
    expect(run(move(SMALL, go[0] - half + 5, go[1]))[SMALL].under).toBe(DECK);
    expect(run(move(SMALL, go[0] - half - 60, go[1]))[SMALL].up).toBe(undefined);
    expect(plain.some((b) => b.up)).toBe(false);
    expect(run(move(GARAGE, ...onto(drawn[GARAGE].foot, drawn[DECK].foot)))[GARAGE].up).toBe(undefined); // parking does not
  });

  it('is always on lots that can be built on, and off everything else', () => {
    for (const i of [GROCERY, SMALL])
      for (const far of [[-9000, 0], [300, 60], [-90, 20], [0, -150], [15, 15]]) {
        const P = run(...only(i, DECK), move(i, ...far)),
          b = P[i];
        if (!b.at || b.up) continue;
        expect(area(ground(b)) - overlap(ground(b), land(P))).toBeLessThan(0.06 * 1200);
        expect(overlap(ground(b), drawn[DECK].foot)).toBeLessThan(0.06 * 1200);
      }
  });
});

describe('stretching', () => {
  it('works on every building and deck that is drawn, on each side', () => {
    for (const b of on(plain))
      for (const side of ['north', 'south', 'east', 'west'])
        for (const by of [20, -8]) {
          const c = run(pull(b.id, side, by))[b.id];
          expect(solid(c), b.name).toBe(true);
          if (by > 0) expect(area(ground(c)), `${b.name} ${side}`).toBeGreaterThan(area(ground(b)) - 10);
          else expect(area(ground(c)), `${b.name} ${side}`).toBeLessThan(area(ground(b)) + 10);
        }
  });

  it('runs over the next lot, and what is left of that one stays open', () => {
    const c = lots(plain).find((l) => l.zone === 'T3' && neighbors(state(EMPTY), l.id).some((k) => plain[k].zone === 'T3')),
      n = NEW;
    for (const side of ['east', 'west']) {
      const P = run(EMPTY, drop('building', c.id), pull(n, side, 12));
      if (area(ground(P[n])) < area(c.foot) + 300) continue;
      const next = lots(P).find((l) => l.id !== c.id && l.build && area(l.free) < area(l.foot) - 300);
      expect(overlap(next.free, ground(P[n]))).toBeLessThan(5);
    }
    expect(area(run(EMPTY, drop('building', c.id), pull(n, 'west', -900))[n].foot || [])).toBeLessThan(1e9); // never down to nothing
    expect(solid(run(EMPTY, drop('building', c.id), pull(n, 'west', -900))[n])).toBe(true);
  });

  it('snaps to an edge that is close', () => {
    const sq = (x, y, w) => [[[x, y], [x + w, y], [x + w, y + w], [x, y + w]]],
      b = { layers: [{ y0: 0, y1: 10, polys: [sq(0, 0, 50)] }] };
    expect(snap(b, 'east', 45, [[[sq(100, 0, 50)]]])).toBe(50);
    expect(snap(b, 'east', 35, [[[sq(100, 0, 50)]]])).toBe(35);
    // the street edge comes first, also when something else is closer
    expect(snap(b, 'east', 45, [[[sq(102, 0, 50)]], [[sq(96, 0, 50)]]])).toBe(52);
  });
});

describe('the parks along Sunrise', () => {
  const [PARK, FEST] = ['Park along Sunrise', 'Festival area'].map((n) => lot(data.lots.findIndex((l) => l.n === n)));
  it('take houses at the height of the plan\'s T3, or two levels of parking', () => {
    for (const i of [PARK, FEST]) expect([plain[i].build, plain[i].park]).toEqual([true, true]);
    const b = run(put(PARK, 'building')).at(-1);
    expect([b.name, b.floors, b.rule, fits(b)]).toEqual(['Building', 3, undefined, true]);
    const d = run(put(FEST, 'deck')).at(-1);
    expect([d.deck, d.floors]).toEqual([true, 2]);
    expect(spacesIn(d, each).n).toBeCloseTo((2 * area(plain[FEST].foot)) / each, -1);
  });

  it('stay parks when the open lots are filled, and can hold both', () => {
    const P = run({ do: 'fill' });
    expect([P[PARK].free, P[FEST].free].map((f) => Math.round(area(f)))).toEqual([PARK, FEST].map((i) => Math.round(area(plain[i].foot))));
    const n = P.length && plain.length,
      Q = run(put(FEST, 'deck'), pull(n, 'east', -500), drop('building', FEST));
    expect([Q[n].deck, Q[n + 1].deck, Q[n + 1].floors]).toEqual([true, false, 3]);
    const left = treesLeft(trees, Q, drawn).length;
    expect(left).toBeLessThan(treesLeft(trees, run(put(FEST, 'deck'), pull(n, 'east', -500)), drawn).length);
  });
});

it('measures how wide and how deep something is at its widest', () => {
  expect(spread([[[[0, 0], [100, 0], [100, 40], [0, 40]]]])).toEqual([100, 40]);
});

it('measures how much ground two shapes share, and cuts one out of the other', () => {
  const sq = (x, y, w, h = w) => [[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]];
  expect(overlap([sq(0, 0, 10)], [sq(5, 5, 10)])).toBeCloseTo(25);
  expect(overlap([sq(0, 0, 10)], [])).toBe(0);
  expect(pairs([10, 20])).toEqual([[1, 2]]);
  expect(area(minus([sq(0, 0, 100)], [sq(50, 0, 100)]))).toBeCloseTo(5000);
  expect(minus([sq(0, 0, 100)], [sq(4, 0, 200, 100)])).toEqual([]);
  // a big piece with a long thin tail is still worth building on
  expect(area(minus([sq(0, 0, 1000, 60)], [sq(60, 4, 1000, 100)]))).toBeCloseTo(3600 + 940 * 4);
  // a corner drawn as two points close together stays a corner
  expect(area(join([[[[0, 0], [100, 0], [100, 99.9], [99.9, 100], [0, 100]]]]))).toBeGreaterThan(9990);
});

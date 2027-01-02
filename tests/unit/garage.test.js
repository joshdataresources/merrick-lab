// Parks with parking under them (the user, 2027-01-01): any park can be raised by some levels of parking, and a raised one has
// steps up to it. The main park beside the station is one, as it is drawn.
import { describe, expect, it } from 'vitest';
import known from '../../src/data/streets.json';
import { show, step } from '../../src/layout/board.js';
import { minus, overlap } from '../../src/layout/clip.js';
import { groundOf, inside, parkingArea, spacesIn } from '../../src/layout/edits.js';
import { COVER, flight, garageOf, lineIn, lineOf, onSteps, PART, STEPS } from '../../src/layout/garage.js';
import { gateOf } from '../../src/layout/gate.js';
import { readStreets } from '../../src/layout/streets.js';
import { limitsIn, planRules } from '../../src/rules/zones.js';
import { area, board, data, lotAt, lots, on, open } from './helpers.js';

const streets = readStreets(data.ways, known),
  { level, perSpace } = board.usual,
  BIG = [400, 600],
  P0 = show(open()).P,
  id = lotAt(P0, BIG).id,
  main = lots(P0).find((c) => c.main),
  drawn = lots(P0).find((c) => c.stays.some((i) => board.stays[i].park && !board.stays[i].main)),
  park = (...more) => [{ do: 'makePark', ids: [id], kind: 'park' }, ...more].reduce(step, open()),
  town = (S) => ({ P: show(S).P, blocks: board.blocks, streets }),
  under = (S, i = id) => garageOf(show(S).P[i], town(S), board),
  up = (n, more) => park({ do: 'raise', id, n, ...more });

/** One square park in one block, with a street of its own along each side, as in gate.test.js. */
function square(sides, size = 200, more = {}) {
  const s = size,
    ring = [[0, 0], [s, 0], [s, s], [0, s]],
    lines = [[[-200, -30], [s + 200, -30]], [[s + 30, -200], [s + 30, s + 200]], [[-200, s + 30], [s + 200, s + 30]], [[-30, -200], [-30, s + 200]]],
    c = { id: 0, cell: true, zone: 'park', foot: [[ring]], raised: 1, ...more };
  return garageOf(c, { P: [c], blocks: [[ring]], streets: sides.map(([name, wide], i) => [...lines[i], name, wide]) }, board);
}

describe('a park that is raised', () => {
  it('has as many levels of parking under it as were asked for, and its ground over them', () => {
    expect(under(park())).toBe(null);
    const g = under(up(2));
    expect(g).toMatchObject({ id, deck: true, covered: true, floors: 2, cells: [id] });
    expect(g.layers.map((l) => [l.y0, l.y1])).toEqual([[0, level], [level, 2 * level]]);
    expect(g.top).toBeCloseTo(2 * level + COVER);
    // as high as the plaza of the main park, which has two levels too
    expect(Math.abs(g.top - 25.4)).toBeLessThan(0.3);
  });

  it('counts its spaces from the area, like any parking', () => {
    const g = under(up(3));
    expect(spacesIn(g, perSpace)).toEqual({ n: parkingArea(g) / perSpace, about: true });
    expect(parkingArea(g)).toBeCloseTo(3 * area(g.foot), 0);
  });

  it('goes up and down, and back to the ground', () => {
    expect(show(up(3)).P[id].raised).toBe(3);
    expect(show(step(up(3), { do: 'raise', id, n: 1 })).P[id].raised).toBe(1);
    const back = show(step(up(3, { steps: false }), { do: 'raise', id, n: 0 })).P[id];
    expect(back).toEqual(show(park()).P[id]);
    expect(show(up(99)).P[id].raised).toBe(limitsIn(planRules(), 'deck').most);
  });

  it('changes nothing when there is nothing to change', () => {
    for (const o of [{ n: 0 }, { n: -1 }, { n: 1.5 }, { n: '2' }, {}]) expect(step(park(), { do: 'raise', id, ...o })).toEqual(park());
    const S = up(2);
    expect(step(S, { do: 'raise', id, n: 2 })).toBe(S);
  });

  it('is only for a park, and not for the two that are drawn', () => {
    expect(step(open(), { do: 'raise', id, n: 2 })).toEqual(open());
    for (const c of [main, drawn]) expect(step(open(), { do: 'raise', id: c.id, n: 2 })).toEqual(open());
  });

  it('has nothing left on it from today', () => {
    const c = lots(P0).find((p) => p.zone === 'park' && !p.main && p.id !== drawn.id) ?? null;
    if (c) expect(show(step(open(), { do: 'raise', id: c.id, n: 1 })).P[c.id].bare).toBe(true);
    const { P } = show(up(1));
    expect(on(P).filter((b) => overlap(groundOf(b), P[id].foot) > 1)).toEqual([]);
  });

  it('stays raised as another type, with another layout, and goes back to a plain lot with its park', () => {
    const S = up(2, { steps: false });
    for (const o of [{ kind: 'plaza' }, { seed: 77 }, { trees: false }]) expect(show(step(S, { do: 'garden', id, ...o })).P[id]).toMatchObject({ raised: 2, steps: false });
    for (const end of ['endPark', 'clearPark']) {
      const c = show(step(S, { do: end, id })).P[id];
      expect([c.raised, c.steps, c.facade]).toEqual([undefined, undefined, undefined]);
    }
    expect(show(step(S, { do: 'zone', ids: [id], to: 'T5' })).P[id].raised).toBeUndefined();
  });

  it('has a facade around its parking, like a deck', () => {
    expect(show(step(up(1), { do: 'facade', id, to: 'plants' })).P[id].facade).toBe('plants');
    expect(under(step(up(1), { do: 'facade', id, to: 'plants' })).facade).toBe('plants');
    expect(step(park(), { do: 'facade', id, to: 'plants' })).toEqual(park());
  });
});

describe('the steps up to a raised park', () => {
  it('climb all of it, with places to rest', () => {
    for (const n of [1, 2, 6]) {
      const top = n * level + COVER,
        f = flight(top);
      expect(f.treads[0][2]).toBeLessThan(1.5);
      expect(top - f.treads.at(-1)[2]).toBeLessThanOrEqual(STEPS.rise + 0.01);
      f.treads.forEach(([from, to, h], i) => {
        const next = f.treads[i + 1];
        if (next) expect([next[0], next[2] - h <= STEPS.rise + 0.01]).toEqual([to, true]);
        expect(to - from).toBeGreaterThanOrEqual(STEPS.run);
      });
      expect(f.deep).toBe(f.treads.at(-1)[1]);
      // never more than 12 ft up without a landing
      let since = 0.8; // the sidewalk
      for (const [from, to, h] of f.treads) {
        expect(h - since).toBeLessThanOrEqual(12.01);
        if (to - from > STEPS.run) since = h;
      }
    }
  });

  it('are there from the start, cut into the park, and can be left out', () => {
    const g = under(up(1)),
      foot = show(up(1)).P[id].foot;
    expect(g.steps).toBeTruthy();
    expect(area(g.foot) / (area(foot) - overlap([g.steps.poly], foot))).toBeCloseTo(1, 3);
    expect(overlap(g.foot, [g.steps.poly])).toBeLessThan(1);
    const none = under(up(1, { steps: false }));
    expect(none.steps).toBe(null);
    expect(area(none.foot)).toBeCloseTo(area(foot), 0);
    expect(under(step(up(1, { steps: false }), { do: 'raise', id, steps: true })).steps.poly).toEqual(g.steps.poly);
  });

  it('start on the widest street, away from where the cars drive in', () => {
    const g = square([['Sunrise Hwy', 50], ['B', 38], ['C', 26], ['D', 39]]);
    expect(g.steps.street).toBe('Sunrise Hwy');
    expect(g.gate).toBe(undefined);
    const gate = gateOf(g, { P: [{ id: 0, cell: true, foot: g.foot }], blocks: [[[[0, 0], [200, 0], [200, 200], [0, 200]]]], streets: [[[-200, 230], [400, 230], 'C', 26]] });
    expect(gate.street).toBe('C');
  });

  it('leave room for the cars when there is only one street', () => {
    const ring = [[0, 0], [200, 0], [200, 200], [0, 200]],
      c = { id: 0, cell: true, zone: 'park', foot: [[ring]], raised: 1 },
      one = { P: [c], blocks: [[ring]], streets: [[[-200, -30], [400, -30], 'A', 40]] },
      g = garageOf(c, one, board),
      gate = gateOf(g, one);
    expect(g.steps.street).toBe('A');
    expect(gate.street).toBe('A');
    expect(gate.line.some((p) => inside(g.steps.poly, p))).toBe(false);
  });

  it('are as high at a point as the step there', () => {
    const g = square([['A', 50]]),
      { at, deep, wide } = g.steps;
    expect(onSteps(g, at(0, 0.5))).toBeCloseTo(flight(g.top).treads[0][2]);
    expect(onSteps(g, at(0, deep - 0.1))).toBeGreaterThan(g.top - 1);
    expect(onSteps(g, at(wide, 2))).toBe(null);
    expect(onSteps(g, at(0, -2))).toBe(null);
  });

  it('are left out where the park is too small for them', () => {
    expect(square([['A', 50]], 60, { raised: 4 }).steps).toBe(null);
    expect(square([], 200).steps).toBe(null);
  });
});

describe('a park that is raised in part', () => {
  const to = (d, S = up(1)) => step(S, { do: 'deep', id, to: d }),
    line = (S, i = id) => lineOf(show(S).P[i], town(S), board),
    foot = P0[id].foot,
    { n, back, whole } = line(up(1)),
    far = (p) => p[0] * n[0] + p[1] * n[1] - back;

  it('is raised from its back to the line, and the rest stays at street level', () => {
    const g = under(to(100));
    for (const p of g.high) for (const q of p[0]) expect(far(q)).toBeLessThan(100.2);
    for (const p of g.low) for (const q of p[0]) expect(far(q)).toBeGreaterThan(99.8);
    expect(area(g.high) + area(g.low)).toBeCloseTo(area(foot), -2);
    expect(g.top).toBeCloseTo(level + COVER);
  });

  it('has its spaces under the raised part only', () => {
    const [all, part] = [under(up(1, { steps: false })), under(to(100, up(1, { steps: false })))];
    expect(parkingArea(part)).toBeCloseTo(area(part.high), 0);
    expect(spacesIn(part, perSpace).n).toBeLessThan(spacesIn(all, perSpace).n);
  });

  it('has its steps in the wall on the line, up from the part at street level', () => {
    const g = under(to(100)),
      { at, deep } = g.steps;
    expect(far(at(0, 0))).toBeCloseTo(100, 0);
    expect(far(at(0, deep))).toBeLessThan(100 - deep + 1);
    expect(g.low.some((p) => inside(p, at(0, -2)))).toBe(true);
    expect(overlap(g.foot, [g.steps.poly])).toBeLessThan(1);
    // the last step is right below the lawn
    expect(g.top - onSteps(g, at(0, deep - 0.1))).toBeLessThan(0.6);
    expect(under(to(100, up(1, { steps: false }))).steps).toBe(null);
  });

  it('keeps its opening for cars on a street, never on the line', () => {
    const S = to(100),
      g = under(S),
      gate = gateOf(g, town(S));
    expect(gate).toBeTruthy();
    for (const p of gate.line) expect(far(p)).toBeLessThan(99);
  });

  it('keeps room for two rows of cars, and is all of it again near the street', () => {
    expect(line(to(PART.least)).deep).toBe(PART.least);
    for (const d of [PART.least - 1, 0, -5, NaN, '90', Infinity]) expect(to(d)).toEqual(up(1));
    for (const d of [whole - PART.low + 1, whole + 50]) expect(under(to(d)).cut).toBe(undefined);
    expect(to(null, to(100))).toEqual(up(1));
  });

  it('is one line across the park', () => {
    const [a, b] = lineIn(foot, line(to(100)));
    for (const p of [a, b]) expect(Math.abs(far(p) - 100)).toBeLessThan(1);
    expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeGreaterThan(50);
  });

  it('is gone with the parking, and all of an older board is raised as before', () => {
    expect(step(park(), { do: 'deep', id, to: 100 })).toEqual(park());
    expect(show(step(to(100), { do: 'raise', id, n: 0 })).P[id].deep).toBe(undefined);
    expect(show(step(to(100), { do: 'raise', id, n: 3 })).P[id].deep).toBe(100);
    expect(under(up(1)).low).toEqual([]);
    expect(under(up(1)).high).toEqual(foot);
  });

  it('sets how far the parking goes in under the main park, which stays as it is', () => {
    const S = step(open(), { do: 'deep', id: main.id, to: 94 }),
      [all, part] = [under(open(), main.id), under(S, main.id)];
    expect(line(open(), main.id)).toMatchObject({ deep: line(open(), main.id).whole });
    expect(part).toMatchObject({ floors: all.floors, top: all.top, door: all.door, drawn: true });
    expect(area(part.foot)).toBeLessThan(area(all.foot) * 0.4);
    expect(part.cut).toBe(undefined);
    expect(show(S).P[main.id].foot).toEqual(main.foot);
  });
});

describe('the main park', () => {
  const g = under(open(), main.id);
  it('has two levels of parking under all of its raised ground', () => {
    expect(g).toMatchObject({ id: main.id, covered: true, drawn: true, floors: 2, steps: null });
    expect(area(minus(g.foot, main.foot))).toBeLessThan(1);
    expect(spacesIn(g, perSpace).n).toBeCloseTo((2 * area(g.foot)) / perSpace);
  });
  it('has the way in for cars that is in the Blender design, in its back wall', () => {
    const gate = g.door;
    expect(gate.wide).toBeGreaterThan(60);
    expect(gate.n).toEqual([0, -1]);
    for (const [, y] of gate.line) expect(Math.abs(y + 255)).toBeLessThan(1);
  });
  it('leaves the ground free behind that opening, so no car stands in front of it', () => {
    const [[[a, b, c, d]]] = [g.way];
    expect([a, b]).toEqual(g.door.line);
    for (const p of [c, d]) expect(p[1] - a[1]).toBeCloseTo(22);
    expect(area(minus([g.way], g.foot))).toBeLessThan(0.03 * area([g.way])); // all of it is inside, other than the wall
  });
  it('has none when it is cleared', () => {
    const S = step(open(), { do: 'park', on: false });
    expect(garageOf(show(S).P[main.id], { ...town(S), parkGone: true }, board)).toBe(null);
  });
});

describe('the back of the main park in the drawing', () => {
  const { f, under: room } = data.stays.find((s) => s.main),
    list = f.map(([, v]) => [0, 1, 2].map((k) => v.filter((_, i) => i % 3 === k).map((n) => n / 10))),
    at = (x, z) => list.some(([X, Y, Z]) => Math.max(...Y) < -253 && Math.min(...X) <= x && Math.max(...X) >= x && Math.min(...Z) <= z && Math.max(...Z) >= z && Math.max(...Z) - Math.min(...Z) > 2);
  it('is a wall from the ground up to the lawns, and open only where the cars drive in', () => {
    for (let x = 245; x < 375; x += 10) for (const z of [2, 8, 15, 22]) expect(at(x, z), `${x} ${z}`).toBe(true);
    for (let x = 455; x < 585; x += 10) for (const z of [2, 8, 15, 22, 30]) expect(at(x, z), `${x} ${z}`).toBe(true);
  });
  it('has a terrace with a solid wall over the sidewalk', () => {
    const front = list.filter(([, Y, Z]) => Math.max(...Y) < -264 && Math.max(...Z) > 22);
    expect(front.length).toBeGreaterThan(0);
    for (const [, , Z] of front) expect(Math.max(...Z)).toBeCloseTo(22.5, 0);
  });
  it('has a post on each side of the way in that is closed all around', () => {
    const { line } = board.stays.find((s) => s.main && s.under).under.door,
      side = (x) => list.some(([X, Y, Z]) => Math.max(...X) - Math.min(...X) < 0.3 && Math.abs(X[0] - x) < 0.3 && Math.min(...Y) < -259 && Math.max(...Z) > 11 && Math.min(...Z) < 1);
    // the inner sides are where the way in starts, and the outer ones over a foot from there
    for (const x of [line[0][0], line[1][0]]) expect(side(x), `${x}`).toBe(true);
    for (const x of [377.1, 452]) expect(side(x), `${x}`).toBe(true);
  });
  it('has a railing wherever the lawns end over a drop, and none across the way down between them', () => {
    const { rails } = board.stays.find((s) => s.main && s.under),
      back = rails.filter((l) => l.every(([, y]) => Math.abs(y + 254) < 2)),
      long = (l) => l.slice(1).reduce((t, [x, y], i) => t + Math.hypot(x - l[i][0], y - l[i][1]), 0);
    // all along the back of both lawns, up on the ground there
    expect(back.reduce((t, l) => t + long(l), 0)).toBeGreaterThan(200);
    for (const [, , z] of back.flat()) expect(z).toBeGreaterThan(26);
    // on the lot, and nowhere on the way down between the two lawns
    for (const [x, y] of rails.flat()) expect(inside(main.foot[0], [x, y]), `${x} ${y}`).toBe(true);
    for (const [x, y] of rails.flat()) expect(x > 385 && x < 415, `${x} ${y}`).toBe(false);
  });
  it('has nothing left in the way of the parking', () => {
    for (const [X, Y, Z] of list) {
      const mid = [X, Y].map((v) => (Math.min(...v) + Math.max(...v)) / 2);
      if (inside([room.p[0][0].reduce((r, v, i, a) => (i % 2 ? r : [...r, [v / 10, a[i + 1] / 10]]), [])], mid)) expect(Math.max(...Z), `${mid}`).toBeGreaterThan(room.h / 10 - 1);
    }
  });
});

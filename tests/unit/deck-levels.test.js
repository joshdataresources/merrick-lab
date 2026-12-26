// Parking decks, level by level: a side of one level moved in or out, levels added and taken out, and the number of spaces.
import { describe, expect, it } from 'vitest';
import { minus, overlap } from '../../src/layout/clip.js';
import { envelopeOf } from '../../src/layout/board.js';
import { inside, parkingArea, roofOf, spacesIn } from '../../src/layout/edits.js';
import { floorsOf, wallsIn } from '../../src/layout/form.js';
import { parkedCars } from '../../src/life/parked.js';
import { area, board, drawn, drop, EMPTY, ground, id, on, open, opened, run, solid } from './helpers.js';

const each = board.usual.perSpace,
  spaces = (b) => spacesIn(b, each).n;
const DECK = id('Two-level parking deck'),
  HOMES = id('Parking deck with homes');
const lotOf = on(opened().P).filter((b) => b.deck).sort((p, q) => area(q.foot) - area(p.foot))[0].cells[0];
/** A new deck with four levels on the biggest lot for one, and its number. */
const made = opened(EMPTY, drop('deck', lotOf)).made[0],
  four = [EMPTY, drop('deck', lotOf), { do: 'floors', id: made, n: 4 }];
const longest = (polys, side = [0, 0]) => wallsIn(polys, 30).sort((p, q) => q.n[0] * side[0] + q.n[1] * side[1] - (p.n[0] * side[0] + p.n[1] * side[1]) || q.len - p.len)[0];
const pull = (b, from, to, by, side) => ({ do: 'wall', id: b.id, from, to, wall: longest(b.layers[0].polys, side).wall, by });
const sizes = (b) => floorsOf(b).map((l) => Math.round(area(l.polys)));

describe('a parking deck, level by level', () => {
  const was = opened(...four).P[made],
    long = longest(was.layers[0].polys).len;

  it('has one side of some levels moved in, and the rest stays as it is', () => {
    const b = opened(...four, pull(was, 2, 3, -30)).P[made];
    expect([b.deck, b.floors, solid(b)]).toEqual([true, 4, true]);
    expect(b.H).toBeCloseTo(was.H, 5);
    expect(b.foot).toEqual(was.foot);
    const [g, one, two, three] = sizes(b);
    expect([g, one]).toEqual(sizes(was).slice(0, 2));
    expect(two).toBe(three);
    expect(one - two).toBeGreaterThan(29 * long * 0.9);
    // and back out again
    const back = opened(...four, pull(was, 2, 3, -30), { do: 'wall', id: made, from: 2, to: 3, wall: moved(longest(was.layers[0].polys), -30), by: 30 }).P[made];
    expect(sizes(back).every((v, i) => Math.abs(v - sizes(was)[i]) < 5)).toBe(true);
  });

  it('counts its spaces by its area, so they follow every level', () => {
    const b = opened(...four, pull(was, 1, 2, -40)).P[made],
      less = 2 * (sizes(was)[1] - sizes(b)[1]);
    expect(less).toBeGreaterThan(1000);
    expect(parkingArea(was) - parkingArea(b)).toBeCloseTo(less, -1);
    expect(spaces(was) - spaces(b)).toBeCloseTo(less / each, 0);
    expect(spacesIn(b, each).about).toBe(true);
    // a level more or less
    const [more, fewer] = ['more', 'less'].map((d) => opened(...four, pull(was, 3, 3, -40), { do: d, id: made }).P[made]);
    expect([more.floors, fewer.floors, solid(more), solid(fewer)]).toEqual([5, 3, true, true]);
    expect(spaces(more)).toBeGreaterThan(spaces(fewer));
    for (const c of [more, fewer]) expect(spaces(c)).toBeCloseTo(sizes(c).reduce((a, v) => a + v, 0) / each, 0);
  });

  it('goes by the number of spaces in the model until its size changes, and at the same rate after that', () => {
    const d = run().P[DECK],
      wall = longest(d.layers[0].polys).wall;
    expect(spacesIn(d, each)).toEqual({ n: 367, about: false });
    const b = run({ do: 'wall', id: DECK, from: 1, to: 1, wall, by: -30 }).P[DECK],
      s = spacesIn(b, each);
    expect(s.about).toBe(true);
    expect(s.n / 367).toBeCloseTo(parkingArea(b) / parkingArea(d), 5);
    expect(s.n).toBeLessThan(367);
  });

  it('shows the two levels of the deck that is drawn as one tall one, at the same height', () => {
    const d = run().P[DECK];
    expect([d.layers.length, d.floors, floorsOf(d).length]).toEqual([1, 2, 2]);
    const b = run({ do: 'wall', id: DECK, from: 1, to: 1, wall: longest(d.layers[0].polys).wall, by: -30 }).P[DECK];
    expect([b.layers.length, b.floors, b.H]).toEqual([2, 2, 21.5]);
    expect(b.layers[0].polys).toEqual(d.layers[0].polys);
    expect(area(b.layers[1].polys)).toBeLessThan(area(d.foot) - 1000);
  });

  it('is pushed out over its own lots only', () => {
    const in_ = pull(was, 0, 3, -60),
      wall = moved(longest(was.layers[0].polys), -60),
      out = (by) => opened(...four, in_, { do: 'wall', id: made, from: 1, to: 3, wall, by }).P[made];
    const b = out(20);
    expect(sizes(b)[1]).toBeGreaterThan(sizes(b)[0] + 19 * long * 0.9);
    expect(area(b.foot)).toBeCloseTo(sizes(b)[0], -1);
    const S = open(...four, in_);
    expect(area(minus(floorsOf(out(500))[2].polys, envelopeOf(S, made).foot))).toBeLessThan(20);
  });

  it('goes back to straight levels, and Straight levels does nothing when they are', () => {
    expect(opened(...four, { do: 'plain', id: made }).P).toEqual(opened(...four).P);
    const b = opened(...four, pull(was, 2, 3, -30), { do: 'plain', id: made }).P[made];
    expect(sizes(b)).toEqual(sizes(was));
  });

  it('has its ramp where every level is, or none', () => {
    const long = on(opened().P).filter((x) => x.deck).map((x) => opened(EMPTY, drop('deck', x.cells[0]), { do: 'floors', id: made, n: 4 }).P[made]).find((x) => x.ramp),
      cells = on(opened().P).find((x) => x.deck && opened(EMPTY, drop('deck', x.cells[0]), { do: 'floors', id: made, n: 4 }).P[made].ramp).cells;
    for (const { wall } of wallsIn(long.layers[0].polys, 60))
      for (const by of [-30, -90, -150]) {
      const b = opened(EMPTY, drop('deck', cells[0]), { do: 'floors', id: made, n: 4 }, { do: 'wall', id: made, from: 2, to: 3, wall, by }).P[made];
      if (!b.ramp) continue;
      const [x0, y0, x1, y1] = b.ramp,
        hole = [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]];
      for (const l of b.layers) expect(overlap([hole], l.polys) / area([hole]), `${by}`).toBeGreaterThan(0.97);
    }
  });

  it('has cars on the roof and on the open part of a level that the next one steps back from', () => {
    const at = (P) => parkedCars(P.filter((x) => x.id === made)),
      // 94 ft deep, so there is room for a row and its aisle on both parts
      b = opened(...four, pull(was, 2, 3, -45)).P,
      cars = at(b),
      low = cars.filter((c) => c.h < was.H - 1),
      [, two, three] = floorsOf(b[made]);
    const plain = at(opened(...four).P);
    expect(plain.length).toBeGreaterThan(100);
    expect(plain.every((c) => c.h > was.H)).toBe(true);
    expect(low.length).toBeGreaterThan(10);
    expect(cars.length).toBeGreaterThan(low.length);
    for (const { at: [x, y], h } of low) {
      expect(h).toBeCloseTo(two.y1 + 0.1, 5);
      expect([two.polys.some((p) => inside(p, [x, y])), three.polys.some((p) => inside(p, [x, y]))]).toEqual([true, false]);
    }
    for (const { at: c, h } of cars) if (h > was.H) expect(three.polys.some((p) => inside(p, c))).toBe(true);
  });

  it('gets no windows, no balconies and no uses, and surface parking has no levels to move', () => {
    const P = opened(...four).P;
    for (const o of [{ do: 'face', style: 'office' }, { do: 'balcony', n: 2 }, { do: 'use', use: 'shops' }]) expect(opened(...four, { ...o, id: made, from: 0, to: 1 }).P).toEqual(P);
    expect(opened(...four, { do: 'stack', id: made, shops: true, parking: 0 }).P).toEqual(P);
    const flat = [EMPTY, drop('deck', lotOf), { do: 'floors', id: made, n: 0 }];
    expect(opened(...flat, pull(was, 0, 0, -30)).P).toEqual(opened(...flat).P);
  });
});

describe('a building on the roof of a deck', () => {
  const SMALL = id('Library Row, lot 3'),
    mid = (polys) => [0, 1].map((k) => { const v = polys.flatMap((p) => p[0].map((c) => c[k])); return (Math.min(...v) + Math.max(...v)) / 2; }), // prettier-ignore
    onto = (to) => ({ do: 'move', id: SMALL, by: to.map((v, k) => v - mid(ground(drawn[SMALL]))[k]) }),
    d = run().P[HOMES],
    up = onto(mid(d.foot));
  const top = floorsOf(d).length - 1,
    walls = wallsIn(d.layers[0].polys, 60);

  it('stays there: the level under it is not pulled in under it', () => {
    expect(run(up).P[SMALL]).toMatchObject({ under: HOMES, up: d.H });
    let stopped = 0;
    for (const { wall } of walls)
      for (const by of [-20, -60, -120, -200, -300]) {
        const r = run(up, { do: 'wall', id: HOMES, from: top, to: top, wall, by });
        if (area(roofOf(r.P[HOMES])) > area(d.foot) - 100) stopped++;
        expect(r.P[SMALL], `${by}`).toMatchObject({ under: HOMES, up: d.H });
        expect(overlap(ground(r.P[SMALL]), roofOf(r.P[HOMES])) / area(ground(r.P[SMALL]))).toBeGreaterThan(0.97);
      }
    expect(stopped).toBeGreaterThan(0);
  });

  it('is let go on the highest level only, not on a step beside it', () => {
    const { wall, n } = walls.find((w) => w.n[1] > 0.9),
      cut = { do: 'wall', id: HOMES, from: top, to: top, wall, by: -90 },
      b = run(cut).P[HOMES],
      // the middle of the part that is a step now
      step = [0, 1].map((k) => (wall[0][k] + wall[1][k]) / 2 - n[k] * 45);
    expect(area(roofOf(b))).toBeLessThan(area(d.foot) - 1000);
    const on_ = run(cut, onto(step)).P[SMALL];
    if (on_.under !== undefined) expect(overlap(ground(on_), roofOf(b)) / area(ground(on_))).toBeGreaterThan(0.97);
    else expect(overlap(ground(on_), b.foot)).toBeLessThan(20);
    expect(run(cut, onto(mid(roofOf(b)))).P[SMALL]).toMatchObject({ under: HOMES, up: d.H });
  });
});

describe('a narrow building with a floor pushed in', () => {
  it('can have that side pulled in, as far as every floor still stands on one', () => {
    const wall = [[587.6, -214.7], [587.6, -162.4]],
      step = { do: 'wall', id: 0, from: 1, to: 1, wall, by: -20 };
    for (const by of [-10, -20, -30, -40, -60]) {
      const b = run(step, { do: 'pull', id: 0, side: 'east', by }).P[0];
      expect(solid(b), `${by}`).toBe(true);
      expect(floorsOf(b).length, `${by}`).toBe(b.floors);
    }
  });
});

/** A wall after it was moved. */
function moved({ wall, n }, by) {
  return wall.map((c) => c.map((v, k) => v + n[k] * by));
}

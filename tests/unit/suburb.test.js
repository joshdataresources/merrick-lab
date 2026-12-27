// The streets, houses and trees that go on past the edge of the board. They are a picture made from the board's own, not a map.
import { describe, expect, it } from 'vitest';
import { FADE, gone, suburb } from '../../src/layout/suburb.js';
import { data } from './helpers.js';

const made = suburb(data),
  [x0, y0, x1, y1] = data.base.map((v) => v / 10),
  onBoard = ([x, y], m = 0) => x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m,
  /** How far a point is from the middle of a street. */
  from = ([x, y], { a, d, l }) => {
    const t = Math.max(0, Math.min(l, (x - a[0]) * d[0] + (y - a[1]) * d[1]));
    return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t);
  },
  corners = ({ p, d, h: [w, l] }) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [p[0] + (d[0] * s * w) / 2 - (d[1] * t * l) / 2, p[1] + (d[1] * s * w) / 2 + (d[0] * t * l) / 2]);

describe('the suburb past the edge of the board', () => {
  it('goes on with every street that gets to the edge: from the same point, the same way and as wide', () => {
    let n = 0;
    for (const [w, flat] of data.ways) {
      const p = []; // prettier-ignore
      for (let i = 0; i < flat.length; i += 2) p.push([flat[i] / 10, flat[i + 1] / 10]);
      for (const [end, next] of [[p[0], p[1]], [p.at(-1), p.at(-2)]]) {
        if (Math.min(Math.abs(end[0] - x0), Math.abs(end[0] - x1), Math.abs(end[1] - y0), Math.abs(end[1] - y1)) > 6) continue;
        n++;
        const l = Math.hypot(end[0] - next[0], end[1] - next[1]),
          on = made.streets.find(({ a }) => a[0] === end[0] && a[1] === end[1]);
        expect(on, `${end}`).toBeTruthy();
        expect(on.w).toBe(w);
        expect((on.d[0] * (end[0] - next[0]) + on.d[1] * (end[1] - next[1])) / l).toBeCloseTo(1, 6);
        expect(on.l).toBeGreaterThan(400);
      }
    }
    expect(n).toBeGreaterThan(30);
  });
  it('leaves the board alone', () => {
    expect(made.homes.filter((h) => corners(h).some((c) => onBoard(c, 2)))).toEqual([]);
    // with the whole crown, since the part over the board would not fade
    expect(made.trees.filter((t) => onBoard(t, t[3]))).toEqual([]);
    // a street starts at the edge and never comes back onto it
    for (const { a, d, l } of made.streets) for (let s = 60; s < l; s += 20) expect(onBoard([a[0] + d[0] * s, a[1] + d[1] * s], -8), `${a} ${d}`).toBe(false);
  });
  it('has no house in a street, on the tracks or in another house', () => {
    // the houses that are wrong, so there is one thing to check and not one for each house and street
    const lines = [...made.streets, ...made.tracks],
      inStreet = made.homes.filter((h) => [h.p, ...corners(h)].some((c) => lines.some((s) => from(c, s) < s.w / 2))),
      byX = [...made.homes].sort((a, b) => a.p[0] - b.p[0]),
      close = byX.filter(({ p }, i) => {
        for (let j = i + 1; j < byX.length && byX[j].p[0] - p[0] < 57; j++) if (Math.hypot(byX[j].p[0] - p[0], byX[j].p[1] - p[1]) < 57) return true;
        return false;
      });
    expect(inStreet.map((h) => h.p)).toEqual([]);
    expect(close.map((h) => h.p)).toEqual([]);
  });
  it('goes on with the two tracks of the train, as wide and as high as they are drawn', () => {
    const [west, east] = made.tracks;
    expect(west.a[0]).toBeCloseTo(-1886.3, 5);
    expect(east.a[0]).toBeCloseTo(2243.9, 5);
    for (const { a, decks } of [west, east]) {
      expect(decks.map(([p, q, lo, hi]) => [p + a[1], q + a[1], lo, hi].map((v) => +v.toFixed(1)))).toEqual([[-357.4, -342.4, 18.7, 19.9], [-320.6, -299.8, 18.7, 19.9]]);
    }
  });
  it('has houses and trees of the sizes that are on the board, and more of them than fit a village', () => {
    const own = new Set();
    for (let i = 0; i < data.houses.length; i += 15) {
      const h = data.houses.slice(i, i + 15).map((v) => v / 10);
      own.add([h[2] - h[0], h[3] - h[1], h[4], h[14]].join());
    }
    expect(made.homes.length).toBeGreaterThan(3000);
    expect(made.homes.every(({ h }) => own.has(h.join()))).toBe(true);
    expect(made.trees.length).toBeGreaterThan(made.homes.length);
  });
  it('is the same each time, and there on all four sides', () => {
    expect(JSON.stringify(suburb(data))).toBe(JSON.stringify(made));
    for (const side of [([x]) => x < x0 - 300, ([x]) => x > x1 + 300, ([, y]) => y < y0 - 300, ([, y]) => y > y1 + 300]) expect(made.homes.filter(({ p }) => side(p)).length).toBeGreaterThan(500);
  });
  it('is fainter than the board from its edge on, and gone before it ends', () => {
    const at = (ft) => gone([x1 + ft, 0], data.base.map((v) => v / 10));
    expect(at(-1)).toBe(0);
    expect(at(1)).toBeGreaterThan(0.3);
    expect(at(1)).toBeLessThan(0.5);
    expect(at(1200)).toBeGreaterThan(at(400));
    expect(at(FADE.map.over)).toBe(1);
    // the farthest streets and houses are where all of it is gone, however one looks at it
    for (const view of ['map', 'above', 'street']) expect(FADE.reach).toBeGreaterThanOrEqual(FADE[view].over);
  });
});

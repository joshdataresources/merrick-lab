import { describe, expect, it } from 'vitest';
import { overlap, pairs, polyArea } from '../../src/layout/clip.js';
import { bollards, cheeks, points, slopes } from '../../src/layout/corners.js';
import { crowd, past, sidewalks } from '../../src/life/crowd.js';
import { lamps, signs } from '../../src/life/posts.js';
import { ground, roadsFrom } from '../../src/life/roads.js';
import { data } from './helpers.js';

const shapes = (...keys) => keys.flatMap((k) => data.land[k].map((p) => p.map(pairs))),
  on = Object.fromEntries(['road', 'walk', 'bike', 'ramp', 'brick'].map((k) => [k, ground(shapes(k))])),
  high = slopes(data.ramps),
  roads = roadsFrom(data.ways, data.base.map((v) => v / 10), on.road),
  walk = ground(shapes('walk', 'brick', 'ramp')),
  path = ground([...shapes('bike'), ...data.ramps.bike.map((f) => [points(f).map((p) => p.slice(0, 2))])]),
  posts = bollards(data.ramps.lines, path),
  paths = sidewalks(roads, walk),
  /** The crossings that the user's picture is about: each crosswalk on Merrick Ave by its middle. */
  MERRICK = [[-23, 800], [-23, 742], [-23, 368], [-23, 311], [-23, 146], [-23, 86], [-23, 17], [-23, -39], [-23, -123], [-23, -181], [-23, -274], [-23, -330], [-23, -435], [-23, -553]],
  /** The first place from a point where something is true, in ft. */
  until = ([x, y], [dx, dy], test, most = 60) => {
    for (let o = 0; o < most; o += 0.1) if (test([x + dx * o, y + dy * o])) return o;
    return null;
  };

describe('the street corners', () => {
  it('are round: the curb never turns sharply where streets meet the avenues', () => {
    let n = 0;
    for (const p of shapes('road')) for (const r of p) r.forEach((b, i) => {
      // 3 ft before and after each point
      const [a, c] = [r[(i + r.length - 1) % r.length], r[(i + 1) % r.length]],
        [u, v] = [[b[0] - a[0], b[1] - a[1]], [c[0] - b[0], c[1] - b[1]]],
        turn = Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])) * 57.3,
        near = MERRICK.some(([x, y]) => Math.abs(b[0] - x) < 36 && Math.abs(b[1] - y) < 30);
      if (!near || Math.hypot(...u) < 0.4 || Math.hypot(...v) < 0.4) return;
      n++;
      expect(turn, `${b}`).toBeLessThan(32);
    });
    expect(n).toBeGreaterThan(200);
  });

  it('go down to the street at both ends of every crosswalk on Merrick Ave, at 1 to 12', () => {
    for (const [x, y] of MERRICK)
      for (const e of [-1, 1]) {
        const o = until([x, y], [e, 0], (p) => !on.road(p)),
          at = (d) => high([x + e * (o + d), y]);
        expect(at(0.2), `${x}, ${y} at the curb`).toBeLessThan(0.06);
        expect(at(3), `${x}, ${y} halfway`).toBeGreaterThan(0.4);
        expect(at(3), `${x}, ${y} halfway`).toBeLessThan(0.6);
        // and then one is on the sidewalk or the bike path
        expect(on.walk([x + e * (o + 6.6), y]) || on.bike([x + e * (o + 6.6), y]), `${x}, ${y} at the top`).toBe(true);
      }
    const steep = [...data.ramps.walk, ...data.ramps.bike].map(points).map((p) => [p[0], Math.max(...p.slice(1).map((q) => (0.5 * Math.abs(q[2] - p[0][2])) / Math.max(0.5, Math.hypot(q[0] - p[0][0], q[1] - p[0][1]))))]);
    // a side is steeper only where the sidewalk ends right beside the ramp, at the drive of the school
    expect(steep.filter(([, k]) => k > 0.14).length).toBeLessThan(4);
    for (const [at, k] of steep) expect(k, `${at}`).toBeLessThan(0.3);
  });

  it('lead the bike path down too, in its own color', () => {
    for (const [x, y, e] of [[-54, 752, -1], [9.5, 790, 1], [9.5, 752, -1], [-54, 358, 1], [-54, 321, -1], [9.5, 136, 1], [-54, -284, 1], [9.5, -284, 1], [-54, -320, -1], [-54, -451, 1], [9.5, -451, 1]]) {
      const o = until([x, y - e * 4], [0, e], (p) => !on.road(p), 12),
        p = [x, y - e * 4 + e * (o + 1)];
      expect(path(p), `${p}`).toBe(true);
      expect(high(p), `${p}`).toBeLessThan(0.3);
    }
  });

  it('take nothing from a lot, and nothing lies over something else', () => {
    const lots = data.lots.map((l) => [pairs(l.p)]),
      box = (p) => [0, 1].flatMap((k) => [Math.min(...p[0].map((c) => c[k])), Math.max(...p[0].map((c) => c[k]))]),
      meet = (a, b) => a[0] < b[1] && a[1] > b[0] && a[2] < b[3] && a[3] > b[2];
    for (const p of shapes('ramp'))
      for (const [name, list] of Object.entries({ lots, walk: shapes('walk'), bike: shapes('bike'), road: shapes('road') }))
        expect(overlap([p], list.filter((q) => meet(box(p), box(q)))), `${name} at ${p[0][0]}`).toBeLessThan(0.02 * polyArea(p) + 0.5);
  });

  it('are in one layer: no face of a ramp lies over another', () => {
    const f = [...data.ramps.walk, ...data.ramps.bike].map((g) => points(g).map((p) => p.slice(0, 2))),
      box = (r) => [0, 1].flatMap((k) => [Math.min(...r.map((c) => c[k])), Math.max(...r.map((c) => c[k]))]),
      all = f.map((r) => [[r], box(r)]).sort((a, b) => a[1][0] - b[1][0]),
      twice = [];
    all.forEach(([p, a], i) => {
      for (let j = i + 1; j < all.length && all[j][1][0] < a[1]; j++) {
        const [q, b] = all[j];
        if (a[2] < b[3] && a[3] > b[2] && overlap([p], [q]) > 0.5) twice.push(p[0][0]);
      }
    });
    expect(twice).toEqual([]);
  });

  it('have a way through the medians of Sunrise Hwy at the height of the street', () => {
    for (const p of [[-62, -488], [17, -500], [656, -488], [736, -499]]) expect(high(p), `${p}`).toBe(0);
  });

  it('have sides where the curb comes back up, and only there', () => {
    const all = cheeks(data.ramps);
    expect(all.length).toBeGreaterThan(150);
    for (const [a, b] of all) expect(until([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [0, 1], on.road, 7) ?? until([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [1, 0], on.road, 7) ?? until([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [-1, 0], on.road, 7) ?? until([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [0, -1], on.road, 7), `${a}`).not.toBeNull();
  });
});

describe('the bollards', () => {
  it('stand on every corner, on the ramps and not in the street', () => {
    expect(posts.length).toBeGreaterThan(250);
    for (const p of posts) (expect(high(p), `${p}`).not.toBeNull(), expect(on.road(p), `${p}`).toBe(false));
    for (const [x, y] of MERRICK) for (const e of [-1, 1]) expect(posts.filter((p) => Math.abs(p[1] - y) < 9 && (p[0] - x) * e > 12 && (p[0] - x) * e < 36).length, `${x}, ${y}, ${e}`).toBeGreaterThan(1);
  });

  it('are too close for a car, with room for a wheelchair', () => {
    let wide = 0;
    posts.forEach((p, i) => {
      const d = Math.min(...posts.filter((_, k) => k !== i).map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])));
      expect(d, `${p}`).toBeGreaterThan(3.1);
      if (d > 7) wide++;
    });
    expect(wide / posts.length).toBeLessThan(0.06);
  });

  it('leave the bike path open', () => {
    for (const p of posts) for (const [u, v] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) expect(path([p[0] + u, p[1] + v]), `${p}`).toBe(false);
  });

  it('are walked around, by everyone, without a jump', () => {
    let seed = 7;
    const c = crowd(paths, 420, () => (seed = (seed * 16807) % 2147483647) / 2147483647, () => 1, posts);
    let far = 0,
      close = 0,
      beside = 0;
    const was = c.people.map((p) => c.at(p));
    for (let i = 0; i < 1500; i++) {
      c.step(0.1);
      c.people.forEach((p, k) => {
        const at = c.at(p);
        far = Math.max(far, Math.hypot(at[0] - was[k][0], at[1] - was[k][1]));
        was[k] = at;
        for (const q of posts) if (Math.abs(q[0] - at[0]) < 2 && Math.abs(q[1] - at[1]) < 2) {
          const d = Math.hypot(q[0] - at[0], q[1] - at[1]);
          if (d < 2) beside++;
          if (d < 0.8) close++;
        }
      });
    }
    expect(beside).toBeGreaterThan(500);
    expect(close / beside).toBeLessThan(0.03);
    // in a tenth of a second: the walking speed over a street, and a little more to the side
    expect(far).toBeLessThan(1.5);
  });

  it('are passed on the side that is closer', () => {
    // north, with a post a little to the right, to the left, and far enough away
    expect(past([0, 0], [0, 1], [[0.35, 0]])).toBeCloseTo(-1);
    expect(past([0, 0], [0, 1], [[-0.35, 0.5]])).toBeCloseTo(1);
    expect(past([0, 0], [0, 1], [[2, 0]])).toBe(0);
    expect(past([0, 0], [0, 1], [[0.35, 9]])).toBe(0);
    expect(Math.abs(past([0, 0], [0, 1], [[0.35, 3]]))).toBeLessThan(0.7);
  });

  it('do not stand where the lamps, the lights and the signs are, and those are not on a ramp', () => {
    const trees = Array.from({ length: data.trees.length / 5 }, (_, i) => data.trees.slice(i * 5, i * 5 + 2)),
      drive = ground(shapes('road', 'bike')),
      { lights, stops } = signs(roads, { drive, ramp: on.ramp }),
      all = [...lamps(roads.streets, paths, { walk: ground(shapes('walk', 'brick')), drive }, trees), ...lights.map((l) => l.at), ...stops.map((s) => s.at)];
    expect(all.length).toBeGreaterThan(150);
    for (const [x, y] of all) {
      expect(on.ramp([x, y]), `${x}, ${y}`).toBe(false);
      expect(on.road([x, y]), `${x}, ${y}`).toBe(false);
      expect(Math.min(...posts.map((p) => Math.hypot(p[0] - x, p[1] - y))), `${x}, ${y}`).toBeGreaterThan(1.5);
    }
    for (const [x, y] of trees) expect(on.ramp([x, y]), `tree ${x}, ${y}`).toBe(false);
  });
});

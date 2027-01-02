import { describe, expect, it } from 'vitest';
import { inside } from '../../src/layout/edits.js';
import { pairs } from '../../src/layout/clip.js';
import { crowd, sidewalks } from '../../src/life/crowd.js';
import { along, beside, green, ground, roadsFrom, track } from '../../src/life/roads.js';
import { lamps, shows, signs } from '../../src/life/posts.js';
import { traffic } from '../../src/life/traffic.js';
import { data } from './helpers.js';

const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  shapes = (k) => data.land[k].map((p) => p.map(pairs)),
  street = [...shapes('road'), ...shapes('bike')],
  walks = [...shapes('walk'), ...shapes('brick'), ...shapes('ramp')],
  on = (polys, [x, y], slack = 0) => polys.some((p) => [[0, 0], [slack, 0], [-slack, 0], [0, slack], [0, -slack]].some(([a, b]) => inside(p, [x + a, y + b]))),
  boxed = (polys) => polys.map((p) => [p, ...[0, 1].flatMap((k) => [Math.min(...p[0].map((c) => c[k])), Math.max(...p[0].map((c) => c[k]))])]),
  within = (list, [x, y]) => list.some(([p, a, b, c, d]) => x >= a && x <= b && y >= c && y <= d && inside(p, [x, y])),
  bikes = boxed(shapes('bike')),
  open = ground(shapes('road')),
  roads = roadsFrom(data.ways, data.base.map((v) => v / 10), open),
  KINDS = [{ long: 15.8, share: 94 }, { long: 38, share: 6, big: true }],
  /** The four corners of a car, not only its middle. */
  corners = ([x, y, dx, dy], long, wide = 5.9) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([u, v]) => [x + (dx * u * long) / 2 - (dy * v * wide) / 2, y + (dy * u * long) / 2 + (dx * v * wide) / 2]),
  /** Whether two cars run into each other: no line fits between them. */
  touch = (A, B) => ![A, B].some((P) => [1, 3].some((k) => {
    const n = [P[k][0] - P[0][0], P[k][1] - P[0][1]],
      [a, b] = [A, B].map((Q) => Q.map((q) => q[0] * n[0] + q[1] * n[1]));
    return Math.max(...a) <= Math.min(...b) || Math.max(...b) <= Math.min(...a);
  }));

describe('the lanes', () => {
  it('know the asphalt, as the slow way does', () => {
    const slow = boxed(shapes('road')),
      rnd = dice(3);
    for (let i = 0; i < 4000; i++) {
      const p = [-1800 + 3600 * rnd(), -1700 + 3000 * rnd()];
      expect(open(p), String(p)).toBe(within(slow, p));
    }
  });

  it('run on the streets, on the right side', () => {
    let off = 0,
      n = 0;
    for (const l of roads.lanes)
      for (let s = 5; s < l.len; s += 40) {
        n++;
        if (!on(street, along(l, s), 4)) off++;
      }
    expect(n).toBeGreaterThan(1000);
    expect(off / n).toBeLessThan(0.03);
    // north on Merrick Ave is east of its middle
    const north = roads.lanes.filter((l) => l.street.w === 51 && along(l, l.len / 2)[3] > 0.9 && Math.abs(along(l, 0)[0] + 22) < 40);
    expect(north.length).toBeGreaterThan(4);
    for (const l of north) expect(along(l, 1)[0]).toBeGreaterThan(-24);
  });

  it('keep a whole car off the curbs, also at the bump outs', () => {
    const off = {};
    for (const l of roads.lanes) {
      const o = (off[l.street.w] = off[l.street.w] || [0, 0]);
      for (let s = 0; s < l.len; s += 4) (o[0]++, corners(along(l, s), 1).every(open) || o[1]++);
    }
    for (const [w, [n, bad]] of Object.entries(off)) expect(bad / n, `streets ${w} ft wide`).toBeLessThan(0.02);
    // the paint on both avenues has one lane each way, with parking between the bump outs
    for (const l of roads.lanes) expect(l.many, `${l.street.w}`).toBe(l.street.w > 90 ? 3 : 1);
  });

  it('stop before the sidewalk of the street they come to', () => {
    // the side streets on Merrick Ave: whoever walks along it goes in front of the cars
    const side = roads.lanes.filter((l) => l.to.light && l.street.w < 45 && l.to.streets.some((s) => s.w === 51));
    expect(side.length).toBeGreaterThan(5);
    for (const l of side) expect(Math.abs(along(l, l.len)[0] + 22), `lane ${l.id}`).toBeGreaterThan(38);
  });

  it('lead on to other lanes, or off the board', () => {
    for (const l of roads.lanes) expect(l.to.edge || l.turns.length > 0, `lane ${l.id}`).toBe(true);
    expect(roads.doors.length).toBeGreaterThan(10);
    expect(roads.nodes.filter((n) => n.light).length).toBeGreaterThan(4);
  });

  it('moves a line aside, also around a corner', () => {
    expect(beside([[0, 0], [10, 0]], 2)).toEqual([[0, -2], [10, -2]]);
    const [a, b, c] = beside([[0, 0], [10, 0], [10, 10]], 2);
    expect(a).toEqual([0, -2]);
    expect(b[0]).toBeCloseTo(12);
    expect(b[1]).toBeCloseTo(-2);
    expect(c).toEqual([12, 10]);
  });
});

describe('the cars', () => {
  const t = traffic(roads, 110, dice(5), KINDS);

  it('keep to the streets, never touch, and stop for red', () => {
    let off = 0,
      seen = 0,
      waited = 0,
      met = 0;
    const been = t.cars.map((c) => t.at(c)),
      gone = t.cars.map(() => 0);
    // ten minutes in the town
    for (let i = 0; i < 12000; i++) {
      const was = t.cars.map((c) => t.at(c));
      t.step(0.05);
      t.cars.forEach((c, k) => { const [x, y] = t.at(c), d = Math.hypot(x - was[k][0], y - was[k][1]); if (d < 10) gone[k] += d; });
      if (i % 20) continue;
      const at = t.cars.map((c) => t.at(c)),
        all = t.cars.map((c, k) => corners(at[k], c.long));
      for (const [k, c] of t.cars.entries()) {
        seen++;
        if (!all[k].every((p) => open(p) || within(bikes, p))) off++;
        if (c.v < 0.5 && !c.on.turning && c.on.to.light && !green(c.on.to, c.on.group, t.time)) waited++;
        for (let j = k + 1; j < all.length; j++) if (Math.hypot(at[k][0] - at[j][0], at[k][1] - at[j][1]) < 45 && touch(all[k], all[j])) met++;
      }
    }
    expect(met / seen).toBeLessThan(0.0002);
    expect(off / seen).toBeLessThan(0.01);
    expect(waited).toBeGreaterThan(20);
    // the town is moving, and nobody is stuck
    const far = t.cars.filter((c, i) => { const [x, y] = t.at(c); return Math.hypot(x - been[i][0], y - been[i][1]) > 100; });
    expect(far.length).toBeGreaterThan(80);
    expect(Math.min(...gone)).toBeGreaterThan(1500);
    expect(gone.reduce((a, b) => a + b, 0) / gone.length / 600).toBeGreaterThan(12); // ft in a second
  });

  it('stand still at a stop sign before they go on', () => {
    const signs = roads.lanes.filter((l) => l.stop);
    expect(signs.length).toBeGreaterThan(40);
    for (const l of signs) expect(l.to.light).toBeNull();
    const u = traffic(roads, 110, dice(8), KINDS),
      slow = new Map();
    let ran = 0,
      through = 0;
    for (let i = 0; i < 6000; i++) {
      const was = u.cars.map((c) => c.on);
      for (const c of u.cars) if (c.on.stop) slow.set(c, Math.min(slow.get(c) ?? 99, c.v));
      u.step(0.05);
      u.cars.forEach((c, k) => {
        if (was[k] === c.on) return;
        if (was[k].stop && c.on.turning) (through++, slow.get(c) > 2 && ran++);
        slow.delete(c);
      });
    }
    expect(through).toBeGreaterThan(50);
    expect(ran).toBe(0);
  });
});

describe('the people', () => {
  const walk = (p) => on(walks, p),
    paths = sidewalks(roads, walk),
    c = crowd(paths, 150, dice(9), () => 1);

  it('go on without a jump, also around a corner', () => {
    const c = crowd(paths, 150, dice(9), () => 1);
    let was = c.people.map((p) => c.at(p)),
      far = 0,
      spin = 0;
    for (let i = 0; i < 3000; i++) {
      c.step(1 / 30);
      const now = c.people.map((p) => c.at(p));
      now.forEach(([x, y, dx, dy], k) => {
        far = Math.max(far, Math.hypot(x - was[k][0], y - was[k][1]) * 30);
        spin = Math.max(spin, Math.abs(Math.atan2(was[k][2] * dy - was[k][3] * dx, was[k][2] * dx + was[k][3] * dy)) * 30);
      });
      was = now;
    }
    // ft in a second, and turns in a second
    expect(far).toBeLessThan(12);
    expect(spin / (2 * Math.PI)).toBeLessThan(1);
  });

  it('walk on the sidewalks, and only cross at a corner', () => {
    expect(paths.length).toBeGreaterThan(80);
    let off = 0,
      seen = 0;
    for (let i = 0; i < 1200; i++) {
      c.step(0.1);
      if (i % 20) continue;
      for (const p of c.people) {
        if (p.link) continue;
        seen++;
        if (!on(walks, c.at(p), 2)) off++;
      }
    }
    expect(off / seen).toBeLessThan(0.12);
    expect(c.people.some((p) => p.gone > 300)).toBe(true);
  });

  it('find a place along a line', () => {
    expect(along(track([[0, 0], [10, 0], [10, 10]]), 15)).toEqual([10, 5, 0, 1]);
  });
});

describe('the lamps, the lights and the signs', () => {
  const paved = ground(walks),
    drive = ground(street),
    trees = Array.from({ length: data.trees.length / 5 }, (_, i) => data.trees.slice(i * 5, i * 5 + 2)),
    list = lamps(roads.streets, sidewalks(roads, paved), { walk: paved, drive }, trees),
    { lights, stops } = signs(roads, { drive }, [['Merrick Ave', [-23, 560]], ['Sunrise Hwy', [-450, -490]]]);

  it('line both sides of Merrick Ave, and keep off the street and the trees', () => {
    for (const [x, y] of list) {
      expect(paved([x, y]), `${x} ${y}`).toBe(true);
      expect(Math.min(...trees.map(([a, b]) => Math.hypot(a - x, b - y)))).toBeGreaterThan(4.9);
    }
    const ave = list.filter(([x, y]) => Math.abs(x + 22) < 60 && y > 116 && y < 771);
    for (const side of [-1, 1]) {
      const ys = ave.filter(([x]) => Math.sign(x + 22) === side).map(([, y]) => y).sort((a, b) => a - b);
      expect(ys.length).toBeGreaterThan(5);
      for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1], `${side} at ${ys[i]}`).toBeLessThan(150);
    }
  });

  it('has a light for each way into a crossing that has one, and a sign where cars have to stop', () => {
    const ways = (n) => new Set(roads.lanes.filter((l) => l.to === n).map((l) => l.street)).size;
    for (const n of roads.nodes.filter((m) => m.light)) expect(lights.filter((l) => l.node === n), String(n.p)).toHaveLength(ways(n));
    expect(stops).toHaveLength(roads.lanes.filter((l) => l.stop).length);
    for (const { at, way } of [...lights, ...stops]) {
      expect(drive(at), String(at)).toBe(false);
      expect(Math.hypot(...way)).toBeCloseTo(1, 3);
    }
  });

  it('only name the streets whose names are known, for the cars that come to them', () => {
    const named = [...lights, ...stops].filter((s) => s.name);
    expect(new Set(named.map((s) => s.name))).toEqual(new Set(['Merrick Ave', 'Sunrise Hwy']));
    for (const { name, way, at } of named) {
      // Merrick Ave runs north and Sunrise Hwy east, so the cars that come to them go the other way
      if (name === 'Merrick Ave') expect([Math.abs(way[0]) > 0.7, Math.abs(at[0] + 22) < 90], String(at)).toEqual([true, true]);
      else expect([Math.abs(way[1]) > 0.7, Math.abs(at[1] + 496) < 120], String(at)).toEqual([true, true]);
    }
  });

  it('shows green, then yellow, then red, and never green both ways', () => {
    const n = roads.nodes.find((m) => m.light),
      seen = [];
    for (let t = 0; t < 60; t += 0.1) {
      const [a, b] = [0, 1].map((g) => shows(n, g, t));
      expect(a > 0 && b > 0).toBe(false);
      if (seen[seen.length - 1] !== a) seen.push(a);
    }
    expect(seen.join('')).toMatch(/^2?1?0(210)+2?1?$/);
  });
});

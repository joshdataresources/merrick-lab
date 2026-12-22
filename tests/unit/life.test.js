import { describe, expect, it } from 'vitest';
import { inside } from '../../src/layout/edits.js';
import { pairs } from '../../src/layout/clip.js';
import { crowd, sidewalks } from '../../src/life/crowd.js';
import { along, beside, green, roadsFrom, track } from '../../src/life/roads.js';
import { traffic } from '../../src/life/traffic.js';
import { data } from './helpers.js';

const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  shapes = (k) => data.land[k].map((p) => p.map(pairs)),
  street = [...shapes('road'), ...shapes('bike')],
  walks = [...shapes('walk'), ...shapes('brick')],
  on = (polys, [x, y], slack = 0) => polys.some((p) => [[0, 0], [slack, 0], [-slack, 0], [0, slack], [0, -slack]].some(([a, b]) => inside(p, [x + a, y + b]))),
  roads = roadsFrom(data.ways, data.base.map((v) => v / 10)),
  KINDS = [{ long: 15, share: 90 }, { long: 38, share: 10, big: true }];

describe('the lanes', () => {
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
  const t = traffic(roads, 90, dice(5), KINDS);

  it('keep to the streets, keep apart and stop for red', () => {
    let off = 0,
      seen = 0,
      waited = 0;
    const been = t.cars.map((c) => t.at(c));
    for (let i = 0; i < 1500; i++) {
      t.step(0.08);
      if (i % 10) continue;
      const lists = new Map();
      for (const c of t.cars) {
        seen++;
        if (!on(street, t.at(c), 5)) off++;
        if (c.v < 0.5 && !c.on.turning && c.on.to.light && !green(c.on.to, c.on.group, t.time)) waited++;
        lists.set(c.on, [...(lists.get(c.on) || []), c]);
      }
      for (const l of lists.values()) {
        l.sort((a, b) => a.s - b.s);
        for (let k = 1; k < l.length; k++) if (!l[k].fresh) expect(l[k].s - l[k - 1].s).toBeGreaterThan((l[k].long + l[k - 1].long) / 2 - 1.5);
      }
    }
    expect(off / seen).toBeLessThan(0.04);
    expect(waited).toBeGreaterThan(20);
    // the town is moving
    const far = t.cars.filter((c, i) => { const [x, y] = t.at(c); return Math.hypot(x - been[i][0], y - been[i][1]) > 100; });
    expect(far.length).toBeGreaterThan(60);
  });
});

describe('the people', () => {
  const walk = (p) => on(walks, p),
    paths = sidewalks(roads, walk),
    c = crowd(paths, 150, dice(9), () => 1);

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

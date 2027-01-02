import { describe, expect, it } from 'vitest';
import { pairs } from '../../src/layout/clip.js';
import { crowd, sidewalks } from '../../src/life/crowd.js';
import { heard } from '../../src/life/ears.js';
import { along, ground, roadsFrom } from '../../src/life/roads.js';
import { traffic } from '../../src/life/traffic.js';
import { data } from './helpers.js';

const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  shapes = (k) => data.land[k].map((p) => p.map(pairs)),
  road = ground(shapes('road')),
  walk = ground([...shapes('walk'), ...shapes('brick'), ...shapes('ramp')]),
  drive = ground([...shapes('road'), ...shapes('bike')]),
  roads = roadsFrom(data.ways, data.base.map((v) => v / 10), road),
  KINDS = [{ long: 15.8, share: 90 }, { long: 38, share: 10, big: true }],
  /** How far a point is from the body of a car: 0 when it is in it. */
  gapTo = (t, c, [px, py]) => {
    const [x, y, dx, dy] = t.at(c),
      ahead = Math.abs((px - x) * dx + (py - y) * dy) - c.long / 2,
      side = Math.abs((px - x) * dy - (py - y) * dx) - (c.big ? 4.2 : 2.95);
    return Math.hypot(Math.max(0, ahead), Math.max(0, side));
  },
  closest = (t, p) => Math.min(...t.cars.map((c) => gapTo(t, c, p))),
  /** Whether two cars stand in each other, seen from their middles. */
  met = (t) => t.cars.some((a, i) => t.cars.some((b, j) => j > i && a.on === b.on && Math.abs(a.s - b.s) < (a.long + b.long) / 2 - 0.5)),
  /** The lanes with the most cars, on the avenues. */
  busy = () => roads.lanes.filter((l) => l.street.w >= 45 && l.len > 160);

describe('someone who stands in the road', () => {
  it('is waited for, at a safe distance, and the cars behind wait too', () => {
    let waiting = 0,
      behind = 0;
    busy().filter((_, i) => i % 5 === 0).slice(0, 4).forEach((lane, n) => {
      const t = traffic(roads, 110, dice(11 + n), KINDS, drive);
      for (let i = 0; i < 200; i++) t.step(0.05);
      // in the middle of the lane, when no car is close to that place
      const s = lane.len * 0.6,
        me = along(lane, s).slice(0, 2);
      for (let i = 0; i < 2000 && closest(t, me) < 110; i++) t.step(0.05);
      if (closest(t, me) < 110) return;
      for (let i = 0; i < 1300; i++) {
        t.step(0.05, me);
        expect(closest(t, me), `lane ${lane.id}, ${i * 0.05} s`).toBeGreaterThan(1);
      }
      expect(met(t)).toBe(false);
      const here = t.cars.filter((c) => c.on === lane && c.s < s && c.v < 0.5).sort((a, b) => b.s - a.s);
      if (!here.length) return;
      waiting++;
      expect(gapTo(t, here[0], me), `lane ${lane.id}`).toBeGreaterThan(11);
      expect(gapTo(t, here[0], me), `lane ${lane.id}`).toBeLessThan(18);
      if (here.length > 1) behind++;
      // and when the road is free again, they go on
      const was = here.map((c) => c.gone);
      for (let i = 0; i < 600; i++) t.step(0.05);
      here.forEach((c, i) => expect(c.gone - was[i], `lane ${lane.id}`).toBeGreaterThan(80));
    });
    expect(waiting).toBeGreaterThan(2);
    expect(behind).toBeGreaterThan(0);
  });

  it('is not run over when stepping out right in front of a car', () => {
    const t = traffic(roads, 110, dice(3), KINDS, drive);
    let tries = 0;
    for (let n = 0; n < 36; n++) {
      for (let i = 0; i < 30; i++) t.step(0.05);
      const c = t.cars.filter((o) => !o.on.turning && o.v > 20 && o.on.len - o.s > 60)[n % 7];
      if (!c) continue;
      const [x, y, dx, dy] = t.at(c),
        me = [x + dx * (c.long / 2 + 4), y + dy * (c.long / 2 + 4)];
      if (closest(t, me) < 3) continue;
      tries++;
      for (let i = 0; i < 60; i++) {
        t.step(0.05, me);
        expect(closest(t, me), `car ${c.id}`).toBeGreaterThan(0.5);
      }
      expect(met(t)).toBe(false);
    }
    expect(tries).toBeGreaterThan(20);
  });

  it('is safe in the middle of a crossing too, for longer than cars wait for each other', () => {
    roads.nodes.filter((n) => n.light).slice(0, 3).forEach((node, n) => {
      const t = traffic(roads, 110, dice(21 + n), KINDS, drive),
        ways = roads.lanes.filter((l) => l.to === node).flatMap((l) => l.turns.map((k) => k.path)),
        me = along(ways[0], ways[0].len / 2).slice(0, 2);
      for (let i = 0; i < 400 || closest(t, me) < 25; i++) t.step(0.05);
      for (let i = 0; i < 1700; i++) {
        t.step(0.05, me);
        expect(closest(t, me), `crossing ${n}, ${i * 0.05} s`).toBeGreaterThan(0.5);
      }
    });
  });

  it('stops nobody from the sidewalk', () => {
    const [a, b] = [0, 0].map(() => traffic(roads, 110, dice(7), KINDS, drive)),
      lane = busy()[3],
      [x, y, dx, dy] = along(lane, lane.len / 2);
    let me = [x, y];
    for (let d = 8; !walk(me) && d < 80; d++) me = [x + dy * d, y - dx * d];
    expect(walk(me)).toBe(true);
    for (let i = 0; i < 1600; i++) (a.step(0.05), b.step(0.05, me));
    expect(b.cars.map((c) => b.at(c))).toEqual(a.cars.map((c) => a.at(c)));
  });

  it('stops nobody from a corner either, where a bus swings out close to the curb', () => {
    const run = (me) => {
        const t = traffic(roads, 60, dice(7), [{ long: 38, share: 100, big: true }], drive),
          turns = new Set();
        for (let i = 0; i < 900; i++) {
          t.step(0.05, me);
          for (const c of t.cars) if (i > 100 && c.on.turning) turns.add(c.on);
        }
        return { at: t.cars.map((c) => t.at(c)), turns: [...turns] };
      },
      free = run(null),
      // on the sidewalk, right beside where a bus turns
      corners = free.turns.flatMap((p) => [0.3, 0.5, 0.7].flatMap((k) => [1, -1].map((side) => {
        const [x, y, dx, dy] = along(p, p.len * k),
          to = [5, 6, 7, 8, 9, 10, 11].map((d) => [x + side * dy * d, y - side * dx * d]);
        return to.find((q) => !drive(q) && walk(q));
      }))).filter(Boolean);
    expect(corners.length).toBeGreaterThan(5);
    for (const me of corners.slice(0, 6)) expect(run(me).at, `${me}`).toEqual(free.at);
  });

  it('knows the car at a place, so nobody can stand in one', () => {
    const t = traffic(roads, 110, dice(4), KINDS, drive),
      [x, y, dx, dy] = t.at(t.cars[0]);
    expect(t.inside([x, y])).toBe(t.cars[0]);
    expect(t.inside([x + dx * 5 + dy * 2, y + dy * 5 - dx * 2])).toBe(t.cars[0]);
    expect(t.inside([x + dy * 9, y - dx * 9]) === t.cars[0]).toBe(false);
  });
});

describe('someone who stands on the sidewalk', () => {
  it('has people walk around them, who go on their way', () => {
    const paths = sidewalks(roads, walk),
      path = paths.filter((p) => p.len > 250).sort((a, b) => b.wide - a.wide)[0],
      c = crowd([path, ...path.links.flat().map((l) => l.to)], 60, dice(9), () => 1),
      me = along(path, path.len / 2).slice(0, 2),
      far = () => Math.min(...c.people.map((p) => { const [x, y] = c.at(p); return Math.hypot(x - me[0], y - me[1]); })),
      side = c.people.map(() => 0);
    let past = 0;
    // they make room first
    for (let i = 0; i < 40; i++) c.step(0.05, me);
    for (let i = 0; i < 4000; i++) {
      c.step(0.05, me);
      expect(far(), `${i}`).toBeGreaterThan(1.4);
      c.people.forEach((p, k) => {
        if (p.on !== path || p.link) return void (side[k] = 0);
        const now = Math.sign(p.s - path.len / 2);
        if (side[k] && now && now !== side[k]) past++;
        side[k] = now || side[k];
      });
    }
    expect(past).toBeGreaterThan(20);
    // and back to their own line when nobody is in the way
    for (let i = 0; i < 200; i++) c.step(0.05);
    expect(Math.max(...c.people.map((p) => Math.abs(p.dodge)))).toBeLessThan(0.01);
  });
});

describe('the cars one hears', () => {
  const me = [0, 0],
    north = [0, 1],
    car = (id, x, y, v = 35) => ({ id, at: [x, y], v });
  it('are louder when they are closer, and on the side they come from', () => {
    const [near, far] = heard([car(1, 90, 0), car(2, -25, 0)], me, north);
    expect([near.id, far.id]).toEqual([2, 1]);
    expect(near.loud).toBeGreaterThan(3 * far.loud);
    expect(near.pan).toBeLessThan(-0.5);
    expect(far.pan).toBeGreaterThan(0.5);
    // the other way around when one turns around, and in the middle when it is straight ahead
    expect(heard([car(2, -25, 0)], me, [0, -1])[0].pan).toBeGreaterThan(0.5);
    expect(heard([car(2, -25, 0)], me, [-1, 0])[0].pan).toBeCloseTo(0, 5);
  });
  it('are quiet when they stand, and are never more than three', () => {
    expect(heard([car(1, 20, 0, 0)], me, north)[0].loud).toBeLessThan(0.3 * heard([car(1, 20, 0)], me, north)[0].loud);
    expect(heard(Array.from({ length: 9 }, (_, i) => car(i, 10 * i, 5)), me, north)).toHaveLength(3);
    expect(heard([car(1, 900, 0)], me, north)).toHaveLength(0);
  });
});

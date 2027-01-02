import { describe, expect, it } from 'vitest';
import { pairs } from '../../src/layout/clip.js';
import { along, ground, roadsFrom } from '../../src/life/roads.js';
import { crosswalks, offRoad } from '../../src/view/curb.js';
import { lensFor } from '../../src/view/front.js';
import { data } from './helpers.js';

const shapes = (k) => data.land[k].map((p) => p.map(pairs)),
  road = ground(shapes('road')),
  walk = ground([...shapes('walk'), ...shapes('brick'), ...shapes('ramp')]),
  roads = roadsFrom(data.ways, data.base.map((v) => v / 10), road);

describe('the start on the street', () => {
  const cross = crosswalks(data.paint.white),
    good = (p) => walk(p) || cross(p);
  it('is on the nearest sidewalk or crosswalk, never in the road', () => {
    let on = 0,
      crossed = 0;
    for (const l of roads.lanes)
      for (let s = 0; s < l.len; s += 90) {
        const p = along(l, s).slice(0, 2),
          to = offRoad(p, good),
          d = Math.hypot(to[0] - p[0], to[1] - p[1]);
        if (!road(p)) continue;
        on++;
        expect(good(to), `${p}`).toBe(true);
        if (!walk(to)) crossed++;
        // nothing closer: what is up to 3 ft nearer is still road
        for (let a = 0; a < 6.28; a += 0.8) expect(good([p[0] + Math.cos(a) * (d - 4), p[1] + Math.sin(a) * (d - 4)]) && d > 4.5, `${p}`).toBe(false);
      }
    expect(on).toBeGreaterThan(150);
    expect(crossed).toBeGreaterThan(5);
  });
  it('is where one tapped, when that is on a sidewalk or a crosswalk', () => {
    expect(cross([-17, 17])).toBe(true); // over Merrick Ave
    expect(cross([-17, 40])).toBe(false);
    expect(offRoad([-17, 17], good)).toEqual([-17, 17]);
  });
});

describe('the lens on the street', () => {
  it('is 55 degrees, and less in a very wide window so the sides do not stretch', () => {
    for (const aspect of [0.5, 1, 1.6, 16 / 9]) expect(lensFor(aspect)).toBe(55);
    const wide = lensFor(3440 / 1440);
    expect(wide).toBeLessThan(50);
    expect((2 * Math.atan(Math.tan((wide * Math.PI) / 360) * (3440 / 1440)) * 180) / Math.PI).toBeCloseTo(90, 5);
  });
});

import { describe, expect, it } from 'vitest';
import { clock, DAYS, daylight, GOLDEN, nightAt, picks, START, sunAt, timeFrom, towardSun } from '../../src/look/sun.js';
import { between, bright, dark, H, light, W } from '../../src/look/sky.js';
import { cameraText } from '../../src/view/place.js';

describe('day and night go by the sun', () => {
  it('is day while the sun is up, night once it is 6 degrees under the horizon, and in between at dusk', () => {
    expect([90, 40, 3, 0].map(nightAt)).toEqual([0, 0, 0, 0]);
    expect([-6, -18, -60].map(nightAt)).toEqual([1, 1, 1]);
    const dusk = [-1, -2, -3, -4, -5].map(nightAt);
    for (let i = 1; i < dusk.length; i++) expect(dusk[i]).toBeGreaterThan(dusk[i - 1]);
    expect(dusk[0]).toBeGreaterThan(0);
    expect(dusk[4]).toBeLessThan(1);
  });

  it('picks the five times by the sun of the day that is set', () => {
    for (const d of Object.keys(DAYS)) {
      const p = picks(d),
        up = (k) => sunAt(d, p[k]).up,
        { set } = daylight(d);
      // on the clock in steps of 5 minutes, like the slider
      for (const k in p) expect(p[k] * 12, `${d} ${k}`).toBeCloseTo(Math.round(p[k] * 12), 6);
      expect(Math.max(...Array.from({ length: 288 }, (_, i) => sunAt(d, i / 12).up))).toBeCloseTo(up('day'), 1);
      expect(Math.abs(up('rise'))).toBeLessThan(0.6);
      expect(p.rise).toBeLessThan(p.day);
      expect(Math.abs(up('golden') - GOLDEN)).toBeLessThan(0.6);
      expect(Math.abs(up('dusk') + 3)).toBeLessThan(0.6);
      expect(up('night')).toBeLessThanOrEqual(-17.4);
      expect(p.golden).toBeLessThan(set);
      expect(p.dusk).toBeGreaterThan(set);
      expect(p.night).toBeLessThan(24);
      expect(nightAt(up('night'))).toBe(1);
      expect(nightAt(up('dusk'))).toBeGreaterThan(0);
      expect(nightAt(up('dusk'))).toBeLessThan(1);
    }
  });

  it('starts on September 22 at 3 pm, and only takes a kept time that makes sense', () => {
    expect(START).toEqual({ day: 'sep', hour: 15 });
    expect(timeFrom('{"day":"dec","hour":20.5}')).toEqual({ day: 'dec', hour: 20.5 });
    expect(timeFrom('{"day":"jun","hour":0}')).toEqual({ day: 'jun', hour: 0 });
    for (const bad of [null, '', 'x', '{}', 'null', '{"day":"may","hour":3}', '{"day":"sep","hour":25}', '{"day":"sep","hour":-1}', '{"day":"sep","hour":"3"}', '{"day":"sep"}']) expect(timeFrom(bad), bad).toEqual(START);
    expect(clock(24)).toBe('12:00 am');
  });

  it('says in the camera file when the sun is under the horizon', () => {
    const base = { made: '2026-12-25 10:00', size: [1440, 900], at: [0, 0], height: 5, way: [0, 1], tilt: 0, depth: [10, 900], lens: { high: 55, wide: 79 } },
      say = (up) => cameraText({ ...base, light: { day: 'September 22', time: '9:00 pm', up, from: 283.04 } });
    expect(say(39.84)).toContain('Sun: 39.8 degrees over the horizon, 283.0 degrees from north');
    expect(say(-25.31)).toContain('Sun: 25.3 degrees under the horizon, 283.0 degrees from north');
  });

  it('has a rougher sky while the time moves, close to the exact one', () => {
    for (const hour of [7.5, 12, 18]) {
      const to = towardSun(sunAt('sep', hour)),
        [fine, rough] = [light(to, [0.2, 0.2, 0.2]), light(to, [0.2, 0.2, 0.2], 4)];
      for (const k of ['sun', 'up', 'ground']) for (let i = 0; i < 3; i++) expect(Math.abs(rough[k][i] / fine[k][i] - 1), `${hour} ${k}`).toBeLessThan(0.04);
      expect(rough.sky).toHaveLength(W * H * 4);
      let off = 0;
      for (let i = 0; i < W * H * 4; i += 4) off += Math.abs(rough.sky[i + 2] - fine.sky[i + 2]);
      expect(off / (W * H) / fine.up[2]).toBeLessThan(0.03);
    }
  });

  it('is dark at night, and never darker than the night on the way there', () => {
    const land = [0.2, 0.2, 0.2],
      day = light(towardSun({ from: 270, up: 0.5 }), land),
      night = dark(land, 3),
      half = between(day, night, 0.5, 0);
    expect(night.sun).toEqual([0, 0, 0]);
    expect(half.sun).toEqual([0, 0, 0]);
    expect(bright(night.up)).toBeLessThan(0.25 * 3);
    expect(bright(half.up)).toBeCloseTo((bright(day.up) + bright(night.up)) / 2, 5);
    expect([between(day, night, 0).up, between(day, night, 1).up]).toEqual([day.up, night.up]);
    // blue overhead, and brighter over the horizon
    const at = (j) => night.sky.slice(j * W * 4, j * W * 4 + 3);
    expect(at(H - 1)[2]).toBeGreaterThan(at(H - 1)[0]);
    expect(bright(at(H / 2 + 1))).toBeGreaterThan(bright(at(H - 1)));
  });
});

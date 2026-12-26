import { describe, expect, it } from 'vitest';
import { AIR, airAt, tamed } from '../../src/look/air.js';
import { bright, H, W } from '../../src/look/sky.js';

const flat = (o) => Object.values(o).flat();

describe('the air goes by the height of the sun', () => {
  it('is the one of each time at that time, for as long as that time lasts', () => {
    for (const k in AIR) {
      const { up, ...rest } = AIR[k];
      for (const at of [...up, (up[0] + up[1]) / 2]) expect(flat(airAt(at)), `${k} at ${at}`).toEqual(flat(rest).map((v) => expect.closeTo(v, 9)));
    }
  });

  it('goes over from one to the next without a jump, also in the exact middle of the day being played', () => {
    for (let up = 40; up > -16; up -= 0.25) {
      const [a, b] = [airAt(up), airAt(up - 0.25)];
      for (const k in a) {
        const most = Math.max(...Object.values(AIR).map((t) => Math.max(...[t[k]].flat()))) || 1;
        [a[k]].flat().forEach((v, i) => expect(Math.abs(v - [b[k]].flat()[i]) / most, `${k} at ${up}`).toBeLessThan(0.08));
      }
    }
  });

  it('has the same settings for every time', () => {
    const keys = Object.values(AIR).map((t) => Object.keys(t).sort().join());
    expect(new Set(keys).size).toBe(1);
  });

  it('stays gentle: colors move a little, corners get a little darker, and nothing is lost in the haze close by', () => {
    for (const [name, t] of Object.entries(AIR)) {
      for (const v of [...t.dark, ...t.light]) expect(Math.abs(v - 1), name).toBeLessThanOrEqual(0.12);
      expect(t.edge, name).toBeLessThanOrEqual(0.25);
      expect(1 - Math.exp(-((100 * t.haze) ** 1.35)), name).toBeLessThan(0.05);
    }
  });
});

describe('the sky around a low sun', () => {
  const plain = { sky: 2, low: [1, 1, 1] },
    /** A sky of one color. */
    all = (c) => new Float32Array(W * H * 4).map((_, i) => [...c, 1][i % 4]),
    top = (W * (H - 1)) * 4,
    low = (W * (H / 2)) * 4,
    one = (s, o) => [...s.slice(o, o + 3)];
  it('keeps its color where it would burn out to white, and is as it was where it would not', () => {
    const blue = all([0.2, 0.3, 0.5]);
    expect(tamed(blue, 1, plain)).toEqual(blue);
    const [a, b] = [[9, 6, 3], [90, 60, 30]].map((c) => one(tamed(all(c), 1, plain), top));
    for (const c of [a, b]) {
      expect(bright(c)).toBeLessThanOrEqual(2 + 1e-6);
      expect(c[0] / c[2]).toBeCloseTo(3, 5);
    }
    // still no darker toward the sun
    expect(b[0]).toBeGreaterThanOrEqual(a[0]);
  });
  it('goes by how bright the picture shows it', () => {
    expect(bright(one(tamed(all([90, 60, 30]), 0.5, plain), top))).toBeCloseTo(4, 1);
  });
  it('has its tint close to the horizon and hardly any of it overhead', () => {
    const t = tamed(all([0.2, 0.2, 0.2]), 1, { sky: 2, low: [1.2, 1, 0.8] });
    expect(one(t, low)[0]).toBeCloseTo(0.24, 2);
    expect(one(t, low)[2]).toBeCloseTo(0.16, 2);
    expect(one(t, top)[0]).toBeCloseTo(0.2, 2);
  });
});

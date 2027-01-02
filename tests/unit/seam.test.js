import { describe, expect, it } from 'vitest';
import { pairs } from '../../src/layout/clip.js';
import { inside } from '../../src/layout/edits.js';
import { wallsIn } from '../../src/layout/form.js';
import { seams } from '../../src/layout/seam.js';
import { data } from './helpers.js';

const boxed = (polys) => polys.map((p) => [p, [0, 1].flatMap((k) => [Math.min(...p[0].map((c) => c[k])), Math.max(...p[0].map((c) => c[k]))])]),
  has = (list, [x, y]) => list.some(([p, b]) => x >= b[0] && x <= b[1] && y >= b[2] && y <= b[3] && inside(p, [x, y]));

describe('the slit beside the bike path', () => {
  const [bike, walk, road] = ['bike', 'walk', 'road'].map((k) => data.land[k].map((p) => p.map(pairs))),
    strips = seams(bike, walk),
    [B, W, R, S] = [bike, walk, road, strips].map(boxed);

  it('is closed all along the sidewalk', () => {
    let slits = 0,
      left = 0;
    for (const { wall: [a, b], n, len } of wallsIn(bike, 40))
      for (let t = 3; t < len - 3; t += 9) {
        const at = (d) => [0, 1].map((k) => a[k] + ((b[k] - a[k]) * t) / len + n[k] * d);
        if (has(W, at(0.05)) || has(B, at(0.05)) || !has(W, at(0.6))) continue;
        slits++;
        if (!has(S, at(0.05))) left++;
      }
    expect(slits).toBeGreaterThan(100);
    expect(left).toBeLessThan(0.02 * slits);
  });

  it('is not closed over a ramp, which lies lower', () => {
    const ramp = boxed(data.land.ramp.map((p) => p.map(pairs))),
      over = strips.filter(([[a, b, c, d]]) => [0.1, 0.5, 0.9].some((t) => has(ramp, [0, 1].map((k) => ((a[k] + d[k]) / 2) * (1 - t) + ((b[k] + c[k]) / 2) * t))));
    expect(strips.length).toBeGreaterThan(50);
    // one may be half a foot too long, where it ends
    expect(over.length).toBeLessThan(0.03 * strips.length);
  });

  it('is not closed over the street', () => {
    const wide = strips.filter((s) => has(R, [0, 1].map((k) => s[0].reduce((m, p) => m + p[k] / 4, 0))));
    expect(wide.length).toBeLessThan(0.01 * strips.length);
  });
});

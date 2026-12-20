import { describe, expect, it } from 'vitest';
import data from '../../src/data/design.json';
import { pairs } from '../../src/layout/clip.js';
import { inside } from '../../src/layout/edits.js';
import { grove, parkTrees } from '../../src/layout/grove.js';

const rect = (x0, y0, x1, y1) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]];
const S = 36.7;
const sizes = [[24, 47], [20, 40]];
/** How far a point is from the nearest side of a box. */
const fromSides = ([x, y], [x0, y0, x1, y1]) => Math.min(x - x0, x1 - x, y - y0, y1 - y);
const apart = (list) => Math.min(...list.flatMap((a, i) => list.slice(i + 1).map((b) => Math.hypot(a[0] - b[0], a[1] - b[1]))));
const trees = Array.from({ length: data.trees.length / 5 }, (_, i) => data.trees.slice(i * 5, i * 5 + 5).map((v, k) => (k > 2 ? v / 10 : v)));

describe('trees on a park', () => {
  it('fills a lot evenly, at the spacing it is given, inside the lot and half a spacing in from its sides', () => {
    const t = grove(rect(0, 0, 300, 200), { spacing: S, sizes });
    expect(t.length).toBeGreaterThan(25);
    expect(t.length).toBeLessThan(60);
    expect(apart(t)).toBeGreaterThanOrEqual(S - 1e-9);
    for (const p of t) expect(fromSides(p, [0, 0, 300, 200])).toBeGreaterThanOrEqual(S / 2 - 1e-9);
  });

  it('puts one row down the middle of a strip too narrow for that', () => {
    const t = grove(rect(0, 0, 300, 20), { spacing: S, sizes });
    expect(t.length).toBeGreaterThanOrEqual(7);
    expect(apart(t)).toBeGreaterThanOrEqual(S - 1e-9);
    for (const [, y] of t) expect(Math.abs(y - 10)).toBeLessThan(4);
  });

  it('leaves room for the trees already there and keeps off what stands on the lot', () => {
    const was = [[150, 100]],
      house = rect(0, 0, 100, 200),
      t = grove(rect(0, 0, 300, 200), { spacing: S, sizes, taken: was, out: [house] });
    for (const p of t) {
      expect(Math.hypot(p[0] - 150, p[1] - 100)).toBeGreaterThanOrEqual(S - 1e-9);
      expect(inside(house, p)).toBe(false);
    }
  });

  it('gives each tree a size from the list, the same every time', () => {
    const a = grove(rect(0, 0, 300, 200), { spacing: S, sizes }),
      b = grove(rect(0, 0, 300, 200), { spacing: S, sizes });
    expect(a).toEqual(b);
    for (const [, , z, r, h] of a) {
      expect(z).toBe(0);
      expect(sizes).toContainEqual([r, h]);
    }
  });

  it('takes its spacing and sizes from the trees in the main park of the Blender design', () => {
    const park = [pairs(data.lots.find((l) => l.main).p)],
      { spacing, sizes: s } = parkTrees(trees, park);
    expect(spacing).toBeCloseTo(42.7, 0); // 36.7 as drawn, before the park was stretched to its lot
    expect(s).toHaveLength(21);
    for (const [r, h] of s) expect(h).toBeGreaterThan(r);
  });
});

import { describe, expect, it } from 'vitest';
import { growth, SHAPES } from '../../src/look/growth.js';
import { data } from './helpers.js';

const trees = Array.from({ length: data.trees.length / 5 }, (_, i) => data.trees.slice(i * 5, i * 5 + 5).map((v, k) => (k > 2 ? v / 10 : v))),
  all = trees.map(growth),
  spread = (f) => {
    const v = all.map(f).sort((a, b) => a - b);
    return v[Math.floor(v.length * 0.95)] / v[Math.floor(v.length * 0.05)];
  };

describe('how a tree has grown', () => {
  it('is the same every time, and does not change when another tree goes', () => {
    expect(trees.map(growth)).toEqual(all);
    expect(growth(trees[40])).toEqual(all[40]);
  });

  it('comes in every shape, none of them rare', () => {
    for (let k = 0; k < SHAPES.length; k++) expect(all.filter((g) => g.kind === k).length / all.length).toBeGreaterThan(0.12);
  });

  it('is not the same as the next one', () => {
    expect(spread((g) => g.tall / 27)).toBeGreaterThan(1);
    const against = all.map((g, i) => g.tall / trees[i][4]);
    expect(Math.min(...against)).toBeLessThan(0.9);
    expect(Math.max(...against)).toBeGreaterThan(1.05);
    expect(new Set(all.map((g) => g.green.map((v) => v.toFixed(2)).join())).size).toBeGreaterThan(200);
  });

  it('stays close to the size that is drawn, so it fits between the buildings', () => {
    all.forEach((g, i) => {
      const [, , , r, t] = trees[i];
      expect(g.tall / t).toBeGreaterThan(0.8);
      expect(g.tall / t).toBeLessThan(1.15);
      expect(g.wide / r).toBeLessThan(1.06);
      expect(g.wide / r).toBeGreaterThan(0.6);
    });
  });

  it('leaves room to walk under it', () => {
    // from the ground to the lowest leaves
    const free = all.map((g) => g.mid - g.half);
    expect(Math.min(...free)).toBeGreaterThan(6.5);
  });

  it('leans a little, and most of them hardly', () => {
    const deg = all.map((g) => (Math.atan(Math.hypot(...g.lean)) * 180) / Math.PI).sort((a, b) => a - b);
    expect(deg[deg.length - 1]).toBeLessThan(6);
    expect(deg[Math.floor(deg.length * 0.95)]).toBeGreaterThan(2);
    expect(deg[deg.length >> 1]).toBeLessThan(2.5);
  });
});

import { describe, expect, it } from 'vitest';
import { between, boxIn, crossLine, cutBy, inset, isBox, sizeText, snapMove } from '../../src/layout/shape.js';
import { common, minus, overlap, polyArea } from '../../src/layout/clip.js';

const rect = (x0, y0, x1, y1) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]];
const area = (polys) => polys.reduce((a, p) => a + polyArea(p), 0);
const L = [[[[0, 0], [200, 0], [200, 60], [80, 60], [80, 200], [0, 200]]]]; // an L, 60 ft wide below and 80 ft up the side
const U = [[[[0, 0], [300, 0], [300, 200], [220, 200], [220, 60], [80, 60], [80, 200], [0, 200]]]];

describe('cutting a shape with a line', () => {
  it('gives the two sides, with nothing lost', () => {
    const [a, b] = cutBy([rect(0, 0, 200, 100)], [[50, -10], [50, 110]]);
    expect([area(a), area(b)].sort((x, y) => x - y)).toEqual([5000, 15000]);
    expect(overlap(a, b)).toBeLessThan(1);
  });

  it('runs a short line on to both edges', () => {
    const parts = cutBy([rect(0, 0, 200, 100)], [[120, 40], [120, 60]]);
    expect(parts.map(area).sort((x, y) => x - y)).toEqual([8000, 12000]);
  });

  it('cuts at a slant', () => {
    const parts = cutBy([rect(0, 0, 100, 100)], [[0, 0], [100, 100]]);
    expect(parts.map((p) => Math.round(area(p)))).toEqual([5000, 5000]);
  });

  it('cuts one wing off an L where the wings meet', () => {
    const parts = cutBy(L, [[80, -5], [80, 65]]);
    expect(parts.map(area).sort((x, y) => x - y)).toEqual([120 * 60, 80 * 200]);
  });

  it('cuts only the wing the line is drawn across, not the other one in its way', () => {
    const parts = cutBy(U, [[-10, 130], [90, 130]]);
    expect(parts).toHaveLength(2);
    expect(parts.map(area).sort((x, y) => x - y)).toEqual([80 * 70, area(U) - 80 * 70]);
    // all the way across both, it takes both tops off
    expect(cutBy(U, [[-10, 130], [310, 130]])).toHaveLength(3);
  });

  it('does nothing when the line misses, or is only a tap', () => {
    expect(cutBy(L, [[300, 0], [300, 50]])).toBe(null);
    expect(cutBy(L, [[20, 20], [20, 20]])).toBe(null);
  });
});

describe('a straight box in an odd lot', () => {
  it('is the lot itself when the lot is a rectangle', () => {
    const b = boxIn([rect(10, 20, 110, 80)]);
    expect(area([b])).toBeCloseTo(6000, -1);
    expect(isBox([b])).toBe(true);
  });

  it('stays inside a triangle and takes about half of it, the most that fits', () => {
    const t = [[[[0, 0], [200, 0], [0, 100]]]],
      b = boxIn(t);
    expect(overlap([b], t)).toBeCloseTo(polyArea(b), -1);
    expect(polyArea(b) / area(t)).toBeGreaterThan(0.46);
    expect(polyArea(b) / area(t)).toBeLessThanOrEqual(0.505);
  });

  it('stays out of the notch of an L', () => {
    const b = boxIn(L);
    expect(polyArea(b)).toBeCloseTo(80 * 200, -2);
    expect(area(minus([b], L, true))).toBeLessThan(1);
  });

  it('turns with a lot that is turned', () => {
    const a = 0.5,
      t = ([x, y]) => [Math.round((x * Math.cos(a) - y * Math.sin(a)) * 10) / 10, Math.round((x * Math.sin(a) + y * Math.cos(a)) * 10) / 10],
      lot = [rect(0, 0, 150, 60).map((r) => r.map(t))];
    expect(polyArea(boxIn(lot))).toBeGreaterThan(0.95 * 9000);
  });
});

describe('what is between two neighbors', () => {
  it('is the gap, when they face each other across an alley', () => {
    const g = between([rect(0, 0, 100, 100)], [rect(112, 20, 200, 90)]);
    expect(area(minus(g, [rect(0, 0, 100, 100), rect(112, 20, 200, 90)], true))).toBeCloseTo(12 * 70, -1);
  });

  it('is nothing to fill when they touch', () => {
    const a = rect(0, 0, 100, 100),
      b = rect(100, 0, 160, 100),
      g = between([a], [b]);
    expect(g).not.toBe(null);
    expect(area(minus(g, [a, b], true))).toBeLessThan(1);
  });

  it('does not reach across a street, or around a corner', () => {
    expect(between([rect(0, 0, 100, 100)], [rect(126, 0, 200, 100)])).toBe(null);
    expect(between([rect(0, 0, 100, 100)], [rect(104, 96, 200, 200)])).toBe(null);
  });
});

describe('a lot drawn as a tile', () => {
  it('is a little smaller all around', () => {
    expect(area(inset(rect(0, 0, 100, 60), 2))).toBeCloseTo(96 * 56, 0);
    const tri = [[[0, 0], [200, 0], [0, 100]]],
      t = inset(tri, 2);
    expect(area(common(t, [tri]))).toBeCloseTo(area(t), 0);
    expect(area(t)).toBeGreaterThan(8800);
  });

  it('is left as it is when it is too thin to shrink', () => {
    expect(area(inset(rect(0, 0, 100, 3), 2))).toBeCloseTo(300, 0);
  });
});

describe('a cut where something is tapped', () => {
  it('goes straight across the shorter way', () => {
    const row = [rect(0, 0, 300, 80)];
    expect(cutBy(row, crossLine(row, [100, 40])).map(area).sort((x, y) => x - y)).toEqual([8000, 16000]);
  });

  it('goes to the notch when it is close to one', () => {
    expect(cutBy(L, crossLine(L, [86, 30])).map(area).sort((x, y) => x - y)).toEqual([120 * 60, 80 * 200]);
    expect(cutBy(L, crossLine(L, [140, 30])).map((p) => Math.round(area(p))).sort((x, y) => x - y)).toEqual([60 * 60, area(L) - 3600]);
  });

  it('runs along the walls that make up most of the shape, not square to one slanted side', () => {
    // the parking lot west of Merrick Ave. A part of its west side runs along the church, on a slant
    const lot = [[[[-319.7, 968.5], [-319.7, 990.6], [-251.1, 990.9], [-250.6, 1099.4], [-319.8, 1099.6], [-319.8, 1223], [-172.2, 1223], [-172.2, 800.8], [-212.8, 800.8], [-212.8, 811.6], [-263.5, 811.6], [-263.5, 898.1], [-348.8, 898.1]]]];
    for (const y of [927, 940, 1117, 1160]) {
      const [a, b] = crossLine(lot, [-222, y]);
      expect(Math.abs(a[1] - b[1]), `at ${y}`).toBeLessThan(1);
      expect(Math.abs(a[0] - b[0]), `at ${y}`).toBeGreaterThan(140);
    }
    // a building that stands on a slant is still cut square to its own walls
    const [a, b] = crossLine([[[[0, 0], [200, 100], [150, 200], [-50, 100]]]], [75, 100]);
    expect(Math.abs((b[0] - a[0]) * 200 + (b[1] - a[1]) * 100) / Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.hypot(200, 100)).toBeLessThan(0.02);
  });

  it('is nothing off the shape', () => {
    expect(crossLine(L, [150, 150])).toBe(null);
  });
});

describe('a box that is moved', () => {
  const near = [rect(0, 0, 100, 100), rect(200, 0, 300, 100)];
  it('lines up with an edge that is close, each way on its own', () => {
    expect(snapMove([rect(104, 3, 150, 60)], [near], [0, 0])).toEqual([-4, -3]);
    expect(snapMove([rect(130, 30, 170, 60)], [near], [0, 0])).toEqual([0, 0]);
    expect(snapMove([rect(104, 30, 150, 60)], [near], [45, 0])).toEqual([50, 0]);
    // the street edge comes first, also when something else is closer
    expect(snapMove([rect(104, 30, 150, 60)], [[rect(0, 0, 97, 100)], near], [0, 0])).toEqual([-7, 0]);
  });
});

describe('a size in words', () => {
  it('gives the width and the depth, and says when the shape is not full', () => {
    expect(sizeText([rect(0, 0, 60, 100)])).toBe('60 by 100 ft');
    expect(sizeText(L)).toBe('Up to 200 by 200 ft');
  });
});

import { describe, expect, it } from 'vitest';
import { frontOf, headUp } from '../../src/view/front.js';

const box = (x0, y0, x1, y1) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]],
  // a street along the south side of a building, 70 ft wide with its sidewalks
  street = ([, y]) => (y < 0 && y > -70 ? 0.8 : null),
  home = [box(0, 5, 60, 60)];

describe('where one stands to see a building from the street', () => {
  it('is across the street, in front of its wall, looking at it', () => {
    const f = frontOf(home, 72, { footing: street });
    expect(f.at[1]).toBeLessThan(-50);
    expect(f.at[0]).toBeGreaterThan(-20);
    expect(f.at[0]).toBeLessThan(80);
    expect(f.to[1]).toBeCloseTo(5, 5);
  });

  it('is further along a street that is too narrow to see all of it from straight in front', () => {
    const narrow = ([, y]) => (y < 0 && y > -45 ? 0.8 : null),
      f = frontOf([box(0, 5, 100, 60)], 49, { footing: narrow });
    expect(Math.hypot(f.at[0] - f.to[0], f.at[1] - f.to[1])).toBeGreaterThan(75);
    // but not so far along that the wall is hardly seen
    expect(Math.abs(f.at[1] - f.to[1])).toBeGreaterThan(35);
  });

  it('is not behind another building, and is where fewer trees are in the way', () => {
    const wall = box(-300, -40, 300, -38);
    expect(frontOf(home, 72, { footing: street, blocks: [wall] }).at[1]).toBeGreaterThan(-38);
    const tree = [30, -20, 0, 14, 40],
      f = frontOf(home, 72, { footing: street, trees: [tree] }),
      [dx, dy] = [f.to[0] - f.at[0], f.to[1] - f.at[1]],
      t = ((tree[0] - f.at[0]) * dx + (tree[1] - f.at[1]) * dy) / (dx * dx + dy * dy);
    expect(Math.hypot(f.at[0] + t * dx - tree[0], f.at[1] + t * dy - tree[1])).toBeGreaterThan(10);
  });

  it('is where a neighbor hides no part of the wall, if there is such a place', () => {
    // the neighbor on the left stands closer to the street
    const b = box(-100, -25, -2, 60),
      f = frontOf([box(0, 5, 100, 60)], 49, { footing: ([, y]) => (y < -25 && y > -50 ? 0.8 : null), blocks: [b] }),
      // where the line to the left end of the wall passes the side of the neighbor
      x = f.at[0] + ((2 - f.at[0]) * (-25 - f.at[1])) / (5 - f.at[1]);
    expect(x).toBeGreaterThan(-2);
  });

  it('is on a sidewalk rather than among the cars', () => {
    const lanes = ([, y]) => (y < 0 && y > -75 ? (y < -12 && y > -58 ? 0.3 : 0.8) : null);
    for (const H of [36, 48, 72]) expect(lanes(frontOf(home, H, { footing: lanes }).at), `${H} ft`).toBe(0.8);
  });

  it('is nowhere when no street can be seen from it', () => {
    expect(frontOf(home, 72, { footing: () => null })).toBe(null);
  });
});

describe('how far the head goes up', () => {
  const FOV = 32, // the lens on the street
    at = (h, d) => (Math.atan2(h - 5.5, d) * 180) / Math.PI,
    view = (h, d) => {
      const up = headUp(at(h, d), at(0, d), FOV);
      return [up - FOV / 2, up + FOV / 2];
    };

  it('is until the roof shows with some sky, where all of it fits', () => {
    expect(headUp(at(12, 80), at(0, 80), FOV)).toBe(0);
    const [low, high] = view(36, 100);
    expect(high).toBeGreaterThan(at(36, 100) + 2);
    expect(low).toBeLessThan(at(0, 100));
  });

  it('gives up as much of the sidewalk as of the roof where it does not fit', () => {
    const [low, high] = view(49, 78); // four floors
    expect(low).toBeLessThan(at(4, 78));
    expect(high).toBeGreaterThan(at(45, 78));
    const [l, h] = view(72, 60);
    expect(at(72, 60) - h).toBeCloseTo(l - at(0, 60), 6);
  });
});

import { describe, expect, it } from 'vitest';
import { frontOf } from '../../src/view/front.js';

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

  it('is not behind another building, and is where fewer trees are in the way', () => {
    const wall = box(-300, -40, 300, -38);
    expect(frontOf(home, 72, { footing: street, blocks: [wall] }).at[1]).toBeGreaterThan(-38);
    const tree = [30, -20, 0, 14, 40],
      f = frontOf(home, 72, { footing: street, trees: [tree] }),
      [dx, dy] = [f.to[0] - f.at[0], f.to[1] - f.at[1]],
      t = ((tree[0] - f.at[0]) * dx + (tree[1] - f.at[1]) * dy) / (dx * dx + dy * dy);
    expect(Math.hypot(f.at[0] + t * dx - tree[0], f.at[1] + t * dy - tree[1])).toBeGreaterThan(10);
  });

  it('is on a sidewalk rather than among the cars', () => {
    const lanes = ([, y]) => (y < 0 && y > -75 ? (y < -12 && y > -58 ? 0.3 : 0.8) : null);
    for (const H of [36, 48, 72]) expect(lanes(frontOf(home, H, { footing: lanes }).at), `${H} ft`).toBe(0.8);
  });

  it('is nowhere when no street can be seen from it', () => {
    expect(frontOf(home, 72, { footing: () => null })).toBe(null);
  });
});

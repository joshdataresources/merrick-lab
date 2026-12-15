import { describe, expect, it } from 'vitest';
import data from '../../src/data/design.json';
import { readDesign } from '../../src/layout/design.js';

const plan = readDesign(data);

describe('the design from the Blender model', () => {
  it('has the buildings, the three parking decks and the seven surface lots, and no rings', () => {
    expect(plan.filter((b) => !b.deck && !b.lot)).toHaveLength(97);
    expect(plan.filter((b) => b.lot)).toHaveLength(7);
    expect(plan.filter((b) => b.deck).map((b) => b.name)).toEqual(['Two-level parking deck', 'Parking deck with homes', 'Long garage']);
    for (const b of data.buildings) expect(b, b.n).not.toHaveProperty('ring');
  });

  it('stacks floors with no gaps and nothing above the building height', () => {
    for (const b of plan.filter((p) => !p.lot)) {
      expect(Math.min(...b.layers.map((l) => l.y0)), b.name).toBe(0);
      expect(Math.max(...b.layers.map((l) => l.y1)), b.name).toBeCloseTo(b.H, 5);
      for (const l of b.layers) {
        expect(l.y1, b.name).toBeGreaterThan(l.y0);
        if (l.y0 > 0) expect(b.layers.some((m) => Math.abs(m.y1 - l.y0) < 0.5), `${b.name} at ${l.y0}`).toBe(true);
      }
    }
  });

  it('keeps the heights in the model', () => {
    const tallest = plan.reduce((a, b) => (b.H > a.H ? b : a));
    expect([tallest.name, tallest.H, tallest.floors]).toEqual(['T-5', 128.2, 11]);
    expect(plan.find((b) => b.name === 'Park West, lot 1').floors).toBe(8);
  });
});

describe('the design streets', () => {
  // even-odd test of a point against one polygon with holes, in the design's axes
  const inside = (poly, [x, y]) =>
    poly.reduce((odd, r) => {
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        const [x0, y0, x1, y1] = [r[i], r[i + 1], r[j], r[j + 1]].map((v) => v / 10);
        if (y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) odd = !odd;
      }
      return odd;
    }, false);
  const onRoad = (p) => data.land.road.some((poly) => inside(poly, p));

  it('has the main roads, the streets between the houses, and the road paint', () => {
    expect(onRoad([1000, -490]), 'Sunrise Hwy').toBe(true);
    expect(onRoad([-23, 560]), 'Merrick Ave').toBe(true);
    expect(onRoad([-600, 1243]), 'the street between the townhome rows').toBe(true);
    expect(onRoad([-1200, 155]), 'a neighborhood street').toBe(true);
    expect(onRoad([-1200, 300]), 'a back yard').toBe(false);
    expect(data.paint.white.length).toBeGreaterThan(100);
    expect(data.paint.yellow.length).toBeGreaterThan(50);
  });

  it('leaves no tree standing in a street between the houses', () => {
    let n = 0;
    for (let i = 0; i < data.trees.length; i += 5) {
      const [x, y] = data.trees.slice(i, i + 2);
      if (x < -760 && y > 0 && onRoad([x, y])) n++;
    }
    expect(n).toBe(0);
  });
});

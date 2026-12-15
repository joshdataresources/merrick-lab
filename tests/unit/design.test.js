import { describe, expect, it } from 'vitest';
import data from '../../src/data/design.json';
import { checkBuilding, checkDesign, readDesign } from '../../src/layout/design.js';
import { fresh } from '../../src/state.js';

const plan = readDesign(data);
const tower = (tops, ring = 1) => ({ ring, H: tops[tops.length - 1], layers: tops.map((y1, i) => ({ y0: i ? tops[i - 1] : 0, y1, polys: [], roof: i === tops.length - 1 })) });

describe('the design from the Blender model', () => {
  it('has every building inside the 10 minute walk, so every ring has rules', () => {
    expect(plan.filter((b) => !b.deck)).toHaveLength(97);
    expect(plan.filter((b) => b.deck).map((b) => b.name)).toEqual(['Two-level parking deck', 'Parking deck with homes', 'Long garage']);
    for (const b of plan) expect([1, 2]).toContain(b.ring);
    for (const b of plan) expect(b.min <= 5 ? 1 : 2, b.name).toBe(b.ring);
  });

  it('stacks floors with no gaps and nothing above the building height', () => {
    for (const b of plan) {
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

describe('the height check', () => {
  const S = { ...fresh(), cap: [65, 45], pts: [4, 2] };

  it('judges each floor by its top', () => {
    const b = checkBuilding(S, tower([15, 65, 65.1, 105, 105.1]));
    expect(b.layers.map((l) => l.kind)).toEqual(['g0', 'g0', 'pts', 'pts', 'over']);
    expect([b.verdict, b.limit]).toEqual(['over', 105]);
  });

  it('uses each ring its own cap and counts the points floors needed', () => {
    expect(checkBuilding(S, tower([45], 2)).verdict).toBe('fits');
    const b = checkBuilding(S, tower([45, 55.5], 2));
    expect([b.verdict, b.needs]).toEqual(['points', 2]);
  });

  it('closes a floor where the color changes, and leaves the record it was given alone', () => {
    const given = tower([60, 70, 80]);
    expect(checkBuilding(S, given).layers.map((l) => l.roof)).toEqual([true, false, true]);
    expect(given.layers.map((l) => l.roof)).toEqual([false, false, true]);
  });

  it('keeps the parking deck color whatever the cap', () => {
    const low = { ...S, cap: [25, 25], pts: [0, 0] };
    for (const b of checkDesign(low, plan)) if (b.deck) expect(new Set(b.layers.map((l) => l.kind))).toEqual(new Set(['deck']));
  });

  it('fits everything once the caps are high enough', () => {
    for (const b of checkDesign({ ...S, cap: [130, 130] }, plan)) expect(b.verdict).toBe('fits');
  });
});

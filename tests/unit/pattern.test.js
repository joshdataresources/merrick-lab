// The one small pattern that the surfaces of the map read their texture from.
import { describe, expect, it } from 'vitest';
import { TOWN } from '../../src/look/palette.js';
import { KIND, pattern, SIDE } from '../../src/look/pattern.js';

const p = pattern(),
  at = (x, y, k) => p[(((y + SIDE) % SIDE) * SIDE + ((x + SIDE) % SIDE)) * 4 + k],
  NAMES = ['clouds', 'specks', 'slabs', 'bond'];

describe('the pattern for the surfaces of the map', () => {
  it('is even on the whole, so a surface is as bright from far away as it was plain', () => {
    NAMES.forEach((name, k) => {
      let sum = 0;
      for (let i = k; i < p.length; i += 4) sum += p[i];
      expect(Math.abs(sum / (SIDE * SIDE) - 127.5), name).toBeLessThan(1.5);
    });
  });
  it('shows something in each of its four parts', () => {
    NAMES.forEach((name, k) => {
      let sum = 0;
      for (let i = k; i < p.length; i += 4) sum += (p[i] - 127.5) ** 2;
      expect(Math.sqrt(sum / (SIDE * SIDE)), name).toBeGreaterThan(12);
    });
  });
  it('has specks on half of a surface, and leaves the other half plain', () => {
    let plain = 0;
    for (let i = 1; i < p.length; i += 4) plain += Math.abs(p[i] - 127.5) < 4;
    expect(plain / (SIDE * SIDE)).toBeGreaterThan(0.42);
    expect(plain / (SIDE * SIDE)).toBeLessThan(0.58);
  });
  it('is on every surface but glass, water and thin rails', () => {
    const plain = /(pane|lit|smoke|seam|rail)$/;
    for (const n of [...Object.keys(TOWN.decks), ...Object.keys(TOWN.civic), 'grass', 'road', 'paving', 'deck', 'side', 'house', 'roof', 'now', 'trunk', 'crown', 'crown-b', 'crown-c', 'rail3d', 'paint-white']) expect(!!KIND[n], n).toBe(!plain.test(n));
  });
  it('repeats without a seam', () => {
    // the clouds change slowly, so from one side to the other they do not jump more than anywhere else
    const steps = (f) => Array.from({ length: SIDE }, (_, i) => f(i)),
      inside = Math.max(...steps((i) => Math.abs(at(200, i, 0) - at(201, i, 0)))),
      seam = Math.max(...steps((i) => Math.abs(at(SIDE - 1, i, 0) - at(0, i, 0))), ...steps((i) => Math.abs(at(i, SIDE - 1, 0) - at(i, 0, 0))));
    expect(seam).toBeLessThanOrEqual(inside + 6);
  });
  it('is the same each time', () => {
    expect(Buffer.from(pattern()).equals(Buffer.from(p))).toBe(true);
  });
});

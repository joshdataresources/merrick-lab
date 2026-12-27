// Triangles that share their corners.
import { describe, expect, it } from 'vitest';

globalThis.window ??= {}; // three.js is put there for the app
const { default: THREE } = await import('../../src/three-global.js'),
  { shared } = await import('../../src/scene/shared.js');

describe('a shape whose triangles share their corners', () => {
  const ball = new THREE.IcosahedronGeometry(1, 1).attributes.position,
    at = Array.from(ball.array),
    g = shared({ position: [3, at], color: [1, at.filter((_, i) => i % 3 === 0)] });
  it('has the same triangles, corner for corner', () => {
    const { position, color } = g.attributes;
    expect(g.index.count).toBe(ball.count);
    g.index.array.forEach((v, i) => {
      for (const k of [0, 1, 2]) expect(position.array[v * 3 + k]).toBeCloseTo(at[i * 3 + k], 4);
      expect(color.array[v]).toBeCloseTo(at[i * 3], 4);
    });
  });
  it('has every corner once', () => expect(g.attributes.position.count).toBe(42));
});

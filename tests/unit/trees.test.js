import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

vi.mock('../../src/three-global.js', () => ({ default: THREE }));
vi.mock('../../src/scene/materials.js', () => {
  const colors = () => Object.fromEntries(['crown', 'crown-b', 'crown-c', 'trunk'].map((k) => [k, new THREE.Color(k === 'trunk' ? 0x7a5a40 : 0x55aa44)]));
  return { C: colors(), DAY: colors(), follow: (m) => m };
});
vi.mock('../../src/scene/grain.js', () => ({ textured: (m) => m }));
const { finer, mapTrees } = await import('../../src/scene/trees.js');

const row = (n) => Array.from({ length: n }, (_, i) => [i * 30, 0, 0, 14, 32]);
const crowns = (g) => g.children.filter((m) => m.userData.skins);
const corners = (g) => crowns(g).map((m) => m.geometry.attributes.position.count);
const size = (m) => {
  m.geometry.computeBoundingBox();
  return m.geometry.boundingBox;
};

describe('the trees on the map', () => {
  it('have a crown in three shapes, and one trunk each', () => {
    const g = mapTrees(row(30));
    expect(crowns(g).length).toBe(3);
    expect(crowns(g).reduce((a, m) => a + m.count, 0)).toBe(30);
    expect(g.children.find((m) => !m.userData.skins).count).toBe(30);
  });
  it('have fewer corners from far out, and all of them again close by', () => {
    const g = mapTrees(row(30)),
      near = corners(g);
    expect(finer(g, 0.2)).toBe(true); // so the shadows are drawn again
    expect(finer(g, 0.3)).toBe(false);
    corners(g).forEach((n, i) => expect(n).toBeLessThan(near[i] / 2));
    finer(g, 0.61); // as the map opens
    expect(corners(g)).toEqual(near);
  });
  it('are as wide and as high in both', () => {
    const g = mapTrees(row(3));
    for (const scale of [0.2, 2]) {
      finer(g, scale);
      for (const m of crowns(g)) {
        const b = size(m);
        expect(b.max.y).toBeCloseTo(1, 5);
        expect(b.min.y).toBeCloseTo(-1, 5);
        expect(Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z)).toBeCloseTo(1, 5);
      }
    }
  });
  it('are smooth: every corner is shared by the triangles around it', () => {
    for (const m of crowns(mapTrees(row(3)))) expect(m.geometry.index.count / m.geometry.attributes.position.count).toBeGreaterThan(5);
  });
});

// The trees on the map: round ones, birches, firs and umbrella pines, like in the user's pictures (2027-01-02).
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

vi.mock('../../src/three-global.js', () => ({ default: THREE }));
vi.mock('../../src/scene/materials.js', () => {
  const colors = () => Object.fromEntries(['crown', 'crown-b', 'crown-c', 'trunk'].map((k) => [k, new THREE.Color(k === 'trunk' ? 0x7a5a40 : 0x55aa44)]));
  return { C: colors(), DAY: colors(), follow: (m) => m };
});
vi.mock('../../src/scene/grain.js', () => ({ textured: (m) => m }));
const { finer, mapTrees } = await import('../../src/scene/trees.js');
const { kindOf, SHARE } = await import('../../src/scene/species.js');

const row = (n) => Array.from({ length: n }, (_, i) => [i * 30, (i % 7) * 11, 0, 14, 32]);
const count = (m) => (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
const size = (m) => {
  m.geometry.computeBoundingBox();
  return m.geometry.boundingBox;
};

describe('the trees on the map', () => {
  it('are of every kind, and each one is drawn once', () => {
    const g = mapTrees(row(200));
    expect(g.children.length).toBe(Object.keys(SHARE).length);
    expect(g.children.reduce((a, m) => a + m.count, 0)).toBe(200);
    expect(Object.values(SHARE).reduce((a, n) => a + n, 0)).toBe(100);
  });
  it('are only round ones along a street', () => {
    const g = mapTrees(row(200), { calm: () => true });
    expect(g.children.length).toBe(2);
    for (const t of row(200)) expect(['maple', 'oak']).toContain(kindOf(t, true));
  });
  it('stay what they are when others go, as it comes from where they stand', () => {
    const list = row(60),
      was = list.map((t) => kindOf(t));
    expect(list.slice(20).map((t) => kindOf([...t]))).toEqual(was.slice(20));
  });
  it('have fewer corners from far out, and all of them again close by', () => {
    const g = mapTrees(row(200)),
      near = g.children.map(count);
    expect(finer(g, 0.2)).toBe(true); // so the shadows are drawn again
    expect(finer(g, 0.3)).toBe(false);
    g.children.forEach((m, i) => expect(count(m)).toBeLessThan(near[i] * 0.6));
    expect(finer(g, 0.61)).toBe(false); // as the map opens
    finer(g, 1); // one click closer
    expect(g.children.map(count)).toEqual(near);
    // thousands of them, or ones past the board, are never the fine ones
    expect(mapTrees(row(200), { detail: 0 }).children.every((m) => !m.userData.skins && count(m) < 200)).toBe(true);
  });
  it('stand on the ground, and are about as wide and as high as the design says', () => {
    const g = mapTrees(row(200));
    for (const scale of [0.2, 2]) {
      finer(g, scale);
      for (const m of g.children) {
        const b = size(m);
        expect(b.min.y).toBeCloseTo(0, 5);
        expect(b.max.y).toBeGreaterThan(1);
        expect(b.max.y).toBeLessThan(1.25);
        const wide = Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z);
        expect(wide).toBeGreaterThan(0.75);
        expect(wide).toBeLessThan(1.1);
      }
    }
  });
  it('have their sides facing out, and a color at every corner', () => {
    for (const m of mapTrees(row(200)).children) {
      const { position: p, normal: n, color: c } = m.geometry.attributes,
        ix = m.geometry.index.array,
        v = [0, 1, 2].map(() => new THREE.Vector3()),
        up = new THREE.Vector3();
      let wrong = 0;
      for (let i = 0; i < ix.length; i += 3) {
        v.forEach((q, k) => q.fromBufferAttribute(p, ix[i + k]));
        const face = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0]));
        if (face.length() < 1e-9) continue;
        up.fromBufferAttribute(n, ix[i]);
        if (face.normalize().dot(up) < -0.1) wrong++;
      }
      expect(wrong / (ix.length / 3)).toBeLessThan(0.01);
      expect(c.count).toBe(p.count);
      expect([...n.array].every(Number.isFinite)).toBe(true);
    }
  });
});

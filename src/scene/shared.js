// Pure: a shape whose triangles share their corners.
import THREE from '../three-global.js';

/**
 * The same shape with each corner in it once. attributes: { name: [so many numbers for a corner, all of them] }, three corners for
 * each triangle. The graphics card then works out a corner once and not for every triangle it is in, and the picture is the same.
 */
export function shared(attributes) {
  const list = Object.entries(attributes),
    count = attributes.position[1].length / 3,
    seen = new Map(),
    index = [],
    out = list.map(() => []);
  for (let i = 0; i < count; i++) {
    const key = list.map(([, [n, v]]) => v.slice(i * n, i * n + n).map((x) => Math.round(x * 1e4)).join()).join('|');
    if (!seen.has(key)) {
      seen.set(key, seen.size);
      list.forEach(([, [n, v]], k) => out[k].push(...v.slice(i * n, i * n + n)));
    }
    index.push(seen.get(key));
  }
  const g = new THREE.BufferGeometry();
  list.forEach(([name, [n]], k) => g.setAttribute(name, new THREE.Float32BufferAttribute(out[k], n)));
  g.setIndex(index);
  return g;
}

// Trees for the view from above: a soft crown of a few rounded puffs, darker under, on a short trunk. Lighter than the trees of
// the Render look, which are made of leaves, and the same size.
import THREE from '../three-global.js';
import { C, DAY, follow } from './materials.js';

const dice = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
/** The shapes a crown can have: how many puffs around the middle, how far out they sit, how big they are and how pointed the top is. */
const KINDS = [
  { ring: 4, out: 0.5, puff: 0.54, top: 0.5, seed: 11 }, // round, like a maple
  { ring: 3, out: 0.36, puff: 0.54, top: 0.68, seed: 29 }, // taller, like a linden
  { ring: 5, out: 0.58, puff: 0.47, top: 0.36, seed: 47 }, // wide, like an oak
];

/** One crown that fills a ball of radius 1. few: fewer puffs, for a view with thousands of trees. */
function crown({ ring, out, puff, top, seed }, few) {
  const r = dice(seed),
    n = few ? 2 : ring,
    balls = [[0, -0.05, 0, few ? 0.8 : 0.68], ...Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283 + r() * 0.7; return [Math.cos(a) * out, -0.24 + r() * 0.3, Math.sin(a) * out, puff * (0.88 + 0.24 * r())]; }), [0.1 * (r() - 0.5), top, 0.1 * (r() - 0.5), puff * 0.92]],
    p = [],
    nn = [],
    col = [],
    v = new THREE.Vector3();
  for (const [x, y, z, s] of balls) {
    const g = new THREE.IcosahedronGeometry(1, 1),
      at = g.attributes.position;
    const wob = [r() * 9, r() * 9, r() * 9],
      shade = 0.94 + 0.12 * r();
    for (let i = 0; i < at.count; i += 3) {
      const tri = [0, 1, 2].map((k) => {
        v.fromBufferAttribute(at, i + k).normalize();
        const d = [v.x, v.y, v.z],
          // a little uneven, so it is a puff and not a ball
          l = s * (1 + 0.07 * Math.sin(d[0] * 5 + wob[0]) * Math.sin(d[1] * 6 + wob[1]) + 0.05 * Math.sin(d[2] * 9 + wob[2]));
        return { q: [x + d[0] * l, y + d[1] * l * 0.94, z + d[2] * l], d };
      });
      // what is inside another puff never shows
      if (tri.every(({ q }) => balls.some(([a, b, c, t]) => (a !== x || b !== y || c !== z) && Math.hypot(q[0] - a, (q[1] - b) / 0.94, q[2] - c) < t * 0.86))) continue;
      for (const { q, d } of tri) {
        p.push(...q);
        // lit partly as one crown, partly as its own puff
        v.set(d[0] * 0.65 + q[0] * 0.5, d[1] * 0.65 + q[1] * 0.5 + 0.12, d[2] * 0.65 + q[2] * 0.5).normalize();
        nn.push(v.x, v.y, v.z);
        const c = shade * (0.68 + 0.42 * Math.min(1, Math.max(0, (q[1] + 0.8) / 1.6)));
        col.push(c, c, c * 0.96);
      }
    }
  }
  // it fits the crown that the model has
  const wide = Math.max(...p.filter((_, i) => i % 3 !== 1).map(Math.abs)),
    ys = p.filter((_, i) => i % 3 === 1),
    [lo, hi] = [Math.min(...ys), Math.max(...ys)];
  for (let i = 0; i < p.length; i += 3) ((p[i] /= wide), (p[i + 1] = ((p[i + 1] - lo) / (hi - lo)) * 2 - 1), (p[i + 2] /= wide));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

const shapes = {};
/** Each tree has its own green for the day. At night all of them get darker alike. */
const darker = (m) => m.color.setRGB(...['r', 'g', 'b'].map((k) => C.crown[k] / DAY.crown[k]));
/** Trees as [x, y, ground height, crown radius, height] in ft, in map axes. */
export function mapTrees(list) {
  const few = list.length > 2500,
    crowns = (shapes[few] = shapes[few] || KINDS.map((k) => crown(k, few))),
    G = new THREE.Group(),
    o = new THREE.Object3D(),
    tint = new THREE.Color(),
    greens = [DAY.crown, DAY['crown-b'], DAY['crown-c']],
    sets = crowns.map(() => []);
  list.forEach((t, i) => sets[(i * 7) % sets.length].push([...t, i]));
  sets.forEach((set, k) => {
    if (!set.length) return;
    const m = new THREE.InstancedMesh(crowns[k].clone(), follow(new THREE.MeshLambertMaterial({ vertexColors: true }), darker), set.length);
    set.forEach(([x, y, z, r, t, i], j) => {
      const a = (i * 0.618034) % 1,
        b = (i * 0.754877) % 1;
      // in the Rhino model a crown fills 0.38 to 1.02 of the height and 0.975 of the width
      o.position.set(x, z + t * 0.7, -y);
      o.rotation.set(0, i * 2.4, 0);
      o.scale.set(r * 0.975, t * 0.32, r * 0.975);
      o.updateMatrix();
      m.setMatrixAt(j, o.matrix);
      m.setColorAt(j, tint.copy(greens[Math.floor(a * 3)]).lerp(greens[Math.floor(b * 3)], 0.5).multiplyScalar(0.94 + 0.14 * b));
    });
    m.castShadow = m.receiveShadow = true;
    G.add(m);
  });
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.7, 1.15, 1, 6), follow(new THREE.MeshLambertMaterial(), (m) => m.color.copy(C.trunk)), list.length);
  o.rotation.set(0, 0, 0);
  list.forEach(([x, y, z, r, t], i) => {
    const w = r * 0.075;
    o.position.set(x, z + t * 0.26, -y);
    o.scale.set(w, t * 0.52, w);
    o.updateMatrix();
    trunks.setMatrixAt(i, o.matrix);
  });
  trunks.castShadow = trunks.receiveShadow = true;
  G.add(trunks);
  return G;
}

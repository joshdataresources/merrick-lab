// Trees for the view from above: a crown of rounded puffs, with bunches of leaves on them, dark where two puffs meet and under
// the tree, on a trunk that gets wider at the ground. Lighter to draw than the trees of the Render look, which are made of
// leaves, and the same size.
import THREE from '../three-global.js';
import { textured } from './grain.js';
import { C, DAY, follow } from './materials.js';
import { shared } from './shared.js';

const dice = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
/** The shapes a crown can have: how many puffs around the middle, how far out they sit, how big they are and how pointed the top is. */
const KINDS = [
  { ring: 5, out: 0.54, puff: 0.44, top: 0.52, seed: 11 }, // round, like a maple
  { ring: 4, out: 0.4, puff: 0.42, top: 0.72, seed: 29 }, // taller, like a linden
  { ring: 6, out: 0.62, puff: 0.4, top: 0.36, seed: 47 }, // wide, like an oak
];
const NOOK = 0.34; // how far from another puff it starts to get darker, where 1 is half as wide as the crown

/** One crown that fills a ball of radius 1. few: fewer puffs, for a view with thousands of trees. */
function crown({ ring, out, puff, top, seed }, few) {
  const r = dice(seed),
    n = few ? 2 : ring,
    puffs = (k, far, up, size, turn = 0) => Array.from({ length: k }, (_, i) => { const a = (i / k) * 6.283 + turn + r() * 0.7; return [Math.cos(a) * far, up + r() * 0.24, Math.sin(a) * far, size * (0.86 + 0.28 * r())]; }), // prettier-ignore
    balls = [
      [0, -0.05, 0, few ? 0.8 : 0.6],
      ...puffs(n, out, -0.34, few ? puff * 1.2 : puff),
      // a second row over the first, further in, that stands over its gaps
      ...(few ? [] : puffs(n - 2, out * 0.62, top * 0.42, puff * 0.86, 0.5)),
      [0.1 * (r() - 0.5), top, 0.1 * (r() - 0.5), puff * (few ? 1.1 : 0.84)],
    ],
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
        // lit as its own puff, and a little as one crown
        v.set(d[0] * 0.85 + q[0] * 0.3, d[1] * 0.85 + q[1] * 0.3 + 0.12, d[2] * 0.85 + q[2] * 0.3).normalize();
        nn.push(v.x, v.y, v.z);
        // darker under the crown, and where it goes in between two puffs
        const gap = Math.min(...balls.map(([a, b, c, t]) => (a === x && b === y && c === z ? 9 : Math.hypot(q[0] - a, (q[1] - b) / 0.94, q[2] - c) - t))),
          c = shade * (0.8 + 0.52 * Math.min(1, Math.max(0, (q[1] + 0.8) / 1.6))) * (0.66 + 0.34 * Math.min(1, Math.max(0, gap / NOOK)));
        col.push(c, c, c * 0.96);
      }
    }
  }
  // it fits the crown that the model has
  const wide = Math.max(...p.filter((_, i) => i % 3 !== 1).map(Math.abs)),
    ys = p.filter((_, i) => i % 3 === 1),
    [lo, hi] = [Math.min(...ys), Math.max(...ys)];
  for (let i = 0; i < p.length; i += 3) ((p[i] /= wide), (p[i + 1] = ((p[i + 1] - lo) / (hi - lo)) * 2 - 1), (p[i + 2] /= wide));
  return shared({ position: [3, p], normal: [3, nn], color: [3, col] });
}

/** A trunk 1 high and 1 wide in the middle, wider where it goes into the ground. */
const trunk = () => new THREE.LatheGeometry([[1.75, -0.5], [1.15, -0.4], [0.95, 0], [0.75, 0.5]].map((p) => new THREE.Vector2(...p)), 6); // prettier-ignore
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
    const m = new THREE.InstancedMesh(crowns[k].clone(), textured(follow(new THREE.MeshLambertMaterial({ vertexColors: true }), darker), 'crown'), set.length);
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
  const trunks = new THREE.InstancedMesh(trunk(), textured(follow(new THREE.MeshLambertMaterial(), (m) => m.color.copy(C.trunk)), 'trunk'), list.length);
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

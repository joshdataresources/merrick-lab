// Trees for the view from above. A round crown is made of many lumps under one smooth skin, with bunches of leaves on it, dark in
// the dips and under the tree. The other kinds are in species.js. Lighter to draw than the trees of the Render look, which are made
// of leaves, and the same size.
import THREE from '../three-global.js';
import { dice } from './dice.js';
import { textured } from './grain.js';
import { C, DAY, follow } from './materials.js';
import { shared } from './shared.js';
import { kindOf, MADE, own, round, SHARE } from './species.js';

/**
 * The shapes a crown can have: how many lumps in the low row and in the one above it, how far out they sit, how big they are and
 * how high the top is, where 1 is half as wide as the crown.
 */
const KINDS = [
  // one big round crown, with low lumps in it
  { balls: [[0, 0.02, 0, 0.7], [0.3, 0.2, 0.16, 0.52], [-0.3, 0.16, 0.2, 0.52], [0.02, 0.22, -0.34, 0.5], [0.26, -0.22, -0.22, 0.5], [-0.28, -0.2, -0.12, 0.5], [0.04, -0.22, 0.34, 0.48], [0, 0.46, 0, 0.42]] }, // prettier-ignore
  // a few crowns grown into each other
  { balls: [[0.02, 0.34, 0.04, 0.54], [0.46, -0.08, 0.14, 0.47], [-0.44, -0.02, 0.2, 0.49], [-0.06, -0.04, -0.48, 0.46], [0.1, -0.16, 0.5, 0.4], [0, -0.12, 0, 0.5]] }, // prettier-ignore
  { low: 8, high: 6, out: 0.68, lump: 0.33, top: 0.5, seed: 47 }, // wide and low, for a bush
];
const GREENS = { maple: '#8bab41', oak: '#519c4a' }; // the round ones
const BLEND = 24, // how sharp the dips between two lumps are. Less is softer
  FINE = 5, // the corners along each side of the 20 faces that the skin starts from
  ROUGH = 3, // and for a view with thousands of trees, or one from so far up that they are small
  FAR = 1, // and for the suburb far past the board
  SMALL = 0.8; // px for a foot. With fewer, as when the map opens, a crown is less than about 29 px wide and gets by with the rougher skin

/** The lumps of a crown, as [x, y, z, how big]. */
function lumps({ balls, low, high, out, lump, top, seed }, few) {
  if (balls) return balls;
  const r = dice(seed),
    ring = (n, far, up, size, turn) => Array.from({ length: n }, (_, i) => { const a = ((i + (r() - 0.5) * 0.45) / n) * 6.283 + turn; return [Math.cos(a) * far, up + (r() - 0.5) * 0.24, Math.sin(a) * far, size * (0.86 + 0.28 * r())]; }), // prettier-ignore
    turn = r() * 6.283;
  if (few) return [[0, 0, 0, 0.66], ...ring(5, out * 0.88, -0.18, lump * 1.2, turn), ...ring(3, out * 0.6, top * 0.7, lump * 1.15, turn + 0.5)];
  return [
    [0, 0, 0, 0.56],
    ...ring(low, out, -0.2, lump, turn),
    // the row above stands over the gaps, further in
    ...ring(high, out * 0.7, top * 0.58, lump * 0.94, turn + 0.4),
    // and a few hang under it
    ...ring(4, out * 0.52, -0.52, lump * 0.86, turn),
    [0.16 * (r() - 0.5), top, 0.16 * (r() - 0.5), lump * 0.95],
  ];
}
/**
 * How far out the skin is on the way d from the middle. It goes over all of the lumps and runs from one into the next in a curve,
 * so it has no edge anywhere.
 */
function skinAt(balls, d) {
  let sum = 0;
  for (const [x, y, z, s] of balls) {
    const on = d[0] * x + d[1] * y + d[2] * z,
      left = s * s - (x * x + y * y + z * z - on * on);
    if (left > 0) sum += Math.exp(BLEND * (on + Math.sqrt(left)));
  }
  return Math.log(sum) / BLEND + 0.012 * Math.sin(d[0] * 11 + 1) * Math.sin(d[1] * 13) * Math.sin(d[2] * 12 + 2);
}

/**
 * One crown in a ball of radius 1: one smooth skin over all of its lumps. fine: how many corners it has. few: with fewer lumps.
 */
function crown(kind, fine, few = false) {
  const balls = lumps(kind, few),
    g = shared({ position: [3, [...new THREE.IcosahedronGeometry(1, fine).attributes.position.array]] }),
    at = g.attributes.position,
    ways = Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i).normalize()),
    far = ways.map((d) => skinAt(balls, d.toArray())),
    col = [],
    [a, b, v] = [0, 1, 2].map(() => new THREE.Vector3());
  // the top and the bottom of the design, and as wide as it
  const pts = ways.map((d, i) => d.clone().multiplyScalar(far[i])),
    wide = Math.max(...pts.flatMap((p) => [Math.abs(p.x), Math.abs(p.z)])),
    [lo, hi] = [Math.min(...pts.map((p) => p.y)), Math.max(...pts.map((p) => p.y))];
  pts.forEach((p, i) => at.setXYZ(i, p.x / wide, ((p.y - lo) / (hi - lo)) * 2 - 1, p.z / wide));
  g.computeVertexNormals();
  const normal = g.attributes.normal;
  ways.forEach((d, i) => {
    // the skin a little way off to six sides: where that is further out, this is a dip, with less light
    a.set(d.y, -d.x, 0.01).normalize();
    b.crossVectors(d, a);
    let around = 0;
    for (let k = 0; k < 6; k++) {
      const w = k * 1.0472;
      around += skinAt(balls, v.copy(d).addScaledVector(a, Math.cos(w) * 0.34).addScaledVector(b, Math.sin(w) * 0.34).normalize().toArray()) / 6;
    }
    const dip = Math.min(1, Math.max(-0.35, (around - far[i]) / 0.12)),
      y = at.getY(i),
      c = (0.77 + 0.47 * Math.min(1, Math.max(0, (y + 0.9) / 1.7))) * (1 - 0.4 * dip);
    col.push(c, c, c * 0.96);
    // lit as its own lump, and a little as one crown
    v.fromBufferAttribute(normal, i).addScaledVector(d, 0.25).setY(v.y + 0.08).normalize();
    normal.setXYZ(i, v.x, v.y, v.z);
  });
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

const shapes = {};
/** One kind of tree with its trunk. detail: 2 for close by, 1 for further up, 0 for far past the board. */
function shape(kind, detail) {
  const key = `${kind} ${detail}`,
    i = Object.keys(GREENS).indexOf(kind);
  return (shapes[key] = shapes[key] || (i < 0 ? MADE[kind](detail > 1) : round(kind, crown(KINDS[i], [FAR, ROUGH, FINE][detail]), GREENS[kind], detail > 1)));
}
/** Each tree has its own colors for the day. At night all of them get darker alike. */
export const darker = (m) => m.color.setRGB(...['r', 'g', 'b'].map((k) => C.crown[k] / DAY.crown[k]));
/**
 * The crowns in the skin for how big they are now. scale: px for a foot. The rough one has the same lumps, so nothing jumps.
 * Says whether they changed, as their shadows are only drawn again when asked.
 */
export function finer(trees, scale) {
  let changed = false;
  for (const m of trees.children) {
    const skin = m.userData.skins?.[scale < SMALL ? 1 : 0];
    if (!skin || m.geometry === skin) continue;
    m.geometry = skin;
    changed = true;
  }
  return changed;
}
/**
 * Trees as [x, y, ground height, crown radius, height] in ft, in map axes. calm: says whether one stands where only round ones do.
 * material: another one than on the board. detail: of the shapes, where none of them is ever seen close by.
 */
export function mapTrees(list, { calm = () => false, material, detail = list.length > 2500 ? 1 : 2 } = {}) {
  const G = new THREE.Group(),
    o = new THREE.Object3D(),
    tint = new THREE.Color(),
    sets = Object.fromEntries(Object.keys(SHARE).map((k) => [k, []]));
  for (const t of list) sets[kindOf(t, calm(t))].push(t);
  for (const kind in sets) {
    const set = sets[kind];
    if (!set.length) continue;
    const skins = detail < 2 ? [shape(kind, detail)] : [shape(kind, 2), shape(kind, 1)],
      m = new THREE.InstancedMesh(skins[0], material || textured(follow(new THREE.MeshLambertMaterial({ vertexColors: true }), darker), 'crown'), set.length);
    set.forEach((t, j) => {
      const [x, y, z, r, h] = t,
        [a, b] = own(t),
        k = 0.9 + 0.2 * b;
      o.position.set(x, z, -y);
      o.rotation.set(0, a * 40, 0);
      o.scale.set(r, h, r);
      o.updateMatrix();
      m.setMatrixAt(j, o.matrix);
      // some are a little more yellow, and some a little more blue
      m.setColorAt(j, tint.setRGB(k * (0.9 + 0.2 * a), k, k * (1.1 - 0.2 * a)));
    });
    m.castShadow = m.receiveShadow = true;
    if (skins[1]) m.userData.skins = skins;
    G.add(m);
  }
  return G;
}

/** Bushes as [x, y, ground height, radius, height] in ft, in map axes: a low crown each that comes down to the ground. */
export function mapBushes(list) {
  const low = (shapes.low = shapes.low || crown(KINDS[2], 2, true)),
    m = new THREE.InstancedMesh(low, textured(follow(new THREE.MeshLambertMaterial({ vertexColors: true }), darker), 'crown'), list.length),
    o = new THREE.Object3D(),
    tint = new THREE.Color();
  list.forEach(([x, y, z, r, h], i) => {
    const a = (i * 0.618034) % 1;
    o.position.set(x, z + h * 0.42, -y);
    o.rotation.set(0, i * 2.4, 0);
    o.scale.set(r, h * 0.58, r);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, tint.copy(DAY.crown).lerp(DAY['crown-b'], a).multiplyScalar(0.8 + 0.2 * ((i * 0.754877) % 1)));
  });
  m.castShadow = m.receiveShadow = true;
  return m;
}

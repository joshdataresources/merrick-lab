// Trees for the view from above: a crown of many lumps under one smooth skin, with bunches of leaves on it, dark in the dips and
// under the tree, on a trunk that gets wider at the ground. Lighter to draw than the trees of the Render look, which are made of
// leaves, and the same size.
import THREE from '../three-global.js';
import { textured } from './grain.js';
import { C, DAY, follow } from './materials.js';
import { shared } from './shared.js';

const dice = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
/**
 * The shapes a crown can have: how many lumps in the low row and in the one above it, how far out they sit, how big they are and
 * how high the top is, where 1 is half as wide as the crown.
 */
const KINDS = [
  { low: 7, high: 5, out: 0.62, lump: 0.36, top: 0.62, seed: 11 }, // round, like a maple
  { low: 6, high: 5, out: 0.56, lump: 0.36, top: 0.78, seed: 29 }, // taller, like a linden
  { low: 8, high: 6, out: 0.68, lump: 0.33, top: 0.5, seed: 47 }, // wide, like an oak
];
const BLEND = 24, // how sharp the dips between two lumps are. Less is softer
  FINE = 6, // the corners along each side of the 20 faces that the skin starts from
  ROUGH = 3, // and for a view with thousands of trees, or one from so far up that they are small
  FAR = 1, // and for the suburb past the board
  SMALL = 0.5; // px for a foot. With fewer, a crown is less than about 18 px wide and gets by with the rougher skin

/** The lumps of a crown, as [x, y, z, how big]. */
function lumps({ low, high, out, lump, top, seed }, few) {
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

/** The same kind of crown for the trees past the edge of the board, which nobody sees up close. */
export const farCrown = () => crown(KINDS[0], FAR, true);

/** A trunk 1 high and 1 wide in the middle, wider where it goes into the ground, in one curve. */
const trunk = () => new THREE.LatheGeometry([[1.9, -0.5], [1.3, -0.44], [1, -0.28], [0.75, 0.5]].map((p) => new THREE.Vector2(...p)), 8); // prettier-ignore
const shapes = {};
/** Each tree has its own green for the day. At night all of them get darker alike. */
const darker = (m) => m.color.setRGB(...['r', 'g', 'b'].map((k) => C.crown[k] / DAY.crown[k]));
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
/** Trees as [x, y, ground height, crown radius, height] in ft, in map axes. */
export function mapTrees(list) {
  const few = list.length > 2500,
    crowns = (shapes[few] = shapes[few] || KINDS.map((k) => (few ? [crown(k, ROUGH, true)] : [crown(k, FINE), crown(k, ROUGH)]))),
    G = new THREE.Group(),
    o = new THREE.Object3D(),
    tint = new THREE.Color(),
    greens = [DAY.crown, DAY['crown-b'], DAY['crown-c']],
    sets = crowns.map(() => []);
  list.forEach((t, i) => sets[(i * 7) % sets.length].push([...t, i]));
  sets.forEach((set, k) => {
    if (!set.length) return;
    const skins = crowns[k],
      m = new THREE.InstancedMesh(skins[0], textured(follow(new THREE.MeshLambertMaterial({ vertexColors: true }), darker), 'crown'), set.length);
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
    if (skins[1]) m.userData.skins = skins;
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

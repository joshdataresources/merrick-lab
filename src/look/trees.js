// Trees for the Render look: a trunk that carries a few limbs into the crown, and a crown of many small sprays of leaves. There
// are four shapes. growth.js tells which one a tree is, how big and how it leans.
import THREE from '../three-global.js';
import { dice } from '../scene/dice.js';
import { growth, SHAPES } from './growth.js';
import { PALETTE } from './palette.js';
import { skin } from './skins.js';

export const TRUNK = 0.034; // half as wide as it is, for each ft of the crown to one side

/**
 * What each shape is made of. lumps: balls of leaves [x, y, z, how big], in a crown from -1 to 1, so the outline is not one ball.
 * sprays: how many of them. size: from and to. fork: where the first limb leaves the trunk, for a tree that is 1 tall.
 */
const ring = (n, r, y, big, turn = 0) => Array.from({ length: n }, (_, i) => [Math.cos(turn + (i * 6.283) / n) * r, y, Math.sin(turn + (i * 6.283) / n) * r, big]);
const MADE = [
  { lumps: [...ring(5, 0.52, -0.3, 0.42), ...ring(4, 0.46, 0.22, 0.42, 0.5), [0.08, 0.6, -0.05, 0.36]], sprays: 190, size: [0.155, 0.245], fork: 0.36 },
  { lumps: [...ring(4, 0.5, -0.5, 0.42), ...ring(4, 0.48, -0.02, 0.45, 0.8), ...ring(3, 0.3, 0.42, 0.38, 0.3), [0, 0.7, 0, 0.27]], sprays: 190, size: [0.155, 0.245], fork: 0.34 },
  { lumps: [...ring(6, 0.62, -0.2, 0.35), ...ring(4, 0.4, 0.3, 0.42, 0.4), [-0.1, 0.5, 0.08, 0.4]], sprays: 205, size: [0.135, 0.215], fork: 0.38 },
  { lumps: [...ring(4, 0.6, -0.28, 0.32, 0.2), ...ring(4, 0.56, 0.16, 0.32, 1), [0.18, 0.58, 0.1, 0.34], [-0.3, 0.5, -0.2, 0.28]], sprays: 165, size: [0.14, 0.22], fork: 0.32 },
];

let leaves;
/** A spray of leaves on a few twigs, drawn once. Green is where there is one, and red how bright that one is. */
function spray() {
  if (leaves) return leaves;
  const n = 256,
    c = document.createElement('canvas'),
    r = dice(11);
  c.width = c.height = n;
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(190,0,0)';
  g.fillRect(0, 0, n, n);
  const leaf = (x, y, s, a) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = `rgb(${Math.round(120 + 135 * r())},255,0)`;
    g.beginPath();
    g.moveTo(-s, 0);
    g.quadraticCurveTo(-s * 0.1, -s * 0.78, s, 0);
    g.quadraticCurveTo(-s * 0.1, s * 0.78, -s, 0);
    g.fill();
    g.restore();
  };
  for (let k = 0; k < 17; k++) {
    // a twig from somewhere in the middle to the outside, with leaves on both sides that hang every way
    const a = k * 2.4 + r() * 0.5,
      from = n * 0.14 * r(),
      to = n * (0.24 + 0.2 * r()),
      bend = (r() - 0.5) * 1.8;
    for (let d = from, side = 1; d < to; d += 4 + 6 * r(), side = -side) {
      const w = a + bend * (d / to) ** 2,
        off = 3 + 9 * r(),
        [x, y] = [n / 2 + Math.cos(w) * d, n / 2 + Math.sin(w) * d];
      leaf(x + Math.cos(w + side * 1.5) * off, y + Math.sin(w + side * 1.5) * off, 7.5 + 5.5 * r(), w + side * (0.2 + 1.5 * r()));
    }
  }
  leaves = new THREE.CanvasTexture(c);
  leaves.anisotropy = 8;
  return leaves;
}

/** A crown of one shape, from -1 to 1 on each side. The colors tell how much of the light gets to a spray. */
function crown({ lumps, sprays, size }, seed) {
  const r = dice(seed),
    p = [],
    n = [],
    uv = [],
    col = [],
    ix = [],
    v = new THREE.Vector3(),
    any = () => new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5),
    // bigger lumps get more of them
    total = lumps.reduce((a, l) => a + l[3] ** 2, 0);
  lumps.forEach(([x, y, z, big], j) => {
    const c = new THREE.Vector3(x, y, z);
    for (let i = 0; i < Math.round((sprays * big ** 2) / total); i++) {
      const out = any().normalize(),
        s = size[0] + (size[1] - size[0]) * r(),
        // most are near the outside of their lump, and none past it
        at = c.clone().addScaledVector(out, (big - s * 0.55) * Math.cbrt(0.3 + 0.7 * r())),
        look = any().normalize().addScaledVector(out, 0.7).normalize(),
        a = any().cross(look).normalize(),
        b = look.clone().cross(a),
        k = p.length / 3,
        // lit as part of the whole crown, not as a card
        face = at.clone().multiplyScalar(0.7).add(out.multiplyScalar(0.55)).normalize(),
        deep = Math.min(1, Math.max(0, (at.length() - 0.25) / 0.6)),
        shade = (0.5 + 0.5 * deep) * (0.88 + 0.12 * Math.min(1, at.y + 0.9)) * (0.92 + 0.16 * dice(j + 5)());
      face.y += 0.25;
      face.normalize();
      for (const [q, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        v.copy(at).addScaledVector(a, q * s).addScaledVector(b, t * s);
        p.push(v.x, v.y, v.z);
        n.push(face.x, face.y, face.z);
        uv.push((q + 1) / 2, (t + 1) / 2);
        col.push(shade, shade, shade);
      }
      ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  });
  const g = shape(p, n, uv, ix);
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
function shape(p, n, uv, ix) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  return g;
}

/** The trunk of one shape, 1 tall, where the crown goes 1 to each side. It widens at the foot, and its limbs end in the lumps. */
function trunk({ lumps, fork }, { mid, half }, seed) {
  const p = [],
    n = [],
    uv = [],
    ix = [],
    r = dice(seed),
    V = (x, y, z) => new THREE.Vector3(x, y, z),
    /** A round piece through points [x, y, z] with a radius at each. */
    limb = (pts, rs, sides) => {
      const k = p.length / 3;
      pts.forEach((at, i) => {
        const way = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize(),
          a = V(way.y, -way.x, 0.001).normalize(),
          b = way.clone().cross(a);
        for (let j = 0; j <= sides; j++) {
          const w = (j / sides) * 6.283,
            d = a.clone().multiplyScalar(Math.cos(w)).addScaledVector(b, Math.sin(w));
          p.push(at.x + d.x * rs[i], at.y + d.y * rs[i] * 0.6, at.z + d.z * rs[i]);
          n.push(d.x, d.y, d.z);
          uv.push(j / sides, i / (pts.length - 1));
          if (i && j) {
            const q = k + i * (sides + 1) + j;
            ix.push(q, q - 1, q - sides - 1, q - 1, q - sides - 2, q - sides - 1);
          }
        }
      });
    },
    R = TRUNK,
    top = mid + half * 0.35,
    off = () => (r() - 0.5) * 0.05,
    stem = [V(0, -0.01, 0), V(0, 0.03, 0), V(off(), fork * 0.6, off()), V(off(), fork, off()), V(off() * 2, top, off() * 2)];
  // the trunk itself bends in one smooth line
  const line = new THREE.CatmullRomCurve3(stem.slice(1)),
    up = [0, 0.12, 0.25, 0.38, 0.5, 0.64, 0.8, 1];
  limb([stem[0], ...up.map((t) => line.getPoint(t))], [R * 1.75, ...up.map((t) => R * (t < 0.64 ? 1.14 - 0.34 * t : 0.92 - 2 * (t - 0.64)))], 12);
  // to every other lump, the low ones first
  const to = [...lumps].sort((a, b) => a[1] - b[1]).filter((_, i) => i % 2 === 0 || i < 3);
  to.forEach(([x, y, z], i) => {
    const at = fork + (top - fork) * 0.7 * (i / to.length),
      k = (at - fork) / (top - fork),
      a = stem[3].clone().lerp(stem[4], k),
      b = V(x * 0.95, mid + y * half * 0.9, z * 0.95),
      // it leaves the trunk outward, and then turns up
      m = V(a.x + (b.x - a.x) * 0.55, a.y + (b.y - a.y) * 0.38, a.z + (b.z - a.z) * 0.55);
    limb([a, m, b], [R * (0.55 - 0.25 * k), R * 0.34, R * 0.1], 5);
  });
  return shape(p, n, uv, ix);
}

const M = new THREE.Matrix4(),
  LEANS = new THREE.Matrix4(),
  o = new THREE.Object3D();
/** Where a part of a tree is: y ft up its trunk, and as big as it says. All of a tree leans from its foot, and its height stays. */
export function stood([x, y, z], { lean, turn }, up, [sx, sy, sz]) {
  o.position.set(0, up, 0);
  o.rotation.set(0, turn, 0);
  o.scale.set(sx, sy, sz);
  o.updateMatrix();
  LEANS.set(1, lean[0], 0, x, 0, 1, 0, z, 0, -lean[1], 1, -y, 0, 0, 0, 1);
  return M.multiplyMatrices(LEANS, o.matrix);
}

let shapes, shade, low;
/** Lets light through between the leaves of a shadow. */
const leafShade = () => (shade = shade || Object.assign(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaMap: spray(), alphaTest: 0.5, side: THREE.DoubleSide }), { userData: { keep: true } }));
/** The material of the leaves of one shape. */
function leafOf(k) {
  const m = skin(`leaf${k}`, { side: THREE.DoubleSide });
  if (!m.alphaMap) Object.assign(m, { alphaMap: spray(), alphaTest: 0.5, vertexColors: true, needsUpdate: true });
  return m;
}
/** Trees as [x, y, ground height, crown radius, height] in ft, in map axes. */
export function leafyTrees(list) {
  shapes = shapes || MADE.map((m, i) => ({ crown: crown(m, 31 + i * 17), trunk: trunk(m, SHAPES[i], 5 + i) }));
  const g = new THREE.Group(),
    sets = SHAPES.map(() => []),
    c = new THREE.Color();
  for (const t of list) {
    const how = growth(t);
    sets[how.kind].push([t, how]);
  }
  sets.forEach((set, k) => {
    if (!set.length) return;
    const m = leafOf(k),
      crowns = new THREE.InstancedMesh(shapes[k].crown.clone(), m, set.length),
      trunks = new THREE.InstancedMesh(shapes[k].trunk.clone(), skin('trunk'), set.length);
    set.forEach(([t, how], j) => {
      crowns.setMatrixAt(j, stood(t, how, how.mid, [how.wide, how.half, how.wide]));
      crowns.setColorAt(j, c.setRGB(...how.green));
      trunks.setMatrixAt(j, stood(t, how, 0, [how.wide, how.tall, how.wide]));
    });
    crowns.customDepthMaterial = leafShade();
    for (const mesh of [crowns, trunks]) {
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
    }
  });
  return g;
}

/** Bushes as [x, y, ground height, radius, height] in ft, in map axes. They come down to the ground: a dark round middle with sprays of leaves all over it. */
export function leafyBushes(list) {
  low = low || { leaves: crown({ lumps: [...ring(5, 0.42, -0.22, 0.56), ...ring(3, 0.26, 0.34, 0.54, 0.5)], sprays: 76, size: [0.34, 0.5] }, 71), heart: new THREE.IcosahedronGeometry(0.8, 1) };
  const G = new THREE.Group(),
    all = [[low.leaves, leafOf(0), 1], [low.heart, skin('far'), 0.72]].map(([g, m, dark]) => ({ m: new THREE.InstancedMesh(g.clone(), m, list.length), dark })),
    c = new THREE.Color();
  list.forEach(([x, y, z, r, h], i) => {
    o.position.set(x, z + h * 0.42, -y);
    o.rotation.set(0, i * 2.4, 0);
    o.scale.set(r, h * 0.56, r);
    o.updateMatrix();
    const [a, b] = [(i * 0.618034) % 1, (i * 0.754877) % 1];
    for (const { m, dark } of all) {
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.setRGB(0.8 + 0.5 * a, 0.86 + 0.24 * b, 0.74 + 0.3 * (1 - a)).multiplyScalar(dark));
    }
  });
  all[0].m.customDepthMaterial = leafShade();
  for (const { m } of all) ((m.castShadow = m.receiveShadow = true), G.add(m));
  return G;
}

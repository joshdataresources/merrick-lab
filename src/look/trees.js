// Trees for the Render look: a trunk with limbs, and a crown of many small sprays of leaves.
import THREE from '../three-global.js';
import { PALETTE } from './palette.js';
import { skin } from './skins.js';

const SPRAYS = 150; // in each crown

/** The same numbers every time, so trees hold still when the board is drawn again. */
const dice = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

let leaves;
/** A spray of leaves, drawn once. */
function spray() {
  if (leaves) return leaves;
  const n = 128,
    c = document.createElement('canvas'),
    r = dice(11);
  c.width = c.height = n;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  for (let i = 0; i < 46; i++) {
    const a = r() * 6.283,
      d = Math.sqrt(r()) * n * 0.39,
      s = 6 + r() * 5;
    g.save();
    g.translate(n / 2 + Math.cos(a) * d, n / 2 + Math.sin(a) * d);
    g.rotate(r() * 6.283);
    g.beginPath();
    g.ellipse(0, 0, s, s * 0.5, 0, 0, 6.283);
    g.fill();
    g.restore();
  }
  leaves = new THREE.CanvasTexture(c);
  leaves.anisotropy = 4;
  return leaves;
}

/** A crown that fills a ball of radius 1. */
function crown(seed) {
  const r = dice(seed),
    p = [],
    n = [],
    uv = [],
    ix = [],
    v = new THREE.Vector3(),
    // a few lumps, so the outline is not a ball
    lumps = Array.from({ length: 7 }, () => new THREE.Vector3(r() - 0.5, (r() - 0.45) * 0.9, r() - 0.5).normalize().multiplyScalar(0.46 + 0.14 * r()));
  for (let i = 0; i < SPRAYS; i++) {
    const c = lumps[i % lumps.length],
      out = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(),
      at = c.clone().addScaledVector(out, 0.42 * Math.cbrt(0.35 + 0.65 * r())),
      size = 0.2 + 0.12 * r(),
      look = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize().addScaledVector(out, 0.6).normalize(),
      a = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).cross(look).normalize(),
      b = look.clone().cross(a),
      k = p.length / 3,
      // lit as part of the whole crown, not as a card
      face = at.clone().multiplyScalar(0.7).add(out.multiplyScalar(0.5)).normalize();
    face.y += 0.25;
    face.normalize();
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      v.copy(at).addScaledVector(a, s * size).addScaledVector(b, t * size);
      p.push(v.x, v.y, v.z);
      n.push(face.x, face.y, face.z);
      uv.push((s + 1) / 2, (t + 1) / 2);
    }
    ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  return shape(p, n, uv, ix);
}
function shape(p, n, uv, ix) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  return g;
}

/** A trunk of height 1 and radius 1, with limbs into the crown. */
function trunk() {
  const p = [],
    n = [],
    uv = [],
    ix = [],
    r = dice(5),
    limb = (a, b, r0, r1) => {
      const g = new THREE.CylinderGeometry(r1, r0, 1, 7, 1, true),
        d = b.clone().sub(a),
        m = new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), new THREE.Vector3(1, d.length(), 1)),
        k = p.length / 3;
      g.applyMatrix4(m);
      p.push(...g.attributes.position.array);
      n.push(...g.attributes.normal.array);
      uv.push(...g.attributes.uv.array);
      ix.push(...[...g.index.array].map((i) => i + k));
    };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  limb(V(0, 0, 0), V(0, 0.62, 0), 0.02, 0.013);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.283 + r();
    limb(V(0, 0.42 + 0.04 * i, 0), V(Math.cos(a) * 0.2, 0.74 + 0.1 * r(), Math.sin(a) * 0.2), 0.009, 0.004);
  }
  return shape(p, n, uv, ix);
}

let shapes, shade;
/** Trees as [x, y, ground height, crown radius, height] in ft, in map axes. The same size as in the other look. */
export function leafyTrees(list) {
  shapes = shapes || { crowns: PALETTE.leaf.map((_, i) => crown(31 + i * 17)), trunk: trunk() };
  shade = shade || Object.assign(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaMap: spray(), alphaTest: 0.5, side: THREE.DoubleSide }), { userData: { keep: true } });
  const g = new THREE.Group(),
    o = new THREE.Object3D(),
    sets = shapes.crowns.map(() => []);
  list.forEach((t, i) => sets[i % sets.length].push([...t, i]));
  sets.forEach((set, k) => {
    const m = skin(`leaf${k}`, { side: THREE.DoubleSide });
    if (!m.alphaMap) Object.assign(m, { alphaMap: spray(), alphaTest: 0.5, needsUpdate: true });
    const mesh = new THREE.InstancedMesh(shapes.crowns[k].clone(), m, set.length);
    set.forEach(([x, y, z, r, t, i], j) => {
      o.position.set(x, z + t * 0.7, -y);
      o.rotation.set(0, i * 2.4, 0);
      o.scale.set(r * 0.975, t * 0.32, r * 0.975);
      o.updateMatrix();
      mesh.setMatrixAt(j, o.matrix);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.customDepthMaterial = shade;
    g.add(mesh);
  });
  const trunks = new THREE.InstancedMesh(shapes.trunk.clone(), skin('trunk'), list.length);
  list.forEach(([x, y, z, , t], i) => {
    o.position.set(x, z, -y);
    o.rotation.set(0, i * 1.7, 0);
    o.scale.set(t, t, t);
    o.updateMatrix();
    trunks.setMatrixAt(i, o.matrix);
  });
  trunks.castShadow = trunks.receiveShadow = true;
  g.add(trunks);
  return g;
}

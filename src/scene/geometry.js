import THREE from '../three-global.js';
import { app } from '../app.js';
import { ringArea } from '../layout/clip.js';
import { baysOf } from '../look/facade.js';
import { growth } from '../look/growth.js';
import { leafyTrees, stood, TRUNK } from '../look/trees.js';
import { facing } from './facing.js';
import { C, follow } from './materials.js';
import { mapTrees } from './trees.js';

/** Triangles being collected for one mesh. own: which lot each triangle belongs to, for tapping. */
export const acc = () => ({ p: [], n: [], uv: [], bay: [], ix: [], own: [] });

/** The model's map (x east, y north) to the scene (x east, z south). */
export const ground = ([x, y]) => [x, -y];

/** One corner of a triangle, and its number. u, v, wide and high are for its material. */
export function vertex(A, x, y, z, n, u, v, wide = 0, high = 0) {
  A.p.push(x, y, z);
  A.n.push(...n);
  A.uv.push(u, v);
  A.bay.push(wide, high);
  return A.p.length / 3 - 1;
}

/** A flat polygon facing up, or down when side is -1. poly: outer ring then holes, in scene x and z. */
export function pushFlat(A, poly, y, id, side = 1) {
  const v2 = poly.map((r) => r.map((p) => new THREE.Vector2(p[0], p[1]))),
    all = poly.flat(),
    b = all.map((p) => vertex(A, p[0], y, p[1], [0, side, 0], 0.5, 0.5));
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(v2[0], v2.slice(1))) {
    const [p, q, r] = [all[i], all[j], all[k]],
      up = (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]);
    A.ix.push(b[i], ...(up * side > 0 ? [b[j], b[k]] : [b[k], b[j]]));
    A.own.push(id);
  }
}

/** The part of a side, from 0 to 1, that is in front of an opening: { line: [from, to], wide: so many ft more on both sides }. */
function cutOf(a, b, l, { line, wide }) {
  const [u, v] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
    [p, q] = line.map(([x, z]) => [(x - a[0]) * u + (z - a[1]) * v, (z - a[1]) * u - (x - a[0]) * v]);
  if (Math.abs(p[1]) > 0.5 || Math.abs(q[1]) > 0.5) return null;
  const [lo, hi] = [Math.min(p[0], q[0]) - wide, Math.max(p[0], q[0]) + wide].map((s) => Math.max(0, Math.min(1, s / l)));
  return hi - lo > 1e-4 ? [lo, hi] : null;
}

/**
 * A polygon raised from y0 to y1. fh is the floor height for the floor lines. E collects its edges.
 * roof: false leaves the top open, for a floor with another floor on it. under: it can be seen from below.
 * windows: the style that says how far apart they are. Its walls then count windows along their length. bare: they have none,
 * but the wall goes on in the same way: true, or { ft, u } for a shape beside the wall, where u gives the place along it.
 * gap: an opening in a wall, { line, wide, y }, y ft high. skip: tells by its middle whether to leave a side out.
 */
export function pushPrism(A, poly, y0, y1, { fh, id = -1, E, roof = true, under = false, windows, bare, gap, skip } = {}) {
  const t = fh ? (y1 - y0) / fh : 0.5;
  if (bare) A.windows = true;
  poly.forEach((ring, h) => {
    // outer ring one way round, holes the other, so every wall faces out
    const r = ringArea(ring) > 0 === (h === 0) ? ring : [...ring].reverse(),
      bays = windows && baysOf(r, windows);
    if (bays) A.windows = true;
    r.forEach((a, i) => {
      const b = r[(i + 1) % r.length],
        dx = b[0] - a[0],
        dz = b[1] - a[1],
        l = Math.hypot(dx, dz);
      if (l < 0.01 || skip?.([a[0] + dx / 2, a[1] + dz / 2])) return;
      const n = [dz / l, 0, -dx / l],
        [u0, u1, ft] = bare?.u ? [bare.u(a), bare.u(b), bare.ft] : bays ? bays[i] : [0, 1, 0],
        // a part of the wall, from k0 to k1 along it and from low to the top
        part = (k0, k1, low, wide) => {
          if (k1 - k0 < 1e-4) return;
          const f = low > y0 ? ((low - y0) / (y1 - y0)) * t : 0,
            // a frame has no floor lines at its ends
            [e, h] = bare?.u ? [0.5, 0.5] : [f, t],
            v = [[k0, low, e], [k1, low, e], [k1, y1, h], [k0, y1, h]].map(([k, y, w]) => vertex(A, a[0] + dx * k, y, a[1] + dz * k, n, u0 + (u1 - u0) * k, w, wide, fh)); // prettier-ignore
          A.ix.push(v[0], v[2], v[1], v[0], v[3], v[2]);
          A.own.push(id, id);
        },
        wide = bare ? -ft : ft,
        cut = gap && cutOf(a, b, l, gap);
      if (cut) {
        part(0, cut[0], y0, wide);
        part(...cut, gap.y, -ft);
        part(cut[1], 1, y0, wide);
      } else part(0, 1, y0, wide);
      if (E) E.push(a[0], y0, a[1], a[0], y1, a[1]);
      if (E && roof) E.push(a[0], y1, a[1], b[0], y1, b[1]);
    });
  });
  if (roof) pushFlat(A, poly, y1, id);
  if (under) pushFlat(A, poly, y0, id, -1);
}

/** A flat face anywhere in space, as drawn in the model: [x, y, z] corners, z up. */
export function pushFace(A, pts, up, id = -1) {
  const q = pts.map(([x, y, z]) => new THREE.Vector3(x, z, -y)),
    [nx, ny, nz] = facing(pts),
    n = new THREE.Vector3(nx, nz, -ny);
  const flip = up && n.y < 0;
  if (flip) n.negate();
  const b = q.map((v) => vertex(A, v.x, v.y, v.z, [n.x, n.y, n.z], 0.5, 0.5));
  for (let i = 1; i < b.length - 1; i++) {
    A.ix.push(b[0], ...(flip ? [b[i + 1], b[i]] : [b[i], b[i + 1]]));
    A.own.push(id);
  }
}

/** A solid with four corners below and the same four above, each [x, y, z] as drawn in the model, z up. Its top and its bottom can slope. */
export function pushBlock(A, low, high, id = -1) {
  const at = ([x, y, z]) => [x, z, -y],
    [l, h] = [low.map(at), high.map(at)],
    mid = (list) => [0, 1, 2].map((k) => list.reduce((s, p) => s + p[k], 0) / list.length),
    c = mid([...l, ...h]);
  for (const q of [l, h, ...l.map((p, i) => [p, l[(i + 1) % 4], h[(i + 1) % 4], h[i]])]) {
    const [u, v] = [[q[0], q[2]], [q[1], q[3]]].map(([a, b]) => [0, 1, 2].map((k) => b[k] - a[k])),
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      long = Math.hypot(...n);
    // a side can have no height at one end, or at all
    if (long < 1e-3) continue;
    const m = mid(q),
      out = n.reduce((s, x, k) => s + x * (m[k] - c[k]), 0) >= 0 ? 1 : -1,
      b = q.map((p) => vertex(A, ...p, n.map((x) => (x / long) * out), 0.5, 0.5));
    for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) {
      A.ix.push(...(out > 0 ? [b[i], b[j], b[k]] : [b[i], b[k], b[j]]));
      A.own.push(id);
    }
  }
}

/** A flat line on the ground, w ft wide. */
export function pushRibbon(A, pts, w, y) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]],
      dx = b[0] - a[0],
      dz = b[1] - a[1],
      l = Math.hypot(dx, dz);
    if (l < 0.01) continue;
    const ex = ((dx / l) * w) / 2,
      ez = ((dz / l) * w) / 2;
    // each piece runs half a width past its ends, so bends close
    const a2 = [a[0] - ex, a[1] - ez],
      b2 = [b[0] + ex, b[1] + ez];
    pushFlat(A, [[[a2[0] - ez, a2[1] + ex], [b2[0] - ez, b2[1] + ex], [b2[0] + ez, b2[1] - ex], [a2[0] + ez, a2[1] - ex]]], y, -1);
  }
}

/**
 * seed: gives a number for each id, that the material gets as home. order: 0 is drawn first. The ground comes after what stands on
 * it and the lowest of it last, so the graphics card does not color what is covered anyway.
 */
export function mesh(A, mat, { cast = false, receive = true, seed, order = 0 } = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(A.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(A.n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(A.uv, 2));
  if (A.windows) g.setAttribute('bay', new THREE.Float32BufferAttribute(A.bay, 2));
  if (seed) {
    const home = new Float32Array(A.p.length / 3);
    A.own.forEach((id, t) => [0, 1, 2].forEach((k) => (home[A.ix[t * 3 + k]] = seed(id))));
    g.setAttribute('home', new THREE.BufferAttribute(home, 1));
  }
  g.setIndex(A.ix);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  if (!app.drawing) m.renderOrder = order; // in the line drawing, which of two surfaces that touch is on top depends on it
  m.userData.own = A.own;
  return m;
}

export function lines(arr, color, opacity) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
  return new THREE.LineSegments(g, follow(new THREE.LineBasicMaterial({ transparent: true, opacity }), (m) => m.color.set(color)));
}

/** Lines a set number of pixels wide, pulled slightly forward so they sit on the walls they outline. */
export function fatLines(arr, color, px) {
  const g = new THREE.LineSegmentsGeometry();
  g.setPositions(arr);
  const m = follow(new THREE.LineMaterial({ linewidth: px }), (m) => m.color.set(color));
  m.polygonOffset = true;
  m.polygonOffsetFactor = m.polygonOffsetUnits = -8;
  m.resolution.set(app.VW, app.VH);
  const o = new THREE.LineSegments2(g, m);
  o.renderOrder = 7;
  return o;
}

/** Trees as [x, y, ground height, crown radius, height] in ft, in map axes. calm: says on the map whether only a round one stands there. */
export function treeGroup(list, calm) {
  if (app.look) return leafyTrees(list);
  // a line drawing has the plain ones: one shape each, so only their outline shows
  if (!app.drawing) return mapTrees(list, { calm });
  const n = list.length,
    lambert = (color) => follow(new THREE.MeshLambertMaterial(), (m) => m.color.copy(color)),
    crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), lambert(C.crown), n),
    trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5), lambert(C.trunk), n),
    o = new THREE.Object3D();
  list.forEach((tree, i) => {
    const [x, y, z, r, t] = tree;
    if (app.drawing === 'slim') {
      // each as it has grown in the Render look
      const how = growth(tree),
        w = how.wide * TRUNK * 0.95;
      crowns.setMatrixAt(i, stood(tree, how, how.mid, [how.wide, how.half, how.wide]));
      trunks.setMatrixAt(i, stood(tree, how, how.mid * 0.45, [w, how.mid * 0.9, w]));
      return;
    }
    // in the Rhino model a crown fills 0.38 to 1.02 of the height and 0.975 of the width
    o.position.set(x, z + t * 0.7, -y);
    o.scale.set(r * 0.975, t * 0.32, r * 0.975);
    o.updateMatrix();
    crowns.setMatrixAt(i, o.matrix);
    o.position.set(x, z + t * 0.26, -y);
    o.scale.set(r * 0.1, t * 0.52, r * 0.1);
    o.updateMatrix();
    trunks.setMatrixAt(i, o.matrix);
  });
  crowns.castShadow = crowns.receiveShadow = true;
  const g = new THREE.Group();
  g.add(crowns, trunks);
  return g;
}

export function clearGroup(g) {
  g.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material && !o.material.userData.keep) o.material.dispose();
  });
  while (g.children.length) g.remove(g.children[0]);
}

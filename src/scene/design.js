// The proposed design from the Blender model: its own straight streets, houses, parks and buildings,
// turned to sit on the real map.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { pairs } from '../layout/clip.js';
import { checkDesign } from '../layout/design.js';
import { acc, clearGroup, fatLines, ground, lines, mesh, pushFace, pushFlat, pushPrism, treeGroup } from './geometry.js';
import { C, floorTex, PTS_GLASS } from './materials.js';
import { scene } from './renderer.js';

const lambert = (color, o) => new THREE.MeshLambertMaterial({ color, ...o });
const inScene = (poly) => poly.map((r) => r.map(ground));

/** A group in the design's axes, placed on the real map. */
function placed() {
  const g = new THREE.Group(),
    { a, x, y } = app.design.turn;
  g.rotation.y = a;
  g.position.set(x, 0, -y);
  g.updateMatrixWorld();
  return g;
}

/** A point in the design's axes to the scene's [x, z]. */
export function onMap([px, py]) {
  const { a, x, y } = app.design.turn;
  return ground([Math.cos(a) * px - Math.sin(a) * py + x, Math.sin(a) * px + Math.cos(a) * py + y]);
}

/** What stays the same when the rules change. */
export function buildDesignContext() {
  const D = app.design;
  if (app.designG) {
    clearGroup(app.designG);
    scene.remove(app.designG);
  }
  const G = (app.designG = placed());
  scene.add(G);

  const [x0, y0, x1, y1] = D.base.map((v) => v / 10),
    slab = inScene([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]),
    side = acc(),
    land = acc();
  pushPrism(side, slab, -app.half * 0.03, -0.5);
  pushFlat(land, slab, 0, -1);
  G.add(mesh(side, lambert(C.side)), mesh(land, lambert(C.grass)));
  for (const [key, color, y] of [['road', 'road', 0.6], ['paving', 'paving', 1], ['brick', 'brick', 1.2], ['bike', 'bike', 1.4]]) {
    const A = acc();
    for (const p of D.land[key]) pushFlat(A, inScene(p.map(pairs)), y, -1);
    G.add(mesh(A, lambert(C[color])));
  }
  for (const k of ['white', 'yellow']) {
    const A = acc();
    for (const p of D.paint[k]) pushFlat(A, inScene(p.map(pairs)), 1.1, -1);
    G.add(mesh(A, lambert(C['paint-' + k])));
  }

  // houses: four walls and a hip roof
  const walls = acc(),
    roofs = acc();
  for (let i = 0; i < D.houses.length; i += 15) {
    const [a0, b0, a1, b1, eave, e0, f0, e1, f1, low, r0, s0, r1, s1, top] = D.houses.slice(i, i + 15).map((v) => v / 10);
    pushPrism(walls, inScene([[[a0, b0], [a1, b0], [a1, b1], [a0, b1]]]), 0, eave);
    const c = [[e0, f0, low], [e1, f0, low], [e1, f1, low], [e0, f1, low]],
      p = [r0, s0, top],
      q = [r1, s1, top];
    // the ridge runs east or north. Each roof side meets the ridge end nearest to it
    const sides = r1 - r0 >= s1 - s0 ? [[c[0], c[1], q, p], [c[2], c[3], p, q], [c[3], c[0], p], [c[1], c[2], q]] : [[c[1], c[2], q, p], [c[3], c[0], p, q], [c[0], c[1], p], [c[2], c[3], q]];
    for (const f of sides) pushFace(roofs, f, true);
  }
  G.add(mesh(walls, lambert(C.house), { cast: true }), mesh(roofs, lambert(C.roof, { side: THREE.DoubleSide }), { cast: true }));

  // the rail viaduct, the raised park, and the buildings that stay, as drawn in the model
  const solid = { rail: acc(), stay: acc(), grass: acc(), paving: acc() };
  for (const [key, list] of Object.entries(D.solids))
    for (const [tag, f] of list) {
      const to = key === 'rail' ? 'rail' : key === 'park' ? (tag === 'grass' ? 'grass' : 'paving') : 'stay',
        pts = [];
      for (let i = 0; i < f.length; i += 3) pts.push([f[i] / 10, f[i + 1] / 10, f[i + 2] / 10]);
      pushFace(solid[to], pts, true);
    }
  for (const [k, color] of [['rail', 'rail3d'], ['stay', 'now'], ['grass', 'grass'], ['paving', 'paving']])
    G.add(mesh(solid[k], lambert(C[color], { side: THREE.DoubleSide }), { cast: true }));

  const t = [];
  for (let i = 0; i < D.trees.length; i += 5) t.push([D.trees[i], D.trees[i + 1], D.trees[i + 2], D.trees[i + 3] / 10, D.trees[i + 4] / 10]);
  app.designTrees = treeGroup(t);
  G.add(app.designTrees);
}

/** The design's buildings, floor by floor, in the color the rules give each floor. */
export function buildDesignScene(G) {
  app.P = checkDesign(app.S, app.plan);
  const by = { g0: acc(), g1: acc(), deck: acc(), pts: acc(), over: acc() },
    edges = [];
  for (const b of app.P)
    for (const l of b.layers)
      for (const p of l.polys) pushPrism(by[l.kind], inScene(p), l.y0, l.y1, { fh: l.y1 - l.y0, id: b.id, E: edges, roof: l.roof });
  const T = placed();
  for (const k in by) {
    if (!by[k].ix.length) continue;
    const glass = k === 'pts' || k === 'over';
    const m = mesh(by[k], lambert(C[k], { map: floorTex, ...(glass ? { transparent: true, opacity: PTS_GLASS } : {}) }), { cast: !glass, receive: !glass });
    app.pick.push(m);
    T.add(m);
  }
  T.add(lines(edges, C.edge, 0.45));
  G.add(T);
}

/** The selected building's outline. */
export function designOutline(b) {
  const E = [],
    T = placed();
  for (const l of b.layers) for (const p of l.polys) pushPrism(acc(), inScene(p), l.y0, l.y1, { E, roof: l.roof });
  T.add(fatLines(E, C.meas, 2));
  return T;
}

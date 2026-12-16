// The proposed design from the Blender model: its own straight streets, houses, parks and buildings,
// turned to sit on the real map.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { pairs } from '../layout/clip.js';
import { housesGone, inside, treesLeft, uses } from '../layout/edits.js';
import { acc, clearGroup, fatLines, ground, lines, mesh, pushFace, pushFlat, pushPrism, treeGroup } from './geometry.js';
import { C, floorTex } from './materials.js';
import { scene } from './renderer.js';

const lambert = (color, o) => new THREE.MeshLambertMaterial({ color, ...o });
const LOT_Y = 1.7; // just above the paving
const LIFT = new THREE.Color(0x2e2e2e); // keeps white walls in shade light gray. A look, not a measurement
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

/** The design's trees, without the ones on parking that is now a building. */
function plant() {
  const D = app.design,
    all = [];
  for (let i = 0; i < D.trees.length; i += 5) all.push([D.trees[i], D.trees[i + 1], D.trees[i + 2], D.trees[i + 3] / 10, D.trees[i + 4] / 10]);
  const t = treesLeft(all, app.P, !app.S.built),
    old = app.designTrees;
  if (old && old.parent === app.designG && old.userData.n === t.length) return;
  if (old) {
    clearGroup(old);
    if (old.parent) old.parent.remove(old);
  }
  app.designTrees = treeGroup(t);
  app.designTrees.userData.n = t.length;
  app.designTrees.visible = app.S.trees;
  app.designG.add(app.designTrees);
}

/** The houses, as four walls and a hip roof, without the ones on lots that were built on. A tap on one finds its lot. */
function settle() {
  const D = app.design,
    gone = housesGone(app.P),
    old = app.designHouses,
    key = [...gone].sort().join();
  if (old && old.parent === app.designG && old.userData.key === key) return;
  if (old) {
    clearGroup(old);
    if (old.parent) old.parent.remove(old);
  }
  const lotOf = new Map();
  for (const b of app.plan)
    if (b.open)
      for (const h of b.houses) {
        const [x0, y0, x1, y1] = D.houses.slice(h * 15, h * 15 + 4).map((v) => v / 10);
        if (!lotOf.has(h) || b.foot.some((p) => inside(p, [(x0 + x1) / 2, (y0 + y1) / 2]))) lotOf.set(h, b.id);
      }
  const walls = acc(),
    roofs = acc();
  for (let h = 0; h < D.houses.length / 15; h++) {
    if (gone.has(h)) continue;
    const id = lotOf.has(h) ? lotOf.get(h) : -1,
      [a0, b0, a1, b1, eave, e0, f0, e1, f1, low, r0, s0, r1, s1, top] = D.houses.slice(h * 15, h * 15 + 15).map((v) => v / 10);
    pushPrism(walls, inScene([[[a0, b0], [a1, b0], [a1, b1], [a0, b1]]]), 0, eave, { id });
    const c = [[e0, f0, low], [e1, f0, low], [e1, f1, low], [e0, f1, low]],
      p = [r0, s0, top],
      q = [r1, s1, top];
    // the ridge runs east or north. Each roof side meets the ridge end nearest to it
    const sides = r1 - r0 >= s1 - s0 ? [[c[0], c[1], q, p], [c[2], c[3], p, q], [c[3], c[0], p], [c[1], c[2], q]] : [[c[1], c[2], q, p], [c[3], c[0], p, q], [c[0], c[1], p], [c[2], c[3], q]];
    for (const f of sides) pushFace(roofs, f, true, id);
  }
  app.designHouses = new THREE.Group();
  app.designHouses.userData.key = key;
  app.designHouses.add(mesh(walls, lambert(C.house), { cast: true }), mesh(roofs, lambert(C.roof, { side: THREE.DoubleSide }), { cast: true }));
  app.designG.add(app.designHouses);
  app.designHouses.updateMatrixWorld(true);
}

/** What stays the same when buildings change. */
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

  // the original lots, darker where the regulating plan changes the zoning
  const near = [],
    far = [];
  for (const l of D.lots) {
    const p = pairs(l.p).map(ground);
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length];
      (l.z === 'T2' ? far : near).push(a[0], LOT_Y, a[1], b[0], LOT_Y, b[1]);
    });
  }
  app.lotG = new THREE.Group();
  app.lotG.add(lines(far, C.lot, 0.35), lines(near, C.lot, 0.9));
  app.lotG.visible = app.S.lots;
  G.add(app.lotG);

  plant();
  settle();
}

/** The floors of one use in a row, from the ground up: [color, bottom, top]. By zone or in white, the whole building is one color. */
function bands(b) {
  if (app.S.color !== 'use') return [[app.S.color === 'zone' ? zoneColor(b) : 'white', 0, b.H]];
  const out = [];
  for (const u of uses(b)) {
    const c = u.use === 'shops' ? 'shops' : u.use === 'parking' ? 'deck' : b.changed ? 'g1' : 'g0',
      last = out[out.length - 1];
    if (last && last[0] === c) last[2] = u.y1;
    else out.push([c, u.y0, u.y1]);
  }
  return out;
}
/** The one surface lot in a single family zone keeps the color of paving. */
const zoneColor = (b) => (C[`z${b.zone}`] ? `z${b.zone}` : 'paving');
/** Ground with no building on it: surface parking, or an open lot. In white, only buildings and decks are white. */
const flatColor = (b) => (app.S.color === 'zone' ? zoneColor(b) : !b.lot ? 'open' : app.S.color === 'white' ? 'paving' : 'deck');

/** The design's buildings, floor by floor, and the open lots, colored by what is on each floor, by zone or in white. */
export function buildDesignScene(G) {
  plant();
  settle();
  app.pick.push(...app.designHouses.children);
  const by = {},
    edges = [],
    to = (c) => (by[c] = by[c] || acc());
  for (const b of app.P) {
    if (b.into !== undefined) continue;
    if (b.lot || (b.open && app.S.lots)) for (const p of b.foot) pushFlat(to(flatColor(b)), inScene(p), 0.9, b.id);
    const cut = b.layers.length ? bands(b) : [];
    for (const l of b.layers)
      for (const [c, y0, y1] of cut) {
        const lo = Math.max(l.y0, y0),
          hi = Math.min(l.y1, y1);
        // a wing with its own floor heights can leave a sliver at the edge of a band
        if (hi - lo > 0.3) for (const p of l.polys) pushPrism(to(c), inScene(p), lo, hi, { fh: hi - lo, id: b.id, E: edges, roof: l.roof && hi > l.y1 - 0.31 });
      }
  }
  const T = placed();
  for (const k in by) {
    if (!by[k].ix.length) continue;
    const m = mesh(by[k], lambert(C[k], { map: floorTex, ...(k === 'white' && { emissive: LIFT }) }), { cast: true });
    app.pick.push(m);
    T.add(m);
  }
  T.add(lines(edges, C.edge, 0.45));
  // put the buildings in place now, so a tap before the next frame finds them
  T.updateMatrixWorld(true);
  G.add(T);
}

/** The outline of a building or a parking lot, and of the original lots it stands on. */
export function designOutline(b, { color = C.meas, px = 2, lots = false } = {}) {
  const E = [],
    T = placed();
  if (b.lot || b.open) for (const p of b.foot) pushPrism(acc(), inScene(p), 0.9, 2, { E });
  for (const l of b.layers) for (const p of l.polys) pushPrism(acc(), inScene(p), l.y0, l.y1, { E, roof: l.roof });
  T.add(fatLines(E, color, px));
  if (lots && app.S.lots) {
    const L = [];
    for (const k of b.on) {
      const p = pairs(app.design.lots[k].p).map(ground);
      p.forEach((a, i) => L.push(a[0], LOT_Y + 0.4, a[1], p[(i + 1) % p.length][0], LOT_Y + 0.4, p[(i + 1) % p.length][1]));
    }
    if (L.length) {
      const under = fatLines(L, C.com, px);
      under.material.depthTest = false; // seen through the building that stands on them
      T.add(under);
    }
  }
  return T;
}

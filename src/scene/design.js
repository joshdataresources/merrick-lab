// The proposed design from the Blender model: its own straight streets, houses, parks and buildings,
// turned to sit on the real map.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { pairs } from '../layout/clip.js';
import { housesGone, inside, treesLeft } from '../layout/edits.js';
import { acc, clearGroup, fatLines, ground, lines, mesh, pushFace, pushFlat, pushPrism, treeGroup } from './geometry.js';
import { C, floorTex } from './materials.js';
import { scene } from './renderer.js';

const lambert = (color, o) => new THREE.MeshLambertMaterial({ color, ...o });
const LOT_Y = 1.7; // just above the paving
const FLAT_Y = 0.9; // surface parking and open lots, where the ground is bare
const MOVED_Y = 1.5; // surface parking that was moved, over any street or paving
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

/** A step in the scene, as [x, z], to one in the design's axes. */
export function fromMap([dx, dz]) {
  const { a } = app.design.turn;
  return [Math.cos(a) * dx - Math.sin(a) * dz, -Math.sin(a) * dx - Math.cos(a) * dz];
}

/** The design's trees, without the ones on parking that is now a building or where something was moved to. */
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

let boxes; // [x0, y0, x1, y1] of each house
/** The houses, as four walls and a gable roof along the longer side, without the ones on lots that were built on or under something that was moved. A tap on one finds its lot. */
function settle() {
  const D = app.design,
    gone = housesGone(app.P, (boxes = boxes || Array.from({ length: D.houses.length / 15 }, (_, h) => D.houses.slice(h * 15, h * 15 + 4).map((v) => v / 10)))),
    old = app.designHouses,
    key = [...gone].sort().join();
  if (old && old.parent === app.designG && old.userData.key === key) return;
  if (old) {
    clearGroup(old);
    if (old.parent) old.parent.remove(old);
  }
  const lotOf = new Map();
  for (const b of app.plan)
    if (b.open || b.site)
      for (const h of b.houses) {
        const [x0, y0, x1, y1] = D.houses.slice(h * 15, h * 15 + 4).map((v) => v / 10);
        if (!lotOf.has(h) || b.foot.some((p) => inside(p, [(x0 + x1) / 2, (y0 + y1) / 2]))) lotOf.set(h, b.id);
      }
  const walls = acc(),
    roofs = acc();
  for (let h = 0; h < D.houses.length / 15; h++) {
    if (gone.has(h)) continue;
    const id = lotOf.has(h) ? lotOf.get(h) : -1,
      [a0, b0, a1, b1, eave, e0, f0, e1, f1, low, , , , , top] = D.houses.slice(h * 15, h * 15 + 15).map((v) => v / 10);
    pushPrism(walls, inScene([[[a0, b0], [a1, b0], [a1, b1], [a0, b1]]]), 0, eave, { id });
    // the ridge runs from end to end at the height in the model, and the walls go up to it at both ends
    const along = e1 - e0 >= f1 - f0,
      x = (e0 + e1) / 2,
      y = (f0 + f1) / 2,
      [p, q] = along ? [[e0, y, top], [e1, y, top]] : [[x, f0, top], [x, f1, top]],
      c = [[e0, f0, low], [e1, f0, low], [e1, f1, low], [e0, f1, low]];
    for (const f of along ? [[c[0], c[1], q, p], [c[2], c[3], p, q]] : [[c[1], c[2], q, p], [c[3], c[0], p, q]]) pushFace(roofs, f, true, id);
    for (const f of along ? [[c[3], c[0], p], [c[1], c[2], q]] : [[c[0], c[1], p], [c[2], c[3], q]]) pushFace(walls, f, false, id);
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

/** The one surface lot in a single family zone keeps the color of paving, and so does anything off the lots. */
const zoneColor = (b) => (C[`z${b.zone}`] ? `z${b.zone}` : 'paving');
const colorOf = (b) => (app.S.color === 'zone' ? zoneColor(b) : app.S.color === 'white' ? 'white' : b.deck ? 'deck' : b.changed && !app.cleared ? 'g1' : 'g0');
/** Ground with no building on it: surface parking, or an open lot in a light tint of its zone. In white, only buildings and decks are white. */
const flatColor = (b) => (app.S.color === 'zone' ? zoneColor(b) : b.open ? (b.park ? 'opark' : C[`o${b.zone}`] ? `o${b.zone}` : 'open') : app.S.color === 'white' ? 'paving' : 'deck');
/** Open lots show when the lots are switched on, and always while there is something to drop on them. */
export const lotsShown = () => app.S.lots || !!app.tool;

// How parking on stilts looks, in ft. A look, not a measurement.
const SLAB = 3,
  POST = 3.5,
  GRID = 36;
const posts = new WeakMap();
/** Where the stilts stand under one outline: along its edges, and on a grid inside. */
function postsOf(poly) {
  if (posts.has(poly)) return posts.get(poly);
  const out = [],
    r = poly[0],
    edges = r.map((a, i) => [a, r[(i + 1) % r.length]]),
    xs = r.map((c) => c[0]),
    ys = r.map((c) => c[1]),
    put = (x, y) => inside(poly, [x, y]) && !out.some((o) => Math.hypot(o[0] - x, o[1] - y) < GRID / 3) && out.push([x, y]);
  for (const [[x0, y0], [x1, y1]] of edges) {
    const l = Math.hypot(x1 - x0, y1 - y0),
      n = Math.max(1, Math.round(l / GRID)),
      [ux, uy] = [(x1 - x0) / l, (y1 - y0) / l];
    // just inside the edge, whichever way round the outline runs
    for (let i = 0; i <= n; i++)
      for (const s of [1, -1]) {
        const k = Math.min(l - POST, Math.max(POST, (i / n) * l));
        put(x0 + ux * k - uy * POST * s, y0 + uy * k + ux * POST * s);
      }
  }
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)],
    far = ([x, y]) => edges.every(([[ax, ay], [bx, by]]) => Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / (Math.hypot(bx - ax, by - ay) || 1) > GRID * 0.6 || (x - ax) * (x - bx) + (y - ay) * (y - by) > 0);
  for (let x = x0 + GRID; x < x1; x += GRID) for (let y = y0 + GRID; y < y1; y += GRID) if (far([x, y])) put(x, y);
  posts.set(poly, out);
  return out;
}

/** Some of the design's masses, floor by floor, as one group. ghost: see-through, and not there to be tapped. */
function masses(list, ghost = false) {
  const by = {},
    solid = acc(),
    edges = [],
    to = (c) => (by[c] = by[c] || acc()),
    T = placed();
  for (const b of list) {
    const up = b.up || 0,
      A = to(b.layers.length ? colorOf(b) : flatColor(b));
    if (b.lot || (b.open && lotsShown())) for (const p of b.foot) pushFlat(A, inScene(p), b.at || b.site || b.erased || b.pulled ? MOVED_Y : FLAT_Y, b.id);
    for (const l of b.layers)
      for (const p of l.polys) {
        if (!b.deck) {
          pushPrism(A, inScene(p), up + l.y0, up + l.y1, { fh: l.y1 - l.y0, id: b.id, E: edges, roof: l.roof });
          continue;
        }
        // parking is open: a slab on stilts for each level. A tap anywhere between them still finds it
        pushPrism(A, inScene(p), l.y1 - SLAB, l.y1, { id: b.id, E: edges });
        if (l.y0 === 0) pushFlat(A, inScene(p), MOVED_Y, b.id);
        for (const [x, y] of postsOf(p)) {
          const h = POST / 2;
          pushPrism(A, inScene([[[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h]]]), l.y0, l.y1 - SLAB, { id: b.id, roof: false });
        }
        pushPrism(solid, inScene(p), l.y0, l.y1, { id: b.id });
      }
  }
  for (const k in by) {
    if (!by[k].ix.length) continue;
    const m = mesh(by[k], lambert(C[k], { map: floorTex, ...(k === 'white' && { emissive: LIFT }), ...(ghost && { transparent: true, opacity: 0.8 }) }), { cast: !ghost });
    if (!ghost) app.pick.push(m);
    T.add(m);
  }
  if (solid.ix.length && !ghost) {
    const m = mesh(solid, new THREE.MeshBasicMaterial({ visible: false }));
    app.pick.push(m);
    T.add(m);
  }
  T.add(lines(edges, C.edge, 0.45));
  // put them in place now, so a tap before the next frame finds them
  T.updateMatrixWorld(true);
  return T;
}

const drop = (g) => {
  clearGroup(g);
  if (g.parent) g.parent.remove(g);
};
/** Shows what a drop would put on the board, or nothing. */
export function showGhost(b) {
  if (app.ghostG) drop(app.ghostG);
  app.ghostG = b ? masses([b], true) : null;
  if (b) {
    app.ghostG.add(...designOutline(b).children);
    scene.add(app.ghostG);
  }
}

/** Shows what is being stretched in its new shape, and anything that stands on it. The design itself changes when it is let go. */
export function reshape(b, riders = []) {
  for (const g of [app.heldG, app.selG]) if (g) drop(g);
  app.heldG = masses([b, ...riders]);
  app.town.add(app.heldG);
  app.selG = designOutline(b);
  scene.add(app.selG);
}

/** The design's buildings, parking and open lots. What is being dragged or stretched is a group of its own, so it can change alone. */
export function buildDesignScene(G) {
  plant();
  settle();
  app.pick.push(...app.designHouses.children);
  const all = app.P.filter((b) => b.into === undefined);
  const held = (b) => b.id === app.held || (app.lifting && b.under === app.held);
  G.add(masses(all.filter((b) => !held(b))));
  app.heldG = app.held == null ? null : masses(all.filter(held));
  if (app.heldG) G.add(app.heldG);
}

/** Shows what is being dragged by ft away from where it was, standing up ft above the ground. The design itself changes when it is let go. */
export function carry(by, up) {
  const b = app.P[app.held],
    [X, Z] = onMap(by), // the group's own place, plus the step
    h = b.lot ? MOVED_Y + 0.1 - (b.at ? MOVED_Y : FLAT_Y) : up - (b.up || 0);
  for (const g of [app.heldG, app.selG]) g.position.set(X, h, Z);
}

/** The outline of a building or a parking lot, and of the original lots it stands on. */
export function designOutline(b, { color = C.meas, px = 2, lots = false } = {}) {
  const E = [],
    T = placed();
  const up = b.up || 0;
  if (b.lot || b.open) for (const p of b.foot) pushPrism(acc(), inScene(p), FLAT_Y, 2.2, { E });
  for (const l of b.layers) for (const p of l.polys) pushPrism(acc(), inScene(p), up + l.y0, up + l.y1, { E, roof: l.roof });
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

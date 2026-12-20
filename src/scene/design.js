// The proposed design from the Blender model: its own straight streets, houses, parks and buildings, turned to sit on the
// real map. The lots are tiles in their zone's color, and the plan view shows only those.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { common, pairs } from '../layout/clip.js';
import { housesGone, inside, staysGone, treesLeft } from '../layout/edits.js';
import { inset } from '../layout/shape.js';
import { ZONES } from '../rules/zones.js';
import { acc, clearGroup, fatLines, ground, lines, mesh, pushFace, pushFlat, pushPrism, treeGroup } from './geometry.js';
import { C, floorTex } from './materials.js';
import { scene } from './renderer.js';

const lambert = (color, o) => new THREE.MeshLambertMaterial({ color, ...o });
const FLAT_Y = 0.9; // surface parking, where the ground is bare
const TILE_Y = 1.6; // lots, just above the paving
const TILE_GAP = 2.5; // ft from the lot line to its tile, so each lot reads as its own
const MOVED_Y = 1.5; // surface parking that was moved, over any street or paving
const LIFT = new THREE.Color(0x2e2e2e); // keeps white walls in shade light gray. A look, not a measurement
const BELOW = -2; // a tap on this means the lot under it
const STRIPE = 22; // ft. How wide the stripes of the block with two zones are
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

/** A point in the scene, as [x, z], to one in the design's axes. */
export function toDesign([X, Z]) {
  const { x, y } = app.design.turn;
  return fromMap([X - x, Z + y]);
}

const swap = (old, g) => {
  if (old) {
    clearGroup(old);
    if (old.parent) old.parent.remove(old);
  }
  app.designG.add(g);
  g.updateMatrixWorld(true);
  return g;
};
/** Still the same as last time, so there is nothing to draw again. */
const stays = (g, key) => !!g && g.parent === app.designG && g.userData.key === key;

let trees;
/** The design's trees, without the ones where something was built or moved to. */
function plant() {
  const D = app.design;
  trees = trees || Array.from({ length: D.trees.length / 5 }, (_, i) => D.trees.slice(i * 5, i * 5 + 5).map((v, k) => (k > 2 ? v / 10 : v)));
  const t = treesLeft(trees, app.P, app.plan, !app.S.built);
  if (stays(app.designTrees, t.length)) return;
  app.designTrees = swap(app.designTrees, treeGroup(t));
  app.designTrees.userData.key = t.length;
}

let boxes; // [x0, y0, x1, y1] of each house
/** The houses, as four walls and a gable roof along the longer side, without the ones that something was built over. A tap on one finds its lot. */
function settle() {
  const D = app.design;
  boxes = boxes || Array.from({ length: D.houses.length / 15 }, (_, h) => D.houses.slice(h * 15, h * 15 + 4).map((v) => v / 10));
  const gone = housesGone(app.P, boxes),
    key = [...gone].sort().join();
  if (stays(app.designHouses, key)) return;
  const walls = acc(),
    roofs = acc();
  for (let h = 0; h < boxes.length; h++) {
    if (gone.has(h)) continue;
    const id = BELOW,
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
  const G = new THREE.Group();
  G.add(mesh(walls, lambert(C.house), { cast: true }), mesh(roofs, lambert(C.roof, { side: THREE.DoubleSide }), { cast: true }));
  app.designHouses = swap(app.designHouses, G);
  G.userData.key = key;
}

const faces = (A, f, id) => {
  const pts = [];
  for (let i = 0; i < f.length; i += 3) pts.push([f[i] / 10, f[i + 1] / 10, f[i + 2] / 10]);
  pushFace(A, pts, true, id);
};
/** The raised park and the buildings that stay, as drawn in the model, without the ones that something was built over. */
function keep() {
  const gone = staysGone(app.P, app.board.stays),
    key = [...gone].join();
  if (stays(app.designStays, key)) return;
  const solid = { now: acc(), grass: acc(), paving: acc() };
  app.design.stays.forEach((s, i) => {
    if (!gone.has(i)) for (const [tag, f] of s.f) faces(solid[!s.park ? 'now' : tag === 'grass' ? 'grass' : 'paving'], f, BELOW);
  });
  const G = new THREE.Group();
  for (const k in solid) if (solid[k].ix.length) G.add(mesh(solid[k], lambert(C[k], { side: THREE.DoubleSide }), { cast: true }));
  app.designStays = swap(app.designStays, G);
  G.userData.key = key;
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
  const rail = acc();
  for (const [, f] of D.rail) faces(rail, f, -1);
  app.railG = mesh(rail, lambert(C.rail3d, { side: THREE.DoubleSide }), { cast: true });
  G.add(app.railG);
  plant();
  settle();
  keep();
}

/** Anything off the lots has the color of paving. */
const zoneColor = (b) => (C[`z${b.zone}`] ? `z${b.zone}` : 'paving');
const colorOf = (b) => (app.S.color === 'zone' ? zoneColor(b) : app.S.color === 'white' ? 'white' : b.deck ? 'deck' : b.changed && !app.cleared ? 'g1' : 'g0');
/** Surface parking. In white, only buildings and decks are white. */
const flatColor = (b) => (app.S.color === 'zone' ? zoneColor(b) : app.S.color === 'white' ? 'paving' : 'deck');
/** Open lots show when the lots are switched on, and always while there is something to do with them. */
export const lotsShown = () => app.S.view === 'plan' || app.S.lots || app.tool !== 'select';

const small = new WeakMap();
/** A lot as a tile, a little inside its lines. */
const tile = (poly) => {
  if (!small.has(poly)) small.set(poly, inset(poly, TILE_GAP));
  return small.get(poly);
};
const striped = new WeakMap();
/** The stripes over a lot that is in two zones at once. */
function stripes(poly) {
  if (!striped.has(poly)) {
    const xs = poly[0].map((p) => p[0] + p[1]),
      ys = poly[0].map((p) => p[1]),
      [lo, hi] = [Math.min(...ys) - 5, Math.max(...ys) + 5],
      bands = [];
    for (let k = Math.min(...xs); k < Math.max(...xs); k += 2 * STRIPE) bands.push([[[k - lo, lo], [k + STRIPE - lo, lo], [k + STRIPE - hi, hi], [k - hi, hi]]]);
    striped.set(poly, common(tile(poly), bands));
  }
  return striped.get(poly);
}

const loops = (polys, y, E = []) => {
  for (const p of polys)
    for (const r of inScene(p)) r.forEach((a, i) => E.push(a[0], y, a[1], r[(i + 1) % r.length][0], y, r[(i + 1) % r.length][1]));
  return E;
};

/** Every lot as a tile. On the plan they have the zone's full color and nothing stands on them. Otherwise only the open ground shows, in a light tint. */
function lots(list) {
  const plan = app.S.view === 'plan',
    by = {},
    near = [],
    far = [],
    T = placed(),
    to = (c) => (by[c] = by[c] || acc());
  for (const c of list) {
    if (!plan && !c.build) {
      loops(c.foot, TILE_Y, far);
      continue;
    }
    const full = plan || app.S.color === 'zone',
      // the festival area is drawn as a park
      color = full ? (c.zone === 'mix' && plan ? 'zT5' : `z${c.zone}`) : `o${c.park && !ZONES[c.zone].build ? 'park' : c.zone}`;
    for (const p of plan ? c.foot : c.free) {
      for (const q of tile(p)) pushFlat(to(color), inScene(q), TILE_Y, c.id);
      loops(tile(p), TILE_Y + 0.1, near);
      if (plan && c.zone === 'mix') for (const q of stripes(p)) pushFlat(to('zcommercial'), inScene(q), TILE_Y + 0.15, c.id);
    }
  }
  for (const k in by) {
    const m = mesh(by[k], lambert(C[k]));
    app.pick.push(m);
    T.add(m);
  }
  T.add(lines(far, C.lot, 0.3), lines(near, C.lot, plan ? 0.35 : 0.8));
  T.updateMatrixWorld(true);
  return T;
}

/** The plan: the lots, the line around the transect, and where the buildings stand. */
function drawPlan(G) {
  const E = [],
    T = placed(),
    feet = [];
  for (const p of app.design.edge) loops([p.map(pairs)], TILE_Y + 0.5, E);
  for (const b of app.P) if (b.into === undefined && !b.cell) loops(b.deck || b.lot ? b.foot : b.layers.filter((l) => !l.y0).flatMap((l) => l.polys), TILE_Y + 0.3, feet);
  const edge = fatLines(E, C.plan, 4);
  edge.material.depthTest = false;
  if (app.S.built) T.add(lines(feet, C.plan, 0.5));
  T.add(edge);
  G.add(lots(app.P.filter((b) => b.cell && b.into === undefined)), T);
}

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
    if (b.lot) for (const p of b.foot) pushFlat(A, inScene(p), b.changed ? MOVED_Y + 0.2 : FLAT_Y, b.id);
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
/** Something drawn over the model for as long as it is needed: 'ghost', 'hover', 'cut', 'limit' or 'merge'. null takes it away. */
export function mark(name, g) {
  app.marks = app.marks || {};
  if (app.marks[name]) drop(app.marks[name]);
  app.marks[name] = g;
  if (g) scene.add(g);
}
/** Lines on the ground around some polygons, seen through anything that stands there. */
export function around(polys, color, { px = 3, y = TILE_Y + 0.4 } = {}) {
  const T = placed(),
    l = fatLines(loops(polys, y), color, px);
  l.material.depthTest = false;
  T.add(l);
  return T;
}
/** A line through something, at a height. */
export function across([p, q], y, color = C.com) {
  const T = placed(),
    [a, b] = [ground(p), ground(q)],
    l = fatLines([a[0], y, a[1], b[0], y, b[1]], color, 4);
  l.material.depthTest = false;
  l.renderOrder = 9;
  T.add(l);
  return T;
}
/** Shows what a drop would put on the board, or nothing. */
export function showGhost(b) {
  const g = b ? masses([b], true) : null;
  if (b) g.add(...designOutline(b).children);
  mark('ghost', g);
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
  if (app.S.view === 'plan') return drawPlan(G);
  plant();
  settle();
  keep();
  app.pick.push(...app.designHouses.children, ...app.designStays.children);
  const here = app.P.filter((b) => b.into === undefined),
    all = here.filter((b) => !b.cell),
    held = (b) => b.id === app.held || (app.lifting && b.under === app.held);
  G.add(masses(all.filter((b) => !held(b))));
  if (lotsShown()) G.add(lots(here.filter((b) => b.cell)));
  app.heldG = app.held == null ? null : masses(all.filter(held));
  if (app.heldG) G.add(app.heldG);
}

/** Shows what is being dragged by ft away from where it was, standing up ft above the ground. The design itself changes when it is let go. */
export function carry(by, up) {
  const b = app.P[app.held],
    [X, Z] = onMap(by), // the group's own place, plus the step
    h = b.lot ? MOVED_Y + 0.3 - (b.changed ? MOVED_Y + 0.2 : FLAT_Y) : up - (b.up || 0);
  for (const g of [app.heldG, app.selG]) g.position.set(X, h, Z);
}

/** The outline of a building, a parking lot or a lot, and of the original lots that a mass stands on. */
export function designOutline(b, { color = C.meas, px = 2, under = false } = {}) {
  if (b.cell) return around(b.foot, color, { px: px + 1 });
  const E = [],
    T = placed(),
    up = b.up || 0;
  if (b.lot) for (const p of b.foot) pushPrism(acc(), inScene(p), FLAT_Y, 2.2, { E });
  for (const l of b.layers) for (const p of l.polys) pushPrism(acc(), inScene(p), up + l.y0, up + l.y1, { E, roof: l.roof });
  T.add(fatLines(E, color, px));
  if (under && app.S.lots && b.cells.length) {
    const l = fatLines(loops(b.cells.flatMap((i) => app.P[i].foot), TILE_Y + 0.4), C.com, px);
    l.material.depthTest = false; // seen through the building that stands on them
    T.add(l);
  }
  return T;
}

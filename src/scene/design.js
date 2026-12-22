// The board: the straight streets of the design, its houses, parks and lots, and the blocks on them, turned to sit on the
// real map.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { common, minus, pairs } from '../layout/clip.js';
import { housesGone, inside, onGround, staysGone, treesLeft } from '../layout/edits.js';
import { grove, parkTrees } from '../layout/grove.js';
import { rimOf, STYLES, styleOf } from '../look/facade.js';
import { faceOf, glassOf } from '../look/skins.js';
import { acc, clearGroup, fatLines, ground, lines, mesh, pushFace, pushFlat, pushPrism, treeGroup } from './geometry.js';
import { C, floorTex, surface } from './materials.js';
import { scene } from './renderer.js';
import { pushShops } from './shops.js';

// Heights of the ground, in ft. They keep the layers apart and make a curb. A look, not a measurement.
export const ROAD_Y = 0.3,
  WALK_Y = 0.8;
const TILE_Y = 0.8, // lots are level with the sidewalk
  COVER_Y = 1; // a zone's color over the paving on a lot that keeps it
const FLAT_Y = 1; // surface parking
const LIFT = new THREE.Color(0x2e2e2e); // keeps white walls in shade light gray. A look, not a measurement
const BELOW = -2; // a tap on this means the lot under it
const STRIPE = 22; // ft. How wide the stripes of a zone drawn in two colors are
/** The zones drawn in two colors: the color under, and the one of the stripes. T2 is between T1 and T3. */
const TWO = { mix: ['zT5', 'zcommercial'], T2: ['zT1', 'zT3'] };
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

/** The ground of the main park, as it is drawn. */
const mainPark = () => app.board.lots.find((l) => l.main).foot;

let trees, kind, held;
const grown = new Map(); // the trees made for each park lot, by its outline
/** Trees for every lot that is a park, other than the main park, which has its own. They keep off the houses and the buildings that stay. */
function parks() {
  const D = app.design;
  kind = kind || parkTrees(trees, [pairs(D.lots.find((l) => l.main).p)]);
  held = held || [...Array.from({ length: D.houses.length / 15 }, (_, h) => D.houses.slice(h * 15, h * 15 + 4).map((v) => v / 10)).map(([x0, y0, x1, y1]) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]), ...app.board.stays.filter((s) => !s.main).flatMap((s) => s.ground)];
  const out = [],
    low = onGround(trees);
  for (const b of app.P)
    if (b.cell && b.into === undefined && b.zone === 'park' && !b.main) {
      const k = JSON.stringify(b.foot);
      if (!grown.has(k)) grown.set(k, b.foot.flatMap((poly) => grove(poly, { ...kind, taken: low, out: held }).map(([x, y, , r, h]) => [x, y, TILE_Y, r, h])));
      out.push(...grown.get(k));
    }
  return out;
}
/** The design's trees and the ones on parks, without the ones where something was built or moved to. */
function plant() {
  const D = app.design;
  trees = trees || Array.from({ length: D.trees.length / 5 }, (_, i) => D.trees.slice(i * 5, i * 5 + 5).map((v, k) => (k > 2 ? v / 10 : v)));
  const more = parks(),
    t = treesLeft([...trees, ...more], app.P, app.plan, !app.loaded, app.parkGone ? mainPark() : null),
    key = `${t.length} ${more.length} ${more[0]?.[0]}`;
  app.treesNow = t;
  if (stays(app.designTrees, key)) return;
  app.designTrees = swap(app.designTrees, treeGroup(t));
  app.designTrees.userData.key = key;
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
  G.add(mesh(walls, surface('house'), { cast: true }), mesh(roofs, surface('roof', { side: THREE.DoubleSide }), { cast: true }));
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
  const gone = staysGone(app.P, app.board.stays, app.parkGone),
    key = [...gone].join();
  if (stays(app.designStays, key)) return;
  const solid = { now: acc(), grass: acc(), paving: acc() };
  app.design.stays.forEach((s, i) => {
    if (!gone.has(i)) for (const [tag, f] of s.f) faces(solid[!s.park ? 'now' : tag === 'grass' ? 'grass' : 'paving'], f, BELOW);
  });
  const G = new THREE.Group();
  for (const k in solid) if (solid[k].ix.length) G.add(mesh(solid[k], surface(k, { side: THREE.DoubleSide }), { cast: true }));
  app.designStays = swap(app.designStays, G);
  G.userData.key = key;
}

const boxed = (polys) => polys.map((p) => [p, [0, 1].flatMap((k) => [Math.min(...p[0].map((c) => c[k])), Math.max(...p[0].map((c) => c[k]))])]);
const over = (list, [x, y]) => list.some(([p, b]) => x >= b[0] && x <= b[1] && y >= b[2] && y <= b[3] && inside(p, [x, y]));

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
  G.add(mesh(side, surface('side')), mesh(land, surface('grass')));
  // streets, then the sidewalk up to the lots, a curb higher. Then what is on the lots that keep theirs
  const shapes = {};
  for (const [key, color, y] of [['road', 'road', ROAD_Y], ['bike', 'bike', ROAD_Y + 0.05], ['walk', 'paving', WALK_Y], ['brick', 'brick', WALK_Y + 0.1], ['drive', 'road', 0.5], ['paving', 'paving', 0.6]]) {
    const A = acc();
    shapes[key] = D.land[key].map((p) => p.map(pairs));
    for (const p of shapes[key]) key === 'walk' ? pushPrism(A, inScene(p), 0, y) : pushFlat(A, inScene(p), y, -1);
    G.add(mesh(A, surface(color)));
  }
  const street = boxed([...shapes.road, ...shapes.bike]);
  for (const k of ['white', 'yellow']) {
    const A = acc();
    for (const q of D.paint[k]) {
      const p = q.map(pairs);
      pushFlat(A, inScene(p), over(street, p[0][0]) ? ROAD_Y + 0.1 : WALK_Y + 0.15, -1);
    }
    G.add(mesh(A, surface('paint-' + k)));
  }
  const rail = acc();
  for (const [, f] of D.rail) faces(rail, f, -1);
  app.railG = mesh(rail, surface('rail3d', { side: THREE.DoubleSide }), { cast: true });
  G.add(app.railG);
  plant();
  settle();
  keep();
}

/** Anything off the lots has the color of paving. */
const zoneColor = (b) => (C[`z${b.zone}`] ? `z${b.zone}` : 'paving');
const colorOf = (b) => (app.S.colors ? zoneColor(b) : b.lot ? (app.S.white ? 'paving' : 'deck') : app.S.white ? 'white' : b.deck ? 'deck' : 'g0');

const striped = new WeakMap();
/** The stripes over a lot of a zone drawn in two colors. They line up from one lot to the next. */
function stripes(poly) {
  if (!striped.has(poly)) {
    const xs = poly[0].map((p) => p[0] + p[1]),
      ys = poly[0].map((p) => p[1]),
      [lo, hi] = [Math.min(...ys) - 5, Math.max(...ys) + 5],
      bands = [];
    for (let k = Math.floor(Math.min(...xs) / (2 * STRIPE)) * 2 * STRIPE; k < Math.max(...xs); k += 2 * STRIPE) bands.push([[[k - lo, lo], [k + STRIPE - lo, lo], [k + STRIPE - hi, hi], [k - hi, hi]]]);
    striped.set(poly, common([poly], bands));
  }
  return striped.get(poly);
}

const loops = (polys, y, E = []) => {
  for (const p of polys)
    for (const r of inScene(p)) r.forEach((a, i) => E.push(a[0], y, a[1], r[(i + 1) % r.length][0], y, r[(i + 1) % r.length][1]));
  return E;
};

/**
 * The lots: the open ground of each as a tile, and the lot lines that no building covers. With the zone colors on, every
 * lot has the color of its zone, and the line around the transect shows.
 */
function lots(list) {
  const by = {},
    near = [],
    far = [],
    T = placed(),
    to = (c) => (by[c] = by[c] || acc()),
    colors = app.S.colors;
  for (const c of list) {
    // the parks along Sunrise stay green until something is built there
    const color = colors ? (TWO[c.zone]?.[0] ?? `z${c.zone}`) : !c.build ? null : c.park ? 'grass' : 'open';
    // the main park's own drawing covers its whole lot, a little lower in places than a zone's color
    if (color && !(c.main && !app.parkGone))
      for (const p of c.build ? c.free : c.foot) {
        const y = colors && !c.build ? COVER_Y : TILE_Y;
        pushFlat(to(color), inScene(p), y, c.id);
        if (colors && TWO[c.zone]) for (const q of stripes(p)) pushFlat(to(TWO[c.zone][1]), inScene(q), y + 0.05, c.id);
      }
    if (app.S.lots && !app.look && !app.drawing && !app.clean)
      for (const [p, q] of c.lines) {
        const [a, b] = [ground(p), ground(q)];
        (c.build ? near : far).push(a[0], TILE_Y + 0.1, a[1], b[0], TILE_Y + 0.1, b[1]);
      }
  }
  for (const k in by) {
    const m = mesh(by[k], surface(k));
    app.pick.push(m);
    T.add(m);
  }
  if (app.loaded) T.add(...drawnGround());
  T.add(lines(far, C.lot, 0.22), lines(near, C.lot, 0.45));
  if (colors) {
    const E = [];
    for (const p of app.design.edge) loops([p.map(pairs)], TILE_Y + 0.5, E);
    T.add(fatLines(E, C.plan, 4));
  }
  T.updateMatrixWorld(true);
  return T;
}

/** The plazas, parking and paint that the Blender model has inside the lots. They come and go with its buildings. */
function drawnGround() {
  const D = app.design.inside;
  return [['road', 'deck', 0.05], ['paving', 'paving', 0.07], ['white', 'paint-white', 0.15], ['yellow', 'paint-yellow', 0.15]]
    .filter(([k]) => D[k]?.length)
    .map(([k, color, y]) => {
      const A = acc();
      for (const p of D[k]) pushFlat(A, inScene(p.map(pairs)), TILE_Y + y, -1);
      return mesh(A, surface(color));
    });
}

// How parking on stilts looks.
const { slab: SLAB, post: POST, grid: GRID } = STYLES.common.deck;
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

const opened = new WeakMap();
/** The slab of one level, with the opening for the ramp. */
function slab(b, p, top) {
  const r = b.ramp;
  // the top one of some decks is closed
  if (!r || (top && !r[4])) return [p];
  const key = r.join();
  if (opened.get(p)?.key !== key) {
    const [x0, y0, x1, y1] = r;
    opened.set(p, { key, polys: minus([p], [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]], true) });
  }
  return opened.get(p).polys;
}

/** Some of the masses, floor by floor, as one group. ghost: see-through, and not there to be tapped. */
function masses(list, ghost = false) {
  const by = {},
    solid = acc(),
    rims = acc(),
    edges = [],
    to = (c) => (by[c] = by[c] || acc()),
    T = placed();
  // real materials, unless the colors are there to say something
  const real = app.look && !app.S.colors && !app.S.white,
    // the line drawing of an exported view shows the same low walls as its render
    walled = real || (app.drawing === 'slim' && !app.S.white);
  for (const b of list) {
    const up = b.up || 0,
      A = to(!real ? colorOf(b) : b.lot ? 'road' : b.deck ? 'concrete' : faceOf(b));
    if (b.lot) for (const p of b.foot) pushFlat(A, inScene(p), FLAT_Y, b.id);
    for (const l of b.layers)
      for (const p of l.polys) {
        if (!b.deck) {
          const style = STYLES[styleOf(b)];
          // a style without shops has windows on its ground floor, like on the floors above
          if (real && l.y0 === 0 && !up && style.shop) pushShops(to, p, l.y0, l.y1, { id: b.id, style, wall: faceOf(b), glass: glassOf(b), walk: TILE_Y, roof: l.roof });
          else pushPrism(A, inScene(p), up + l.y0, up + l.y1, { fh: l.y1 - l.y0, id: b.id, E: edges, roof: l.roof, windows: real ? style : undefined });
          continue;
        }
        // parking is open: a slab on stilts for each level. A tap anywhere between them still finds it
        for (const q of slab(b, p, l.y1 > b.H - 0.5)) pushPrism(A, inScene(q), l.y1 - SLAB, l.y1, { id: b.id, E: edges, under: true });
        if (l.y0 === 0) pushFlat(A, inScene(p), FLAT_Y, b.id);
        // cars drive in on the ground, and the plan does not say where. So only the levels above it have a low wall
        else if (walled) {
          const { wall, thick } = STYLES[styleOf(b)].deck;
          for (const r of rimOf(p, thick)) pushPrism(rims, inScene([r]), l.y0, l.y0 + wall, { id: b.id });
        }
        for (const [x, y] of postsOf(p)) {
          const h = POST / 2;
          if (b.ramp && x > b.ramp[0] && x < b.ramp[2] && y > b.ramp[1] && y < b.ramp[3]) continue;
          pushPrism(A, inScene([[[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h]]]), l.y0, l.y1 - SLAB, { id: b.id, roof: false });
        }
        pushPrism(solid, inScene(p), l.y0, l.y1, { id: b.id });
      }
  }
  for (const k in by) {
    if (!by[k].ix.length) continue;
    const m = mesh(by[k], surface(k, { map: floorTex, ...(k === 'white' && { emissive: LIFT }), ...(ghost && { transparent: true, opacity: 0.8 }) }), { cast: !ghost });
    m.name = k; // which surface it is
    if (!ghost) app.pick.push(m);
    T.add(m);
  }
  if (rims.ix.length) {
    const m = mesh(rims, surface(real ? 'concrete' : 'deck', ghost && { transparent: true, opacity: 0.8 }), { cast: !ghost });
    m.userData.rim = true;
    T.add(m);
  }
  if (solid.ix.length && !ghost) {
    const m = mesh(solid, new THREE.MeshBasicMaterial({ visible: false }));
    app.pick.push(m);
    T.add(m);
  }
  // a line drawing shows every floor
  if (app.drawing) for (const b of list) if (!b.deck) for (const l of b.layers) loops(l.polys, (b.up || 0) + l.y0 + (l.y0 ? 0 : TILE_Y), edges);
  if (!app.look) T.add(lines(edges, C.edge, 0.45));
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
export function around(polys, color, { px = 3, y = TILE_Y + 0.6 } = {}) {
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

/** Everything on the board. What is being dragged or stretched is a group of its own, so it can change alone. */
export function buildDesignScene(G) {
  plant();
  settle();
  keep();
  app.pick.push(...app.designHouses.children, ...app.designStays.children);
  const here = app.P.filter((b) => b.into === undefined),
    all = here.filter((b) => !b.cell),
    held = (b) => b.id === app.held || app.riders.includes(b.id) || (app.lifting && b.under === app.held);
  G.add(masses(all.filter((b) => !held(b))), lots(here.filter((b) => b.cell)));
  app.heldG = app.held == null ? null : masses(all.filter(held));
  if (app.heldG) G.add(app.heldG);
}

/** Shows what is being dragged by ft away from where it was, standing up ft above the ground. The board itself changes when it is let go. */
export function carry(by, up) {
  const b = app.P[app.held],
    [X, Z] = onMap(by); // the group's own place, plus the step
  for (const g of [app.heldG, app.selG]) g.position.set(X, up - (b.up || 0), Z);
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
  // the lots it stands on, where their lines still show, so the block and its lot read as one thing
  if (under && b.cells.length) {
    const L = [];
    for (const i of b.cells) for (const [p, q] of app.P[i].lines) L.push(p, q);
    const l = fatLines(L.flatMap((p) => [ground(p)[0], TILE_Y + 0.4, ground(p)[1]]), color, px);
    T.add(l);
  }
  return T;
}

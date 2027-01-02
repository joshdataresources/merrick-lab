// The board: the straight streets of the design, its houses, parks and lots, and the blocks on them, turned to sit on the
// real map.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { toMap } from '../view/north.js';
import { common, minus, overlap, pairs, polyArea } from '../layout/clip.js';
import { cheeks, points, slopes } from '../layout/corners.js';
import { isInfield } from '../layout/design.js';
import { landmark } from '../look/landmarks.js';
import { groundOf, housesGone, inside, onGround, staysGone, treesLeft } from '../layout/edits.js';
import { round, WALK } from '../layout/garden.js';
import { grove, parkTrees } from '../layout/grove.js';
import { treesIn } from '../layout/parks.js';
import { libraryParking } from '../layout/library.js';
import { seams } from '../layout/seam.js';
import { frontKind, mainOf, rimOf, shopStyle, STYLES, styleOf, useOf } from '../look/facade.js';
import { RIM, rimsOf } from '../look/roofs.js';
import { GATE } from '../layout/gate.js';
import { beside, gateIn, inGate, runsOf, wayIn } from '../look/decks.js';
import { footing, worn } from '../look/ground.js';
import { faceOf, glassOf, parkFace } from '../look/skins.js';
import { frontOf, parkFront, town } from '../look/town.js';
import { behind, besideWall, garageNow, garagesNow, gateNow, atRamp as atNotch, parkingLook, pushFacade, pushLines, pushMatch, pushWayIn, rampNow } from './decks.js';
import { pushRamp } from './ramps.js';
import { facing } from './facing.js';
import { acc, clearGroup, fatLines, ground, lines, mesh, pushFace, pushFlat, pushPrism, treeGroup } from './geometry.js';
import { allParks, cleared, drawFountains, drawPaths, drawSeats, fountains, lawnIn, lawnOf, lawnsOf, planOf } from './garden.js';
import { C, floorTex, follow, surface } from './materials.js';
import { bushes } from './bushes.js';
import { pushGable } from './homes.js';
import { everything, fence, props } from './props.js';
import { pushDrive, pushHandrails, pushParapet, pushSoil, pushSteps } from './raised.js';
import { scene } from './renderer.js';
import * as life from '../life/life.js';
import { ground as anyOf, roadsFrom } from '../life/roads.js';
import { knock } from '../life/sound.js';
import { pushShops } from './shops.js';

// Heights of the ground, in ft. They keep the layers apart and make a curb. A look, not a measurement.
export const ROAD_Y = 0.3,
  WALK_Y = 0.8,
  /** How high one stands on each kind of ground outside the lots. The bike path is a part of the sidewalk. A ramp goes down from there, see rampAt(). */
  LEVEL = { road: ROAD_Y, bike: WALK_Y, walk: WALK_Y, brick: WALK_Y, ramp: WALK_Y };
const TILE_Y = 0.8, // lots are level with the sidewalk
  COVER_Y = 1; // a zone's color over the paving on a lot that keeps it
const FLAT_Y = 1, // surface parking
  PAINT = 0.12; // its lines are over the floor by this much
const LIFT = new THREE.Color(0x2e2e2e); // keeps white walls in shade light gray. A look, not a measurement
const BELOW = -2; // a tap on this means the lot under it
const STRIPE = 22; // ft. How wide the stripes of a zone drawn in two colors are
/** The zones drawn in two colors: the color under, and the one of the stripes. T2 is between T1 and T3. */
const TWO = { mix: ['zT5', 'zcommercial'], T2: ['zT1', 'zT3'] };
const POP = 420; // ms that a new block takes to come up
const calm = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: true };
let popping = null;
export const HOUSES = ['house', 'house-b', 'house-c', 'house-d'], // houses take turns with a few colors. A look
  ROOFS = ['roof', 'roof-b'];
const inScene = (poly) => poly.map((r) => r.map(ground));

/** A group in the design's axes, placed on the real map. */
export function placed() {
  const g = new THREE.Group(),
    { a, x, y } = app.design.turn;
  g.rotation.y = a;
  g.position.set(x, 0, -y);
  g.updateMatrixWorld();
  return g;
}

/** A point in the design's axes to the scene's [x, z]. */
export function onMap(p) {
  return ground(toMap(app.design.turn, p));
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

let trees, kind, held, under;
const roundOnly = new WeakSet(); // the trees along a street and on a plaza, which are all round ones on the map
/** Whether a tree stands on the sidewalk of a street. */
function atStreet([x, y]) {
  return app.design.ways.some(([, flat, walks]) => {
    const p = pairs(flat),
      side = Math.max(...walks.filter(Boolean).map((s) => s[1])) + 4;
    return p.slice(1).some((b, i) => {
      const a = p[i],
        [u, v] = [b[0] - a[0], b[1] - a[1]],
        t = Math.max(0, Math.min(1, ((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v || 1)));
      return Math.hypot(x - a[0] - u * t, y - a[1] - v * t) < side;
    });
  });
}
const grown = new Map(); // the trees made for each park lot, by its outline
/** Trees for every lot that is a park, other than the main park, which has its own. They keep off the houses and the buildings that stay. */
function parks() {
  const D = app.design;
  kind = kind || parkTrees(trees, [pairs(D.lots.find((l) => l.main).p)]);
  held = held || [...app.houses, ...app.board.stays.filter((s) => !s.main).flatMap((s) => s.ground)];
  const out = [],
    low = onGround(trees);
  for (const b of app.P)
    if (b.cell && b.into === undefined && b.zone === 'park' && !b.main) {
      // a lot that was made a park has nothing left on it
      // and the trees make room for the fountain and the paths
      const { fountain: f, paths, rings, beds, frames, out: stands } = planOf(b);
      const lawn = lawnOf(b),
        high = lawnIn(b),
        lawns = lawnsOf(b);
      if (b.kind) {
        const k = JSON.stringify([b.foot, b.kind, b.seed, frames, paths, rings, beds, stands, lawns]);
        if (!grown.has(k)) grown.set(k, treesIn(b.foot, b, { usual: kind, taken: low, paved: paths, out: stands, rings, beds, frames }).map(([x, y, , r, h]) => [x, y, high([x, y]), r, h]));
        if (b.kind === 'plaza') for (const t of grown.get(k)) roundOnly.add(t);
        out.push(...grown.get(k));
        continue;
      }
      const ways = [...paths, ...(f ? [round(f.at, app.board.fountain.r * f.s + WALK)] : [])],
        k = JSON.stringify([b.foot, !!b.bare, ways, stands, lawns]);
      if (!grown.has(k)) grown.set(k, b.foot.flatMap((poly) => grove(poly, { ...kind, taken: low, out: [...(b.bare ? [] : held), ...ways, ...(lawn > TILE_Y ? stands : [])] }).map(([x, y, , r, h]) => [x, y, high([x, y]), r, h])));
      out.push(...grown.get(k));
    }
  return out;
}
/** The design's trees and the ones on parks, without the ones where something was built or moved to. */
function plant() {
  const D = app.design;
  if (!trees) {
    trees = Array.from({ length: D.trees.length / 5 }, (_, i) => D.trees.slice(i * 5, i * 5 + 5).map((v, k) => (k > 2 ? v / 10 : v)));
    for (const t of trees) if (atStreet(t)) roundOnly.add(t);
  }
  const more = parks(),
    out = cleared(app.fountains),
    // the ground of the parks that are gone, the main one and the ones that were erased
    bare = [...(app.parkGone ? mainPark() : []), ...app.P.filter((c) => c.cell && c.into === undefined && c.cleared).flatMap((c) => c.foot)],
    left = (list, plan) => treesLeft(list, app.P, plan, !app.loaded, bare.length ? bare : null),
    // a raised park has its trees on its own lawn, so they stay when the deck that was drawn there is gone
    t = [...left(trees, app.plan), ...left(more, [])].filter((x) => !out(x)),
    key = `${t.length} ${more.length} ${more[0]?.[0]} ${app.P.filter((c) => c.trees === false).map((c) => c.id)} ${app.fountains.map((f) => f.at)} ${JSON.stringify([app.paths, app.gazebos, app.benches, more])}`;
  app.treesNow = t;
  if (stays(app.designTrees, key)) return;
  app.designTrees = swap(app.designTrees, treeGroup(t, (x) => roundOnly.has(x)));
  if (app.look) {
    const land = (...keys) => anyOf(keys.flatMap((k) => D.land[k].map((p) => p.map(pairs))));
    under = under || { paved: land('walk', 'brick', 'paving'), street: land('road', 'bike', 'drive') };
    app.designTrees.add(footing(t, under, WALK_Y));
  }
  app.designTrees.userData.key = key;
}

/** The houses, as four walls and a gable roof along the longer side, without the ones that something was built over. A tap on one finds its lot. */
function settle() {
  const D = app.design,
    gone = app.housesGone,
    key = [...gone].sort().join();
  if (stays(app.designHouses, key)) return;
  const kinds = HOUSES.map(() => acc()),
    tops = ROOFS.map(() => acc());
  for (let h = 0; h < boxes.length; h++) {
    if (gone.has(h)) continue;
    const id = BELOW,
      walls = kinds[(h * 7) % HOUSES.length],
      roofs = tops[(h * 5) % ROOFS.length],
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
  HOUSES.forEach((c, i) => G.add(mesh(kinds[i], surface(c), { cast: true })));
  ROOFS.forEach((c, i) => G.add(mesh(tops[i], surface(c, { side: THREE.DoubleSide }), { cast: true })));
  app.designHouses = swap(app.designHouses, G);
  G.userData.key = key;
}

const faces = (A, f, id) => {
  const pts = [];
  for (let i = 0; i < f.length; i += 3) pts.push([f[i] / 10, f[i + 1] / 10, f[i + 2] / 10]);
  pushFace(A, pts, true, id);
};
/** Whether a face stands upright and is higher than a step: the walls that hold a lawn up are not lawn. */
const wall = (f) => {
  const h = f.filter((_, i) => i % 3 === 2);
  return Math.max(...h) - Math.min(...h) > 50 && Math.abs(facing(Array.from({ length: f.length / 3 }, (_, i) => f.slice(i * 3, i * 3 + 3)))[2]) < 0.1;
};
/** The buildings that stay, each by its number: the parts it is made of. They are worked out once. */
const known = new Map();
const partsOf = (i) => known.get(i) || known.set(i, landmark(app.design.stays[i].is, app.design.stays[i].f)).get(i);
/**
 * The raised park as drawn in the model, and the school, the churches and the others after the pictures of them, without the
 * ones that something was built over. Plain massing has them in one gray, and like a line drawing without their windows.
 */
function keep() {
  const gone = (app.gone = staysGone(app.P, app.board.stays, app.parkGone)),
    { stay, drawn } = app.board.fountain, // a park of its own can have it, or not
    plain = !!(app.S.white || app.S.colors || app.S.uses),
    key = `${[...gone]} ${!!app.look} ${plain} ${!!app.drawing}`;
  if (stays(app.designStays, key)) return;
  const solid = new Map(),
    to = (k) => solid.get(k) || solid.set(k, acc()).get(k);
  app.design.stays.forEach((s, i) => {
    if (gone.has(i)) return;
    if (s.is) for (const { m, p, thin } of partsOf(i)) thin && (plain || app.drawing) ? 0 : pushFace(to(plain ? 'now' : m), p, false, BELOW);
    else for (const [k, [tag, f]] of s.f.entries()) if (i !== stay || !drawn.has(k)) faces(to(tag === 'grass' && !(app.look && wall(f)) ? 'grass' : 'paving'), f, BELOW);
  });
  const G = new THREE.Group();
  for (const [k, A] of solid) G.add(mesh(A, surface(k, { side: THREE.DoubleSide }), { cast: true }));
  // the railings are left out where everything is plain, and they can't be tapped
  const rails = plain || app.drawing ? [] : app.board.stays.flatMap((s, i) => (gone.has(i) ? [] : (s.rails ?? [])));
  if (rails.length) G.add(fence(rails));
  app.designStays = swap(app.designStays, G);
  G.userData.key = key;
}

let boxes; // [x0, y0, x1, y1] of each house
/** Which houses are gone now. */
function count() {
  const { houses: h } = app.design;
  boxes = boxes || Array.from({ length: h.length / 15 }, (_, i) => h.slice(i * 15, i * 15 + 4).map((v) => v / 10));
  app.houses = app.houses || boxes.map(([x0, y0, x1, y1]) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]);
  app.housesGone = housesGone(app.P, boxes);
}

/** The paths, the fountains, the gazebos and the benches in the parks. */
function splash() {
  const list = allParks(),
    plans = list.map(planOf);
  app.fountains = fountains();
  app.paths = plans.flatMap((p) => p.paths);
  app.gazebos = plans.map((p) => p.gazebo).filter(Boolean);
  app.benches = plans.flatMap((p) => p.benches);
  app.bushes = plans.flatMap((p) => p.bushes);
  const way = JSON.stringify([app.paths, list.map((c) => [c.kind, lawnsOf(c)])]);
  if (!stays(app.designPaths, way)) {
    app.designPaths = swap(app.designPaths, drawPaths(list, BELOW));
    app.designPaths.userData.key = way;
  }
  const seats = JSON.stringify([app.gazebos, app.benches]);
  if (!stays(app.designSeats, seats)) {
    app.designSeats = swap(app.designSeats, drawSeats(app.benches, app.gazebos, BELOW));
    app.designSeats.userData.key = seats;
  }
  // like the ones on a roof, they are not in a line drawing, and a depth picture leaves them out
  const low = JSON.stringify([!app.drawing && app.bushes, !!app.look]);
  if (!stays(app.designBushes, low)) {
    const G = new THREE.Group();
    if (app.bushes.length && !app.drawing) G.add(bushes(app.bushes));
    app.designBushes = swap(app.designBushes, G);
    app.designBushes.userData.key = low;
  }
  const key = JSON.stringify([app.fountains, app.gone.has(app.board.fountain.stay)]);
  if (stays(app.designFountains, key)) return;
  app.designFountains = swap(app.designFountains, drawFountains(app.fountains, BELOW));
  app.designFountains.userData.key = key;
}

const boxed = (polys) => polys.map((p) => [p, [0, 1].flatMap((k) => [Math.min(...p[0].map((c) => c[k])), Math.max(...p[0].map((c) => c[k]))])]);
const over = (list, [x, y]) => list.some(([p, b]) => x >= b[0] && x <= b[1] && y >= b[2] && y <= b[3] && inside(p, [x, y]));

let ways; // the lanes, which the wear of the streets follows
/** How the streets are worn, for the Render look. It lies over the paint too. */
function wearOf(D, { road, walk, bike, brick }) {
  const frame = D.base.map((v) => v / 10),
    onRoad = anyOf(road);
  ways = ways || roadsFrom(D.ways, frame, onRoad);
  return worn(ways, road, { road: onRoad, walk: anyOf([...walk, ...bike, ...brick]), frame }, { road: ROAD_Y + 0.13, walk: WALK_Y + 0.02 });
}

let slope;
/** How high a ramp at a street corner is at a point, in ft, or null where there is none. */
export function rampAt(p) {
  slope = slope || slopes(app.design.ramps);
  const h = slope(p);
  return h === null ? null : ROAD_Y + h * (WALK_Y - ROAD_Y);
}
/** Whether a ramp goes on from a side of the sidewalk, which is not a curb there. at: its middle, in the scene. */
const atRamp = ([x, z]) => [[0.15, 0], [-0.15, 0], [0, 0.15], [0, -0.15]].some(([u, v]) => rampAt([x + u, v - z]) !== null);

/** A face of a ramp as triangles, because some go around the bike path. */
function pieces(f) {
  const p = points(f);
  return THREE.ShapeUtils.triangulateShape(p.map(([x, y]) => new THREE.Vector2(x, y)), []).map((t) => t.map((i) => p[i]));
}
/** The ramps, with the strips that one feels underfoot. */
function pushRamps(walk, bike) {
  const R = app.design.ramps,
    strips = acc(),
    put = (A, list, more = 0) => list.forEach((p) => pushFace(A, p.map(([x, y, h]) => [x, y, ROAD_Y + h * (WALK_Y - ROAD_Y) + more]), true));
  // something lies under them, or the grass would show between two of their faces. Far enough down that it does not show through
  for (const p of app.design.land.ramp) pushFlat(walk, inScene(p.map(pairs)), 0.05, -1);
  for (const f of R.walk) put(walk, pieces(f));
  for (const f of R.bike) put(bike, pieces(f));
  for (const f of R.strip) put(strips, pieces(f), 0.06);
  put(walk, cheeks(R));
  return mesh(strips, surface('tactile'), { order: 2 });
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
  pushFlat(land, slab, 0, -1);
  if (app.drawing) {
    // nothing is around the board in a line drawing, so there it is a slab
    pushPrism(side, slab, -app.half * 0.03, -0.5);
    G.add(mesh(side, surface('side')));
  }
  G.add(mesh(land, surface('grass'), { order: 5 }));
  // streets, then the sidewalk up to the lots with the bike path in it, a curb higher. Then what is on the lots that keep theirs
  const shapes = {},
    layers = {},
    COLOR = { road: 'road', bike: 'bike', walk: 'paving', brick: 'brick', drive: 'road', paving: 'paving' },
    clay = acc();
  for (const [key, y] of [['road', ROAD_Y], ['bike', LEVEL.bike], ['walk', WALK_Y], ['brick', WALK_Y + 0.1], ['drive', 0.5], ['paving', 0.6]]) {
    const A = acc();
    shapes[key] = D.land[key].map((p) => p.map(pairs));
    for (const p of shapes[key]) key === 'walk' || key === 'bike' ? pushPrism(A, inScene(p), 0, y, { skip: atRamp }) : pushFlat(key === 'paving' && isInfield(p) ? clay : A, inScene(p), y, -1);
    // the path goes on under the edge of the sidewalk, or the ground would show between the two
    if (key === 'bike') for (const p of seams(shapes.bike, D.land.walk.map((q) => q.map(pairs)))) pushPrism(A, inScene(p), 0, y - 0.02);
    layers[key] = A;
  }
  G.add(pushRamps(layers.walk, layers.bike));
  for (const key in layers) G.add(mesh(layers[key], surface(COLOR[key]), { order: { road: 4, drive: 2, paving: 2 }[key] || 3 }));
  G.add(mesh(clay, surface('infield'), { order: 2 }));
  const street = boxed(shapes.road);
  for (const k of ['white', 'yellow']) {
    const A = acc();
    for (const q of D.paint[k]) {
      const p = q.map(pairs);
      pushFlat(A, inScene(p), over(street, p[0][0]) ? ROAD_Y + 0.1 : WALK_Y + 0.15, -1);
    }
    G.add(mesh(A, surface('paint-' + k), { order: 1 }));
  }
  if (app.look) G.add(wearOf(D, shapes));
  const rail = acc();
  for (const [, f] of D.rail) faces(rail, f, -1);
  // the tracks are drawn a little past the edge
  app.railG = mesh(rail, surface('rail3d', { side: THREE.DoubleSide, past: true }), { cast: true });
  G.add(app.railG);
  fill();
}
/** What stands on the ground, without what something was built over. */
function fill() {
  count();
  keep();
  splash();
  plant();
  settle();
}

/** Anything off the lots has the color of paving. */
const zoneColor = (b) => (C[`z${b.zone}`] ? `z${b.zone}` : 'paving');
/** The zones show their colors, other than while the floors have the colors of their uses. */
const zoned = () => app.S.colors && !app.S.uses;
/** The plain color of a mass, or of one floor of it. A deck is parking all through. */
const colorOf = (b, l) => (app.S.uses ? `u${useOf(b, l)}` : app.S.colors ? zoneColor(b) : b.lot ? (app.S.white ? 'paving' : 'deck') : app.S.white ? 'white' : b.deck || l?.use === 'parking' ? 'deck' : 'g0');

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

const wholeLines = (c) => c.foot.flatMap((p) => p.flatMap((r) => r.map((a, i) => [a, r[(i + 1) % r.length]])));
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
    colors = zoned(),
    // while the lots are worked on, each one shows whole, also under the block on it
    bare = app.S.layer === 'lot' && !app.clean && !app.drawing,
    homes = new Set(app.P.filter((b) => b.home && b.into === undefined).flatMap((b) => b.cells));
  for (const c of list) {
    // a T2 lot is the yard of its house, not ground that waits for a building. A home elsewhere gets a yard too
    const open = c.build && c.zone !== 'T2';
    // the parks along Sunrise stay green until something is built there
    const color = colors ? (TWO[c.zone]?.[0] ?? `z${c.zone}`) : c.bare ? 'grass' : !open ? null : c.park || homes.has(c.id) ? 'grass' : 'open';
    // the main park's own drawing covers its whole lot, a little lower in places than a zone's color
    if (color && !(c.main && !app.parkGone))
      for (const [p, g] of ((g) => [...(open && !bare ? c.free : (g?.foot ?? c.foot)).map((p) => [p, g]), ...(g?.low ?? []).map((p) => [p])])(garageNow(c))) {
        // over the parking under it, where there is some
        const y = (colors && !open ? COVER_Y : TILE_Y) + (g ? g.top - TILE_Y : 0);
        pushFlat(to(color), inScene(p), y, c.id);
        if (colors && TWO[c.zone]) for (const q of stripes(p)) pushFlat(to(TWO[c.zone][1]), inScene(q), y + 0.05, c.id);
      }
    if ((app.S.lots || bare) && (!app.look || bare) && !app.drawing && !app.clean)
      for (const [p, q] of bare ? wholeLines(c) : c.lines) {
        const [a, b] = [ground(p), ground(q)];
        (open ? near : far).push(a[0], TILE_Y + 0.1, a[1], b[0], TILE_Y + 0.1, b[1]);
      }
  }
  for (const k in by) {
    const m = mesh(by[k], surface(k), { order: 1 });
    app.pick.push(m);
    T.add(m);
  }
  const paint = acc();
  for (const { p, lot } of libraryParking(app.design.parking, app.P).lines) pushFlat(paint, inScene(p), lot ? 0.6 : ROAD_Y + 0.1, -1);
  T.add(mesh(paint, surface('paint-white'), { order: 1 }));
  if (app.loaded) T.add(...drawnGround());
  const drawn = [lines(far, C.lot, bare ? 0.4 : 0.22), lines(near, C.lot, bare ? 0.75 : 0.45)];
  // they show through the blocks that stepped back
  if (bare) ((drawn[1].material.depthTest = false), (drawn[1].renderOrder = 4));
  T.add(...drawn);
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

/** Whether a floor hangs over the one under it, so its underside shows. */
const overhangs = (b, l) => l.y0 > 0 && !b.layers.some((m) => m.polys === l.polys && Math.abs(m.y1 - l.y0) < 0.01);

const opened = new WeakMap();
/** An outline of a deck without its ramp. */
function without(p, r) {
  if (!r) return [p];
  const key = r.cut.join();
  if (opened.get(p)?.key !== key) opened.set(p, { key, polys: minus([p], [[r.cut]], true).filter((q) => polyArea(q) > 5) });
  return opened.get(p).polys;
}

/** What the windows of a building know it by at night: a number of its own, from 0 to 1, and 1 more for offices. It stays the same. */
const homeOf = (id) => ((Math.imul(id + 1, 2654435761) >>> 0) / 2 ** 32) * 0.999 + (app.P[id] && mainOf(app.P[id]) === 'offices' ? 1 : 0);
/** How much of a building shows while the lots are worked on, and of the others while one is shaped. */
const FAINT = { lots: 0.34, others: 0.3 };
/** Whether the blocks have fronts: real ones in the Render look, painted ones in the usual view. The white look, the colors of zones and uses, and line drawings show plain massing. */
export const fronted = () => !app.S.colors && !app.S.white && !app.S.uses && !app.drawing;

const onRamp = (r, p) => (([s, d]) => s > 0 && s < r.l && d > -1 && d < r.w)(r.of(p));
/** The stilts under one outline of a level, other than in the opening of a ramp or where the cars drive in. */
function pushPosts(A, p, y0, y1, id, r, gate) {
  const h = POST / 2;
  for (const [x, y] of postsOf(p)) if (!(r && onRamp(r, [x, y])) && !(gate && inGate([x, y], gate))) pushPrism(A, inScene([[[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h]]]), y0, y1, { id, roof: false });
}
/** The floor on the ground, other than where the cars drive in, which is level with the sidewalk. */
const floorOf = (p, gate) => (gate && gateIn(p, gate) ? minus([p], [wayIn(p, gate)], true) : [p]);
/** The edge of the ground of a deck, which is a little higher than the sidewalk. */
const pushCurb = (A, p, id, gate, ramp) => rimOf(p, 0.5).filter((r) => !ramp || !atNotch(ramp, 0.5)(r)).flatMap((r) => beside(r, gate, GATE.jamb)).forEach((r) => pushPrism(A, inScene([r]), 0, STYLES.common.deck.curb, { id }));
/** Whether the wall of a building goes on around some parking, down to the ground. */
/** How far the curb is from an opening in a wall, in ft. */
function curbOf({ line: [p, q], n }) {
  const onRoad = (roadAt ??= anyOf(app.design.land.road.map((r) => r.map(pairs))));
  let d = 0;
  while (d < 60 && ![p, q].some(([x, y]) => onRoad([x + n[0] * d, y + n[1] * d]))) d += 0.25;
  return d;
}
let roadAt;
const matched = ({ kind }) => kind === 'match' || kind === 'windows';
/** What goes around some levels of parking with one outline. to: gives the triangles for a surface by its name. look: from parkingLook(). wall: what a line drawing has in place of the wall of a building. */
function clad(to, poly, floors, look, { wall, ...how }) {
  const { kind, style, slats, size, of, show } = look,
    o = { ...how, coarse: !!app.drawing, size, of, show, ...(slats && { slats }), ...(matched(look) && { style, slats, wall: app.drawing ? wall : (app.look ? parkFace : parkFront)(look) }) };
  if (kind === 'windows') pushMatch(to, poly, floors, o);
  else pushFacade(to, poly, floors, kind, o);
}
/**
 * A parking floor in a building: open all around like a level of a deck, with the same slab and stilts, and dark inside. How
 * cars get up there is not drawn, as the plan does not say. front: what is around it, { to, look, gate, wall } as in clad(). low:
 * the triangles of a plain solid base in place of that, or nothing for neither.
 */
function openFloor(A, dark, p, l, up, { id, E, under, front, low }) {
  const street = l.y0 === 0 && !up,
    [y0, y1] = [up + l.y0, up + l.y1],
    top = y1 - SLAB,
    { base, thick } = STYLES.common.deck;
  for (const q of front ? behind(p, front.look.kind) : [p]) {
    pushPrism(A, inScene(q), top, y1, { id, E, roof: l.roof });
    pushFlat(dark, inScene(q), top, id, -1);
    // a hair over the roof of the floor under it, where that one is bigger
    if (!street) pushFlat(dark, inScene(q), y0 + 0.1, id);
  }
  if (street) for (const q of floorOf(p, front?.gate)) pushFlat(dark, inScene(q), FLAT_Y, id);
  if (under) pushFlat(A, inScene(p), y0, id, -1);
  if (front) {
    clad(front.to, p, [{ y0, y1 }], front.look, { id, street, gate: front.gate, wall: front.wall });
    if (street && !app.drawing && !matched(front.look)) pushCurb(front.to('deckstone'), p, id, front.gate);
  } else if (low && !street) for (const r of rimOf(p, thick)) pushPrism(low, inScene([r]), y0, y0 + base, { id });
  pushPosts(A, p, y0, top, id, null, front?.gate);
}

/**
 * Some of the masses, floor by floor, as one group. ghost: see-through, and not there to be tapped. faint: how much of them
 * shows, when something else is worked on.
 */
function masses(list, ghost = false, faint = 1) {
  const by = {},
    solid = acc(),
    rims = {}, // the facades and the low walls of parking and its painted lines, by their surface. A depth picture leaves them out
    whole = {}, // and in a line drawing the plain slabs, up to the outline, which are only in the depth
    edges = [],
    to = (c) => (by[c] = by[c] || acc()),
    rim = (c) => (rims[c] = rims[c] || acc()),
    mass = (c) => (whole[c] = whole[c] || acc()),
    T = placed();
  // real materials, unless the colors are there to say something
  const plain = (b, l) => (faint < 1 && !app.S.colors && !app.S.uses ? 'white' : colorOf(b, l)),
    real = app.look && fronted() && faint === 1,
    painted = !app.look && fronted() && !ghost && faint === 1,
    // the line drawing of an exported view shows the big parts of the same facades as its render
    walled = !ghost && (real || painted || (app.drawing === 'slim' && !app.S.white));
  for (const b of list) {
    const up = b.up || 0,
      // what steps back is a plain white block
      A = !b.deck && !b.lot ? null : to(!real ? plain(b) : b.lot ? 'road' : 'concrete');
    if (b.lot)
      for (const p of b.foot) {
        pushFlat(A, inScene(p), FLAT_Y, b.id);
        if (walled && !app.drawing) pushLines(rim('paint-white'), b, p, FLAT_Y + PAINT);
      }
    const gate = walled && gateNow(b),
      look = b.deck && walled && parkingLook(b, b.layers[0]),
      // one along a side is a part of the facade, so plain massing has only the one inside
      ramp = b.deck && !b.drawn ? rampNow(b) : null,
      aside = ramp?.on === 'side' ? ramp : null,
      hole = aside && !walled ? null : ramp;
    if (look)
      for (const { poly, floors } of runsOf(b.layers)) {
        const top = floors[floors.length - 1].y1,
          over = b.layers.filter((l) => Math.abs(l.y0 - top) < 0.01).flatMap((l) => l.polys),
          // cars park on the part that the next level steps back from too
          open = top > b.H - 0.5 || overlap([poly], over) < polyArea(poly) - 25,
          // what stands on it: its own next level where that is smaller, and a building on the roof
          built = [...over, ...(top > b.H - 0.5 ? app.P.filter((o) => !o.cell && o.into === undefined && o.under === b.id).flatMap(groundOf) : [])];
        // the walls of the main park are in its drawing
        if (!b.drawn) for (const q of without(poly, aside)) clad(rim, q, floors, look, { id: b.id, street: floors[0].y0 === 0, gate, roof: open && !b.covered, built, wall: 'deck', ...(aside && { ramp: aside }) });
      }
    if (hole) {
      const how = { body: app.look && walled ? 'concrete' : 'deck', base: FLAT_Y };
      if (!walled) pushRamp(() => A, b, hole, how);
      else if (app.drawing) {
        pushRamp(() => rim('deck'), b, hole, how);
        if (!aside) pushRamp(() => mass('deck'), b, hole, how);
      } else pushRamp(rim, b, hole, { ...how, paint: true, road: real ? (top) => (top ? 'decktop' : 'deckfloor') : null });
    }
    if (b.covered && !b.drawn) {
      pushSoil(A, b, edges);
      if (walled) pushParapet(rim(app.drawing ? 'deck' : real ? 'concrete' : 'deck'), b);
      if (b.steps) {
        pushSteps(A, b, edges);
        if (walled && !app.drawing) pushHandrails(rim('deckrail'), b);
      }
    }
    for (const l of b.layers)
      for (const p of l.polys) {
        if (!b.deck) {
          const kind = frontKind(b, l),
            style = STYLES[styleOf(b, l)],
            under = overhangs(b, l);
          if (kind === 'parking') {
            const c = real ? 'concrete' : painted ? 'deck' : plain(b, l),
              in_ = faint < 1 || ghost || c === 'white' ? c : 'inside',
              front = walled && { to: rim, look: parkingLook(b, l), gate: l.y0 === 0 && !up && gate, wall: c };
            if (front && app.drawing) {
              openFloor(mass(c), mass(in_), p, l, up, { id: b.id, under });
              openFloor(rim(c), rim(in_), p, l, up, { id: b.id, under, front });
            } else openFloor(to(c), to(in_), p, l, up, { id: b.id, E: edges, under, front, low: !app.drawing && rim(c) });
            pushPrism(solid, inScene(p), up + l.y0, up + l.y1, { id: b.id });
            continue;
          }
          const way = l.y0 === 0 && !up && gate && gateIn(p, gate),
            skin_ = real ? faceOf(b, l) : painted ? frontOf(b, l) : plain(b, l),
            gap = way && pushWayIn(rim, p, l, gate, { id: b.id, wall: skin_, style: styleOf(b, l), coarse: !!app.drawing });
          if (way) pushPrism(solid, inScene(p), 0, l.y1, { id: b.id });
          if (way && app.drawing) {
            // the opening is only in the lines of a drawing
            pushPrism(mass(skin_), inScene(p), 0, l.y1, { id: b.id, roof: l.roof });
            pushPrism(rim(skin_), inScene(p), 0, l.y1, { id: b.id, roof: l.roof, gap });
          } else if (real && kind !== 'windows') pushShops(to, p, up + l.y0, up + l.y1, { id: b.id, style: shopStyle(styleOf(b, l)), wall: faceOf(b, l), glass: glassOf(b, l), walk: kind === 'shops' ? TILE_Y : up + l.y0, roof: l.roof, doors: kind === 'shops', under, single: !!b.single, gap });
          else pushPrism(to(skin_), inScene(p), up + l.y0, up + l.y1, { fh: l.y1 - l.y0, id: b.id, E: edges, roof: l.roof, windows: real || painted ? style : undefined, under, gap: gap || undefined });
          continue;
        }
        // parking is open: a slab on stilts for each level. A tap anywhere between them still finds it
        const last = l.y1 > b.H - 0.5,
          // a park is over the last one
          top = last && !b.covered,
          roofed = last && b.covered,
          thick = b.slab ?? SLAB,
          // the next level, where it has another outline than this one, and where this one hangs over the level under it
          over = b.layers.filter((m) => Math.abs(m.y0 - l.y1) < 0.01).flatMap((m) => m.polys),
          steps = !top && !over.some((q) => Math.abs(overlap([p], [q]) - polyArea(p)) + Math.abs(polyArea(q) - polyArea(p)) < 25),
          out = (polys) => (overhangs(b, l) ? minus(polys, b.layers.filter((m) => Math.abs(m.y1 - l.y0) < 0.01).flatMap((m) => m.polys), true).filter((q) => polyArea(q) > 5) : []),
          // the plain massing of a drawing keeps the whole outline
          plate = (B, polys, E, r = hole) => {
            for (const q of polys.flatMap((x) => without(x, r))) pushPrism(B, inScene(q), l.y1 - thick, l.y1, { id: b.id, E, under: true });
            for (const q of out(polys)) pushPrism(B, inScene(q), l.y0 - thick, l.y0, { id: b.id, E, under: true });
          };
        if (!walled) plate(A, [p], edges);
        else {
          const { kind } = look,
            back = b.drawn ? [p] : behind(p, kind);
          if (app.drawing) (plate(mass('deck'), [p], undefined, aside ? null : hole), plate(rim('deck'), back));
          else {
            plate(A, back, edges);
            if (real) for (const q of out(back)) pushFlat(rim('deckfloor'), inScene(q), l.y0 + PAINT / 2, b.id);
            // white lines hardly show on pale concrete
            if (real && !roofed) for (const q of back.flatMap((r) => without(r, hole))) pushFlat(rim(top ? 'decktop' : 'deckfloor'), inScene(q), l.y1 + PAINT / 2, b.id);
            if (!roofed) pushLines(rim('paint-white'), b, p, l.y1 + PAINT, { roof: top, over: steps ? over : [] });
            if (steps) for (const q of over) pushLines(rim('paint-white'), b, q, l.y1 + PAINT);
            if (l.y0 === 0) {
              pushLines(rim('paint-white'), b, p, FLAT_Y + PAINT, { gate });
              if (!matched(look) && !b.drawn) for (const q of without(p, aside)) pushCurb(rim(real ? 'concrete' : 'deck'), q, b.id, gate, aside);
            }
          }
        }
        // the opening is a part of the facade, so the plain massing in a depth picture has its floor and its stilts there
        const ground = (B, F, way, r = hole) => {
          if (l.y0 === 0) for (const q of b.drawn ? [p] : floorOf(p, way)) pushFlat(F, inScene(q), FLAT_Y, b.id);
          if (b.drawn && way) pushDrive(F, to(app.look ? 'road' : 'deck'), b, curbOf(way));
          pushPosts(B, p, l.y0, l.y1 - thick, b.id, r, l.y0 === 0 && way);
        };
        if (walled && app.drawing) (ground(mass('deck'), mass('deck'), undefined, aside ? null : hole), ground(rim('deck'), rim('deck'), gate));
        else ground(A, real ? rim('deckfloor') : A, gate);
        if (!b.drawn) pushPrism(solid, inScene(p), l.y0, b.covered && last ? b.top : l.y1, { id: b.id });
      }
  }
  for (const b of list)
    if (b.home) {
      const l = b.layers[b.layers.length - 1];
      pushGable(b, (b.up || 0) + b.H, { walls: to(real ? faceOf(b, l) : painted ? frontOf(b, l) : plain(b, l)), roof: to(real || painted ? ROOFS[b.id % ROOFS.length] : plain(b, l)), E: edges, id: b.id });
    }
  // the walls go on over the roof as a low rim with stone on it. No height counts it
  if (real || painted)
    for (const b of list)
      if (!b.deck && !b.lot)
        for (const { l, poly, ring, cap, y } of rimsOf(b)) {
          const up = (b.up || 0) + y,
            top = up + RIM.high - RIM.cap;
          pushPrism(rim(real ? faceOf(b, l) : frontOf(b, l)), [ring.map(ground)], up, top, { id: b.id, roof: false, fh: RIM.high, bare: besideWall(poly, ring, STYLES[styleOf(b, l)]) });
          pushPrism(rim('deckstone'), [cap.map(ground)], top, up + RIM.high, { id: b.id, under: true });
        }
  for (const k in by) {
    if (!by[k].ix.length) continue;
    const thin = ghost ? 0.8 : faint,
      clear = thin < 1 && { transparent: true, opacity: thin };
    const m = mesh(by[k], painted && /^(front|shops|single|store|park) /.test(k) ? town(k) : surface(k, { map: floorTex, ...(k === 'white' && { emissive: LIFT }), ...clear }), { cast: thin === 1, seed: real && k.startsWith('face ') && homeOf });
    m.name = k; // which surface it is
    if (!ghost) app.pick.push(m);
    T.add(m);
  }
  for (const k in rims) {
    if (!rims[k].ix.length) continue;
    const thin = ghost ? 0.8 : faint;
    const m = mesh(rims[k], painted && /^(front|shops|single|store|park) /.test(k) ? town(k) : surface(k, { ...(k === 'white' && { emissive: LIFT }), ...(thin < 1 && { transparent: true, opacity: thin }) }), { cast: thin === 1 && k !== 'paint-white' });
    m.name = k;
    m.userData.rim = true;
    T.add(m);
  }
  for (const k in whole) {
    const m = mesh(whole[k], surface(k));
    m.userData.mass = true;
    T.add(m);
  }
  if (solid.ix.length && !ghost) {
    const m = mesh(solid, new THREE.MeshBasicMaterial({ visible: false }));
    app.pick.push(m);
    T.add(m);
  }
  // a line drawing shows every floor
  if (app.drawing) for (const b of list) if (!b.deck) for (const l of b.layers) loops(l.polys, (b.up || 0) + l.y0 + (l.y0 ? 0 : TILE_Y), edges);
  if (!app.look) T.add(lines(edges, C.edge, faint < 1 ? 0.16 : painted ? 0.2 : 0.45));
  if ((real || painted) && !ghost && faint === 1) T.add(props(list, everything()));
  // put them in place now, so a tap before the next frame finds them
  T.updateMatrixWorld(true);
  return T;
}

const drop = (g) => {
  clearGroup(g);
  if (g.parent) g.parent.remove(g);
};
/** Something drawn over the model for as long as it is needed: 'ghost', 'hover', 'cut', 'limit', 'merge', 'streets' or 'target'. null takes it away. */
export function mark(name, g) {
  app.marks = app.marks || {};
  if (app.marks[name]) drop(app.marks[name]);
  app.marks[name] = g;
  if (g) scene.add(g);
}
/** Some ground filled with a color that lets it show through. */
export function tint(polys, color, opacity = 0.28, y = TILE_Y + 0.55) {
  const T = placed(),
    A = acc();
  for (const p of polys) pushFlat(A, inScene(p), y, -1);
  const m = mesh(A, follow(new THREE.MeshBasicMaterial({ transparent: true, opacity, depthTest: false, depthWrite: false }), (m) => m.color.set(color)));
  m.renderOrder = 6;
  T.add(m);
  return T;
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
  app.selG = app.detail ? null : designOutline(b);
  if (app.selG) scene.add(app.selG);
}

/** The floors that are picked, outlined, with their walls filled in a little. fill: false leaves their windows as they are. */
export function floorsMark(floors, up = 0, fill = true) {
  const E = [],
    A = acc(),
    T = placed();
  for (const l of floors) for (const p of l.polys) (pushPrism(acc(), inScene(p), up + l.y0, up + l.y1, { E, roof: true }), pushPrism(A, inScene(p), up + l.y0, up + l.y1));
  const m = mesh(A, follow(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.16, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), (m) => m.color.copy(C.meas)));
  if (fill) T.add(m);
  T.add(fatLines(E, C.meas, fill ? 2.5 : 1.6));
  return T;
}
/** What a building can fill: its lots, up to the most floors of the zone, as a glass box. low: how high the least floors are. */
export function envelopeMark({ foot, H, low }, up = 0) {
  const T = placed(),
    E = [],
    A = acc();
  for (const p of foot) {
    if (H) pushPrism(A, inScene(p), up + TILE_Y, up + H, { E, under: false });
    loops([p], up + TILE_Y + 0.3, E);
  }
  if (H) {
    const m = mesh(A, new THREE.MeshBasicMaterial({ color: C.lots3d, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }));
    m.renderOrder = 5;
    T.add(m);
  }
  T.add(fatLines(E, C.lots3d, 1.6));
  if (H && low && low < H - 1) {
    const l = fatLines(foot.flatMap((p) => loops([p], up + low)), C.lots3d, 1);
    l.material.transparent = true;
    l.material.opacity = 0.55;
    T.add(l);
  }
  return T;
}

/** Everything on the board. What is being dragged or stretched is a group of its own, so it can change alone. */
export function buildDesignScene(G) {
  fill();
  app.pick.push(...app.designHouses.children, ...app.designStays.children.filter((m) => m.isMesh), ...app.designPaths.children, ...app.designFountains.children, ...app.designSeats.children);
  const here = app.P.filter((b) => b.into === undefined),
    all = [...here.filter((b) => !b.cell), ...garagesNow()],
    held = (b) => b.id === app.held || b.id === app.detail?.id || app.riders.includes(b.id) || (app.lifting && b.under === app.held);
  // what is not worked on steps back: the blocks while the lots are, and the others while one building or park is designed.
  // From the street all of them are there, to see it among its neighbors
  const faint = app.clean || (app.detail && app.street) ? 1 : app.detail ? FAINT.others : app.S.layer === 'lot' ? FAINT.lots : 1;
  const pop = !app.detail && !app.exporting && !calm.matches && faint === 1 ? app.pop : null,
    up = (b) => !!pop && pop.ids.includes(b.id) && !held(b) && !b.up;
  app.pop = popping = null;
  G.add(masses(all.filter((b) => !held(b) && !up(b)), false, faint), lots(here.filter((b) => b.cell)));
  if (all.some(up)) {
    popping = { g: masses(all.filter(up)), from: pop.from, t0: performance.now() };
    popping.g.scale.y = pop.from;
    popping.g.updateMatrixWorld(true);
    G.add(popping.g);
    knock();
  }
  app.heldG = app.held == null && !app.detail ? null : masses(all.filter(held));
  if (app.heldG) G.add(app.heldG);
  if (!app.exporting) life.board();
}

/** Lets a new block come up from the ground, past its height a little and back. Called for each picture. */
export function pops() {
  if (!popping) return;
  const { g, from, t0 } = popping,
    k = Math.min(1, (performance.now() - t0) / POP),
    e = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; // out, with a small bounce
  g.scale.y = from + (1 - from) * e;
  app.shadows();
  if (k === 1) popping = null;
}

/** Shows what is being dragged by ft away from where it was, standing up ft above the ground. The board itself changes when it is let go. */
export function carry(by, up) {
  const b = app.P[app.held],
    [X, Z] = onMap(by); // the group's own place, plus the step
  for (const g of [app.heldG, app.selG]) g.position.set(X, up - (b.up || 0), Z);
}

/** A few groups as one. */
export function allOf(list) {
  list.slice(1).forEach((g) => list[0].add(...g.children));
  return list[0];
}
/** The outline of a building, a parking lot or a lot, and of the original lots that a mass stands on. A lot is orange, so it is never taken for a building. */
export function designOutline(b, { color = b.cell ? C.lots3d : C.meas, px = 2, under = false } = {}) {
  if (b.cell) return b.main ? around(b.foot, color, { px: px + 1 }) : allOf(lawnsOf(b).map(({ foot, y }) => around(foot, color, { px: px + 1, y: y + 0.6 })));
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

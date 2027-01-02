// Parking up close: the facade around its levels and the lines of its spaces. What goes where is worked out in look/decks.js and
// layout/stalls.js. Both are a look, so they are left out of a depth picture, and nothing here changes a height or a footprint.
import { app } from '../app.js';
import { minus } from '../layout/clip.js';
import { groundOf, inside } from '../layout/edits.js';
import { inset } from '../layout/shape.js';
import { stallLines, stallsOf } from '../layout/stalls.js';
import { garageOf, stepsFit } from '../layout/garage.js';
import { GATE, gateNear, gateOf, gatesOf, midOf } from '../layout/gate.js';
import { readStreets } from '../layout/streets.js';
import { dressing, frameOf, gateIn, HEAD, wayIn } from '../look/decks.js';
import { baysOf, columnsOf, FACADES, rimOf, shopStyle, STYLES } from '../look/facade.js';
import { lookOf } from '../look/match.js';
import known from '../data/streets.json';
import { dice } from './dice.js';
import { ground, pushPrism, vertex } from './geometry.js';

const LINE = 0.4; // ft. How wide a painted line is

let streets;
/** What the rules for parking look at: everything on the board, its blocks and its streets. */
export const townNow = () => ({ P: app.P, blocks: app.board.blocks, streets: (streets ??= readStreets(app.design.ways, known)), parkGone: app.parkGone });
const garages = new WeakMap(); // for everything on the board as it is
/** The parking under a park, in the form of a deck, or nothing. */
export function garageNow(c) {
  if (!c?.cell || c.zone !== 'park' || !(c.raised || (c.main && !app.parkGone))) return null;
  // one that is only asked about, such as with something more in it, is the same one
  const key = `${app.parkGone} ${c.id} ${c.raised} ${c.steps} ${c.gate} ${c.facade} ${c.slats} ${c.slatWide} ${c.slatGap}`;
  if (!garages.has(app.P)) garages.set(app.P, new Map());
  const all = garages.get(app.P);
  if (!all.has(key)) all.set(key, garageOf(c, townNow(), app.board));
  return all.get(key);
}
/** All of it on the board. */
export const garagesNow = () => app.P.filter((c) => c.cell && c.into === undefined).map(garageNow).filter(Boolean);
/** Whether steps would fit up to a park. */
export const roomForSteps = (c) => stepsFit(c, townNow(), app.board);
const PIERS = { bay: FACADES.brick.bay, window: { w: FACADES.brick.bay - FACADES.brick.pier, frame: 0 } };
/** What is around the parking on one level, as in lookOf(). */
export const parkingLook = (b, l) => lookOf(b, l, townNow());
/** The windows or the posts of what is around the ground level, which the opening goes between. */
function gridOf(b) {
  const l = b.layers.find((m) => m.y0 === 0),
    { kind, style } = l ? parkingLook(b, l) : {};
  return kind === 'match' ? columnsOf(style) : kind === 'windows' ? STYLES[style] : kind === 'brick' ? PIERS : null;
}
/** The opening where cars drive in and out, as in gateOf(). at: on the wall that is closest to a point, while it is dragged. */
export function gateNow(b, at) {
  // the one in the back wall of the main park is where it is drawn
  if (b.door) return { ...b.door, street: gateOf({ ...b, gate: midOf(b.door) }, townNow())?.street ?? '' };
  return at ? gateNear(b, townNow(), gridOf(b), at) : gateOf(b, townNow(), gridOf(b));
}
/** One on each wall that it can go to. */
export const gatesNow = (b) => (b.door ? [] : gatesOf(b, townNow(), gridOf(b)));

const steps = new WeakMap();
/** The part of a level that is behind its facade. */
export function behind(poly, kind) {
  const { deep } = FACADES[kind];
  if (steps.get(poly)?.deep !== deep) steps.set(poly, { deep, polys: inset(poly, deep) });
  return steps.get(poly).polys;
}

function quad(A, corners, n, uv, id) {
  const v = corners.map(([x, y, z], i) => vertex(A, x, y, z, n, ...uv[i]));
  A.ix.push(v[0], v[1], v[2], v[0], v[2], v[3]);
  A.own.push(id, id);
}
const PLAIN = Array(4).fill([0.5, 0.5]);

/** A folded sheet of metal. It tells its material how many ft each corner is from the first one, and where its slots are. */
function sheet(A, { ring, y0, y1, turn }, id) {
  const [[x0, z0], [x1, z1]] = ring.map(ground),
    [dx, dz] = [x1 - x0, z1 - z0],
    [l, h] = [Math.hypot(dx, dz), y1 - y0],
    v = turn * FACADES.panels.slot.every;
  A.windows = true;
  quad(A, [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]], [-dz / l, 0, dx / l], [[0, v, l, h], [l, v, l, h], [l, v + h, l, h], [0, v + h, l, h]], id);
}
/** A blade between two levels: its outer edge is low and its inner one high. */
function blade(A, { ring, y0, rise, thick }, id) {
  const [o0, o1, i1, i0] = ring.map(ground),
    [x, z] = [i0[0] - o0[0], i0[1] - o0[1]],
    [ex, ez] = [o1[0] - o0[0], o1[1] - o0[1]],
    e = Math.hypot(ex, ez),
    // out of the wall, and how far in the blade goes
    out = [ez / e, -ex / e],
    s = x * out[0] + z * out[1] > 0 ? -1 : 1,
    deep = Math.abs(x * out[0] + z * out[1]),
    l = Math.hypot(deep, rise),
    n = [(out[0] * s * rise) / l, deep / l, (out[1] * s * rise) / l],
    at = ([px, pz], y) => [px, y, pz],
    top = [at(o0, y0 + thick), at(o1, y0 + thick), at(i1, y0 + rise + thick), at(i0, y0 + rise + thick)],
    low = [at(o0, y0), at(o1, y0), at(i1, y0 + rise), at(i0, y0 + rise)],
    way = s > 0; // which way round its corners go, seen from outside
  const face = (c, m) => quad(A, way ? [...c].reverse() : c, m, PLAIN, id);
  face([...top].reverse(), n);
  face(low, n.map((v) => -v));
  face([low[0], top[0], top[1], low[1]], [out[0] * s, 0, out[1] * s]);
}
/** A flat piece of a slat, seen from the side that n points to. */
function piece(A, { pts, n }, id) {
  const p = pts.map(([x, y, h]) => (([X, Z]) => [X, h, Z])(ground([x, y]))),
    [nx, nz] = ground([n[0], n[1]]),
    [e, f] = [p[1], p[2]].map((q) => q.map((v, k) => v - p[0][k])),
    // which way round its corners go
    round = (e[1] * f[2] - e[2] * f[1]) * nx + (e[2] * f[0] - e[0] * f[2]) * n[2] + (e[0] * f[1] - e[1] * f[0]) * nz,
    v = (round < 0 ? p.reverse() : p).map((c) => vertex(A, ...c, [nx, n[2], nz], 0.5, 0.5));
  for (let i = 1; i < v.length - 1; i++) {
    A.ix.push(v[0], v[i], v[i + 1]);
    A.own.push(id);
  }
}
/** Leaves, each a small square that is turned its own way. */
function leaves(to, { at, s0, s1, d0, d1, y0, y1, n, hang }, r, id) {
  for (let i = 0; i < n; i++) {
    const A = to(`deckleaf${Math.floor(r() * 3)}`),
      size = 0.42 + r() * 0.42,
      [s, d] = [s0 + size + r() * Math.max(0, s1 - s0 - 2 * size), d0 + r() * (d1 - d0)],
      // most grow near the box they stand in, and the ones over the edge hang from the top
      y = hang ? y1 - r() * r() * (y1 - y0) : y0 + r() ** 1.2 * (y1 - y0 - size),
      [x, z] = ground(at(s, d)),
      [fx, fz] = ground(at(s, d - 1)),
      out = [fx - x, fz - z],
      n_ = [out[0] + (r() - 0.5) * 1.2, 0.3 + r() * 0.6, out[1] + (r() - 0.5) * 1.2],
      l = Math.hypot(...n_),
      a = r() * 6.28;
    quad(A, [0, 1, 2, 3].map((k) => {
      const [u, v] = [Math.cos(a + (k * Math.PI) / 2) * size, Math.sin(a + (k * Math.PI) / 2) * size];
      return [x - out[1] * u + out[0] * 0.3 * v, y + v, z + out[0] * u + out[1] * 0.3 * v];
    }), n_.map((v) => v / l), PLAIN, id); // prettier-ignore
  }
}

/** The facade of some levels with one outline. to: gives the triangles for a surface by its name. up: how high they stand. wall: the name of the wall of the building that it matches. The rest is as in dressing(). */
export function pushFacade(to, poly, floors, kind, { id, up = 0, wall, ...how }) {
  const { boxes, blades, slats, panels, vines } = dressing(poly, up ? floors.map(({ y0, y1 }) => ({ y0: y0 + up, y1: y1 + up })) : floors, kind, how),
    r = dice(id * 7 + 3);
  for (const { name, ring, y0, y1 } of boxes)
    if (name !== 'wall') pushPrism(to(name), [ring.map(ground)], y0, y1, { id, under: true });
    // its bricks and its colors go on from the wall that it is in
    else pushPrism(to(wall), [ring.map(ground)], y0, y1, { id, under: true, ...(!how.coarse && { bare: besideWall(poly, ring, STYLES[how.style]), fh: y1 - y0 }) });
  for (const s of slats) piece(to(s.name), s, id);
  for (const b of blades) blade(to(b.name), b, id);
  for (const p of panels) sheet(to(p.back ? 'deckpanel-b' : 'deckpanel'), p, id);
  for (const v of vines) leaves(to, v, r, id);
}

/** For a shape beside a wall: how far along it a point is, counted in windows, so its colors and its brick go on from there. */
export function besideWall(poly, line, style) {
  const m = ground([(line[0][0] + line[1][0]) / 2, (line[0][1] + line[1][1]) / 2]);
  for (const ring of poly.map((r) => r.map(ground))) {
    const bays = baysOf(ring, style);
    for (let i = 0; i < ring.length; i++) {
      const [a, b] = [ring[i], ring[(i + 1) % ring.length]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        [u, v] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
        s = (m[0] - a[0]) * u + (m[1] - a[1]) * v,
        [u0, u1, ft] = bays[i];
      if (Math.abs((m[1] - a[1]) * u - (m[0] - a[0]) * v) < 0.5 && s > 0 && s < l) return { ft: ft || style.bay, u: ([x, z]) => u0 + (((x - a[0]) * u + (z - a[1]) * v) / l) * (u1 - u0) };
    }
  }
  return { ft: style.bay, u: () => 0.5 };
}
/**
 * The earlier look of matching parking: the walls of the building, with a screen in each of its windows. wall: the name of that material.
 * style: whose windows they line up with. The rest is as in dressing().
 */
export function pushMatch(to, poly, floors, { wall, style, id, up = 0, street = true, roof = false, gate = null, built = [], coarse = false }) {
  const s = STYLES[style],
    A = to(wall),
    { slab, base, thick } = STYLES.common.deck,
    { deep, out: far } = FACADES.windows,
    { lintel } = shopStyle(style).shop, // the stone beam that its shops have
    out = poly.map((r) => r.map(ground)),
    top = floors[floors.length - 1].y1 + up,
    door = street && gate && gateIn(poly, gate) && { y: floors[0].y1 + up - slab, line: gate.line.map(ground), wide: GATE.jamb };
  for (const [i, { y0, y1 }] of floors.entries()) pushPrism(A, out, y0 + up, y1 + up, { fh: y1 - y0, id, windows: coarse ? undefined : s, roof: false, under: !i && !street, gap: i ? undefined : door && { ...door, y: door.y + (lintel || HEAD) } });
  if (door) {
    const bare = coarse ? undefined : besideWall(poly, gate.line, s);
    for (const { name, ring, y0, y1 } of frameOf(poly, gate, door.y, { name: wall, deep, set: -far, lintel })) pushPrism(to(name), [ring.map(ground)], y0, y1, { id, under: true, bare: name === wall ? bare : undefined, fh: y1 - y0 });
  }
  if (!roof || coarse) return;
  // the wall around the cars on the roof goes on from the one under it
  const under = built.length && ((c) => built.some((p) => inside(p, ground(c))));
  pushPrism(A, out, top, top + base, { fh: base, id, windows: s, bare: true, roof: false, skip: under || undefined });
  for (const ring of rimOf(poly, thick, 0.02)) for (const [r] of built.length ? minus([[ring]], built, true) : [[ring]]) pushPrism(to('deckstone'), [r.map(ground)], top, top + base + 0.02, { id });
}

/** The lines of the parking spaces on one level, y ft high. roof: this is the open one, where a building can stand in the way. gate: the opening on this one, which stays free. over: the next level where it steps back from this one, which has lines of its own. */
export function pushLines(A, b, poly, y, { roof, gate, over = [] } = {}) {
  const built = b.way && gate ? [b.way] : roof ? app.P.filter((o) => !o.cell && o.into === undefined && o.under === b.id).flatMap(groundOf) : gate && gateIn(poly, gate) ? [wayIn(poly, gate)] : over;
  for (const [p, q] of stallLines(stallsOf(poly, { ramp: b.ramp, built }))) {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]),
      [u, v] = [((q[0] - p[0]) / l) * (LINE / 2), ((q[1] - p[1]) / l) * (LINE / 2)];
    quad(A, [[p[0] - v, p[1] + u], [p[0] + v, p[1] - u], [q[0] + v, q[1] - u], [q[0] - v, q[1] + u]].map((c) => (([x, z]) => [x, y, z])(ground(c))), [0, 1, 0], PLAIN, b.id);
  }
}

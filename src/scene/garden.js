// The fountains in the parks: where each one stands, and drawing them. It is the one from the Blender design, in the square
// west of the station, in every park that has one.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { groundOf, inside } from '../layout/edits.js';
import { fits, isPark, pathsIn, placeIn, WALK } from '../layout/garden.js';
import { fromSides } from '../layout/grove.js';
import { bounds } from '../layout/shape.js';
import { WALK_Y } from './design.js';
import { acc, ground, mesh, pushFace, pushPrism } from './geometry.js';
import { surface } from './materials.js';

const POOLS = [[14.3, 3.9], [6.25, 7.95]]; // [ft from the middle, ft up] of the water in the basin and in the bowl of the drawn one
const DEEP = 1.6; // ft that the paving around it goes into the ground, so it never floats

const drawn = new Map();
/** How high the ground of a drawn park is at a point, without the fountain that is drawn there. */
function heights(stay) {
  if (!drawn.has(stay)) {
    const F = app.board.fountain,
      list = app.design.stays[stay].f.flatMap(([, f], k) => {
        if (stay === F.stay && F.drawn.has(k)) return [];
        const p = Array.from({ length: f.length / 3 }, (_, i) => f.slice(i * 3, i * 3 + 3).map((v) => v / 10)),
          // the way it faces, to know how high it is in between
          [nx, ny, nz] = p.reduce((n, a, i) => {
            const b = p[(i + 1) % p.length];
            return [n[0] + (a[1] - b[1]) * (a[2] + b[2]), n[1] + (a[2] - b[2]) * (a[0] + b[0]), n[2] + (a[0] - b[0]) * (a[1] + b[1])];
          }, [0, 0, 0]);
        if (Math.abs(nz) < 0.05 * Math.hypot(nx, ny, nz)) return [];
        const flat = [p.map((c) => c.slice(0, 2))];
        return [{ flat, box: bounds([flat]), z: (x, y) => p[0][2] - (nx * (x - p[0][0]) + ny * (y - p[0][1])) / nz }];
      });
    drawn.set(stay, ([x, y]) => list.reduce((h, { flat, box, z }) => (x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3] && inside(flat, [x, y]) ? Math.max(h, z(x, y)) : h), 0));
  }
  return drawn.get(stay);
}

/** What a fountain has to keep off in a park, and how high the ground is there. */
function site(c) {
  const [x0, y0, x1, y1] = bounds(c.foot),
    near = (p) => {
      const b = bounds([p]);
      return b[0] < x1 && b[2] > x0 && b[1] < y1 && b[3] > y0;
    },
    stay = app.board.stays.findIndex((s, i) => s.park && !app.gone.has(i) && c.stays.includes(i) && s.ground.some(near)),
    main = app.board.stays.findIndex((s) => s.main),
    own = c.main ? main : stay;
  return {
    own,
    height: own < 0 ? () => WALK_Y : heights(own),
    out: [...app.P.filter((b) => !b.cell && b.into === undefined && !b.up).flatMap(groundOf), ...app.board.stays.filter((s, i) => !s.park && !app.gone.has(i)).flatMap((s) => s.ground), ...app.houses.filter((h, i) => !app.housesGone.has(i))].filter(near),
  };
}

/** Where the fountain would stand at a point of a park, or nothing when it does not fit there. */
export const fitsAt = (c, at) => fits(c.foot, app.board.fountain.r, at, site(c));

const known = new Map();
/** Where the fountain of a park stands: { id, at, s, h, own }, or nothing when there is no room. own: right where it is drawn in the design. */
export function fountainIn(c, spot = c.fountain) {
  if (!spot) return null;
  const F = app.board.fountain,
    here = site(c),
    key = JSON.stringify([c.id, c.foot, spot, here.own, here.out]);
  if (!known.has(key)) {
    const drawnHere = spot === true && here.own === F.stay && c.foot.some((p) => inside(p, F.at)) && !here.out.some((p) => inside(p, F.at) || fromSides(F.at, [p]) < F.r),
      at = drawnHere ? { at: F.at, s: 1, h: F.base, own: true } : (Array.isArray(spot) && fits(c.foot, F.r, spot, here)) || placeIn(c.foot, F.r, here);
    known.set(key, at && { id: c.id, ...at });
  }
  return known.get(key);
}

const ring = (n, r, [x, y]) => [Array.from({ length: n }, (_, i) => ground([x + r * Math.cos((i * 2 * Math.PI) / n), y + r * Math.sin((i * 2 * Math.PI) / n)]))];
/** All of them, as one group. id: what a tap on them means. */
export function drawFountains(list, id) {
  const F = app.board.fountain,
    stone = acc(),
    paving = acc(),
    water = acc(),
    G = new THREE.Group();
  for (const { at, s, h, own } of list) {
    if (!own) pushPrism(paving, ring(40, F.r * s + WALK, at), h - DEEP, h + 0.08, { id });
    for (const f of F.faces) pushFace(stone, f.map(([x, y, z]) => [at[0] + x * s, at[1] + y * s, h + z * s]), true, id);
    for (const [r, z] of POOLS) pushPrism(water, ring(32, r * s, at), h + (z - 0.4) * s, h + z * s, { id });
  }
  // the square that the fountain is drawn in has no paving under it, so it needs some when the fountain is gone
  if (!app.gone.has(F.stay) && !list.some((f) => f.own)) pushPrism(paving, ring(40, F.r + 0.6, F.at), F.base - DEEP, F.base + 0.03, { id });
  for (const [k, A] of [['paving', stone], ['paving', paving], ['pool', water]]) if (A.ix.length) G.add(mesh(A, surface(k, k === 'pool' || A === paving ? {} : { side: THREE.DoubleSide }), { cast: A === stone }));
  return G;
}

/** How high the ground of a park is at a point, or nothing where there is no park, or something stands on it. */
export function parkGround(at) {
  const c = app.P.find((b) => isPark(b, app.parkGone) && b.foot.some((p) => inside(p, at)));
  if (!c || app.fountains.some((f) => Math.hypot(at[0] - f.at[0], at[1] - f.at[1]) < app.board.fountain.r * f.s + 1)) return null;
  const { out, height } = site(c);
  return out.some((p) => inside(p, at)) ? null : height(at);
}

/** Whether a park is drawn in the Blender design, with paths of its own. */
export const hasOwnPaths = (c) => site(c).own >= 0;
const walks = new Map();
/** The paths of a park, as polygons. They meet at the fountain, or where one would stand. */
export function pathsOf(c) {
  if (!c.paths || hasOwnPaths(c)) return [];
  const f = fountainIn(c),
    [x0, y0, x1, y1] = bounds(c.foot),
    hub = (f || fountainIn(c, true))?.at ?? [(x0 + x1) / 2, (y0 + y1) / 2],
    r = f ? app.board.fountain.r * f.s + WALK - 1 : 0,
    { out } = site(c),
    key = JSON.stringify([c.foot, hub, r, out]);
  if (!walks.has(key)) walks.set(key, pathsIn(c.foot, hub, { r, out }));
  return walks.get(key);
}
/** The paths in all the parks, as one group, level with the sidewalk. */
export function drawPaths(list, id) {
  const A = acc(),
    G = new THREE.Group();
  for (const p of list) pushPrism(A, p.map((r) => r.map(ground)), 0, WALK_Y + 0.12, { id });
  if (A.ix.length) G.add(mesh(A, surface('paving')));
  return G;
}
export const allPaths = () => app.P.filter((c) => c.paths && isPark(c, app.parkGone)).flatMap(pathsOf);

/** The fountains on the board now. */
export const fountains = () => app.P.filter((c) => isPark(c, app.parkGone) && c.fountain).map((c) => fountainIn(c)).filter(Boolean);
/** Whether a tree has to go: the park has none, it stands on a path, or it would hang over the water. */
export function cleared(list) {
  const bare = app.P.filter((c) => isPark(c, app.parkGone) && c.trees === false).flatMap((c) => c.foot),
    r = app.board.fountain.r;
  return ([x, y, , wide]) => [...bare, ...app.paths].some((p) => inside(p, [x, y])) || list.some((f) => !f.own && Math.hypot(x - f.at[0], y - f.at[1]) < r * f.s + Math.max(WALK, wide));
}

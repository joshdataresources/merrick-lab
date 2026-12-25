// Parking up close: the facade around its levels and the lines of its spaces. What goes where is worked out in look/decks.js and
// layout/stalls.js. Both are a look, so they are left out of a depth picture, and nothing here changes a height or a footprint.
import { app } from '../app.js';
import { groundOf } from '../layout/edits.js';
import { inset } from '../layout/shape.js';
import { stallLines, stallsOf } from '../layout/stalls.js';
import { dressing } from '../look/decks.js';
import { FACADES } from '../look/facade.js';
import { dice } from './dice.js';
import { ground, pushPrism, vertex } from './geometry.js';

const LINE = 0.4; // ft. How wide a painted line is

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

/** A folded sheet of metal. It tells its material how many ft each corner is from the first one, for the holes. */
function sheet(A, { ring, y0, y1 }, id) {
  const [[x0, z0], [x1, z1]] = ring.map(ground),
    [dx, dz] = [x1 - x0, z1 - z0],
    [l, h] = [Math.hypot(dx, dz), y1 - y0];
  A.windows = true;
  quad(A, [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]], [-dz / l, 0, dx / l], [[0, 0, l, h], [l, 0, l, h], [l, h, l, h], [0, h, l, h]], id);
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

/** The facade of some levels with one outline. to: gives the triangles for a surface by its name. up: how high they stand. The rest is as in dressing(). */
export function pushFacade(to, poly, floors, kind, { id, up = 0, ...how }) {
  const { boxes, panels, vines } = dressing(poly, up ? floors.map(({ y0, y1 }) => ({ y0: y0 + up, y1: y1 + up })) : floors, kind, how),
    r = dice(id * 7 + 3);
  for (const { name, ring, y0, y1 } of boxes) pushPrism(to(name), [ring.map(ground)], y0, y1, { id, under: true });
  for (const p of panels) sheet(to('deckpanel'), p, id);
  for (const v of vines) leaves(to, v, r, id);
}

/** The lines of the parking spaces on one level, y ft high. roof: this is the open one, where a building can stand in the way. */
export function pushLines(A, b, poly, y, roof) {
  const built = roof ? app.P.filter((o) => !o.cell && o.into === undefined && o.under === b.id).flatMap(groundOf) : [];
  for (const [p, q] of stallLines(stallsOf(poly, { ramp: b.ramp, built }))) {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]),
      [u, v] = [((q[0] - p[0]) / l) * (LINE / 2), ((q[1] - p[1]) / l) * (LINE / 2)];
    quad(A, [[p[0] - v, p[1] + u], [p[0] + v, p[1] - u], [q[0] + v, q[1] - u], [q[0] - v, q[1] + u]].map((c) => (([x, z]) => [x, y, z])(ground(c))), [0, 1, 0], PLAIN, b.id);
  }
}

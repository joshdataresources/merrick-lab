// Pure: where the parked cars stand. A look, not a count.
import { groundOf, inside } from '../layout/edits.js';
import { bounds } from '../layout/shape.js';
import { dice } from '../scene/dice.js';

const MOST = 1400,
  CAR = { long: 16, wide: 6.4, high: 5 }; // ft

/** Whether the way from a to b goes over a polygon. */
function crosses(poly, a, b) {
  if (inside(poly, a)) return true;
  const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return poly.some((ring) => ring.some((p, i) => {
    const q = ring[(i + 1) % ring.length];
    return side(a, b, p) > 0 !== side(a, b, q) > 0 && side(p, q, a) > 0 !== side(p, q, b) > 0;
  }));
}
/**
 * Whether a roof cuts a car in half for who looks from the usual view: a part of it is in sight and the rest is not. A flat
 * roof and the parking behind it look like one surface from there, so such a car would look sunk into the ground.
 * to: the way to the camera on the ground. climb: how fast the line of sight goes up on that way.
 */
function halfHidden({ at: [x, y, dx, dy], h }, roofs, { to, climb }) {
  const parts = [-1, 1].flatMap((i) => [-1, 1].map((k) => [x + (dx * i * CAR.long - dy * k * CAR.wide) / 2, y + (dy * i * CAR.long + dx * k * CAR.wide) / 2])).flatMap((q) => [h, h + CAR.high].map((z) => [q, z]));
  const hidden = ([q, z]) => roofs.some(({ top, box, polys }) => {
    const far = (top - z) / climb,
      end = [q[0] + to[0] * far, q[1] + to[1] * far];
    if (far <= 0 || [0, 1].some((k) => Math.max(q[k], end[k]) < box[k] || Math.min(q[k], end[k]) > box[k + 2])) return false;
    return polys.some((p) => crosses(p, q, end));
  });
  const first = hidden(parts[0]);
  return parts.some((p) => hidden(p) !== first);
}

/**
 * Cars on the open levels of the parking: about half of the places one could draw there. Each is { at: [x, y, dx, dy], h, kind, c }.
 * view: { to, climb }, the usual view, so none is cut in half by a roof there.
 */
export function parkedCars(P, view = null) {
  const spots = [],
    here = P.filter((b) => !b.cell && b.into === undefined),
    roofs = view ? here.filter((b) => !b.lot).flatMap((b) => b.layers.map((l) => ({ id: b.id, top: (b.up || 0) + l.y1, box: bounds(l.polys), polys: l.polys }))) : [];
  for (const b of here) {
    if (!(b.deck || b.lot)) continue;
    const h = b.lot ? 1.1 : (b.up || 0) + b.H + 0.1,
      // a building on the roof of a deck takes the place of the cars there
      built = here.filter((o) => o.under === b.id).flatMap(groundOf),
      others = roofs.filter((o) => o.id !== b.id && o.top > h),
      r = dice(b.id * 13 + 5);
    for (const poly of b.lot ? b.foot : groundOf(b)) {
      const [x0, y0, x1, y1] = bounds([poly]),
        long = x1 - x0 >= y1 - y0,
        [a0, a1, c0, c1] = long ? [x0, x1, y0, y1] : [y0, y1, x0, x1];
      // rows of two stalls, nose to nose, with an aisle between them
      for (let c = c0 + 12; c < c1 - 10; c += 61)
        for (const [side, way] of [[0, 1], [18.5, -1]])
          for (let a = a0 + 8; a < a1 - 8; a += 9.2) {
            if (r() < 0.45 || spots.length >= MOST) continue;
            const p = long ? [a, c + side] : [c + side, a],
              near = [[-9, -5], [9, -5], [9, 5], [-9, 5], [0, 0]].map(([u, v]) => (long ? [p[0] + v, p[1] + u] : [p[0] + u, p[1] + v]));
            if (!near.every((q) => inside(poly, q))) continue;
            const R = b.ramp;
            if (R && near.some(([x, y]) => x > R[0] - 3 && x < R[2] + 3 && y > R[1] - 3 && y < R[3] + 3)) continue;
            const s = r() < 0.8 ? way : -way,
              car = { at: long ? [p[0], p[1], 0, s] : [p[0], p[1], s, 0], h, kind: r() < 0.55 ? 0 : 1, c: r() };
            // these are left out last, so the other cars stay where they are
            if (near.some((q) => built.some((g) => inside(g, q))) || (view && halfHidden(car, others, view))) continue;
            spots.push(car);
          }
    }
  }
  return spots;
}

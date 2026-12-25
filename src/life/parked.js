// Pure: where the parked cars stand: between the lines that are painted there. A look, not a count.
import { groundOf, inside } from '../layout/edits.js';
import { bounds } from '../layout/shape.js';
import { stallsOf } from '../layout/stalls.js';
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
 * Cars on the open levels of the parking: in about half of the spaces that are painted there. Each is { at: [x, y, dx, dy], h, kind, c }.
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
    for (const poly of b.lot ? b.foot : groundOf(b))
      for (const { at, nose } of stallsOf(poly, { ramp: b.ramp, built })) {
        if (r() < 0.45 || spots.length >= MOST) continue;
        // most drive in nose first, and some back in
        const s = r() < 0.8 ? 1 : -1,
          car = { at: [...at, nose[0] * s, nose[1] * s], h, kind: r() < 0.55 ? 0 : 1, c: r() };
        // left out last, so the other cars stay where they are
        if (!(view && halfHidden(car, others, view))) spots.push(car);
      }
  }
  return spots;
}

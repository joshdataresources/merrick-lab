// The top of a park with parking under it: the edge of its lawn with the solid wall around it, and the steps up from the street.
import { COVER, flight, PARAPET } from '../layout/garage.js';
import { rimOf } from '../look/facade.js';
import { ROAD_Y, WALK_Y } from './design.js';
import { ground, pushFace, pushFlat, pushPrism } from './geometry.js';

const SLOPE = 0.35; // ft. How thick the lawn is over the soil, so the soil does not show between them
const RAIL = { high: 3, every: 6, thick: 0.16, in: 0.9 }; // ft. The handrails on both sides of the steps

const inScene = (poly) => poly.map((r) => r.map(ground));

/** What is between the parking and the lawn. A: the triangles for it. */
export function pushSoil(A, { foot, H, top, id }, E) {
  for (const p of foot) pushPrism(A, inScene(p), H, top - SLOPE, { id, E });
  for (const p of foot) pushPrism(A, inScene(p), top - SLOPE, top - 0.02, { id });
}
/** The solid wall around the lawn, other than where the steps come up. */
export function pushParapet(A, { foot, top, steps, id }) {
  for (const p of foot)
    for (const r of rimOf(p, PARAPET.thick)) {
      const mid = [0, 1].map((k) => (r[0][k] + r[1][k]) / 2);
      if (steps && atTop(steps, mid)) continue;
      pushPrism(A, [r.map(ground)], top - COVER, top + PARAPET.high, { id });
    }
}
/** Whether a point is on the edge that the last step leads to. */
function atTop({ at, wide, deep }, [x, y]) {
  const [a, b] = [at(-wide / 2, deep), at(wide / 2, deep)],
    l = Math.hypot(b[0] - a[0], b[1] - a[1]),
    s = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / l,
    d = Math.abs((x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0])) / l;
  return s > 0.2 && s < l - 0.2 && d < 1;
}

/** The steps, each one solid down to the ground. */
export function pushSteps(A, { steps, top, id }, E) {
  const { at, wide } = steps,
    [lo, hi] = [-wide / 2, wide / 2];
  for (const [from, to, h] of flight(top).treads) pushPrism(A, [[at(lo, from), at(hi, from), at(hi, to), at(lo, to)].map(ground)], 0, h, { id, E });
}
/** The handrails along them, which go level over the landings. */
export function pushHandrails(A, { steps, top, id }) {
  const { at, wide } = steps,
    { treads, deep } = flight(top),
    first = treads[0],
    rise = treads.length > 1 ? treads[1][2] - treads[0][2] : 0.5,
    // where the slope changes: at both ends of every landing
    turns = [[0, first[2]], ...treads.filter(([from, to]) => to - from > 1.5).flatMap(([from, to, h]) => [[from, h], [to, h]]), [deep, top - rise]],
    t = RAIL.thick / 2;
  for (const s of [-wide / 2 + RAIL.in, wide / 2 - RAIL.in]) {
    const box = (x0, x1, d0, d1, y0, y1) => pushPrism(A, [[at(x0, d0), at(x1, d0), at(x1, d1), at(x0, d1)].map(ground)], y0, y1, { id, under: true });
    turns.slice(1).forEach(([d1, h1], i) => {
      const [d0, h0] = turns[i],
        p = (x, d, h) => [...at(x, d), h + RAIL.high],
        quad = (...q) => pushFace(A, q, false, id);
      if (d1 - d0 < 0.1) return;
      quad(p(s - t, d0, h0), p(s + t, d0, h0), p(s + t, d1, h1), p(s - t, d1, h1));
      quad(p(s - t, d0, h0 - 2 * t), p(s - t, d1, h1 - 2 * t), p(s + t, d1, h1 - 2 * t), p(s + t, d0, h0 - 2 * t));
      quad(p(s - t, d0, h0 - 2 * t), p(s - t, d0, h0), p(s - t, d1, h1), p(s - t, d1, h1 - 2 * t));
      quad(p(s + t, d0, h0 - 2 * t), p(s + t, d1, h1 - 2 * t), p(s + t, d1, h1), p(s + t, d0, h0));
      const n = Math.max(1, Math.round((d1 - d0) / RAIL.every));
      for (let k = 0; k < n; k++) {
        const d = d0 + ((k + 0.5) * (d1 - d0)) / n,
          h = treads.find(([, to]) => d <= to)?.[2] ?? top;
        box(s - t, s + t, d - t, d + t, h, h + RAIL.high);
      }
    });
  }
}

const RAMP = 2.5; // ft. How long the ramp from the street up to the sidewalk is
/** The way in from the street, to the floor inside. F, A: the triangles for the floor and for the way over the sidewalk. out: ft from the wall to the curb. */
export function pushDrive(F, A, { foot, door: { line: [p, q], n }, id }, out) {
  const at = ([x, y], d) => [x + n[0] * d, y + n[1] * d],
    inner = -Math.min(...foot.flat(2).map(([x, y]) => (x - p[0]) * n[0] + (y - p[1]) * n[1]).filter((d) => d < 0).map((d) => -d)) - 0.1,
    strip = (d0, d1) => [[at(p, d0), at(q, d0), at(q, d1), at(p, d1)].map(ground)];
  pushFlat(F, strip(inner, 0), WALK_Y + 0.2, id);
  // down a little over the sidewalk, and then to the street
  const edges = [[0, WALK_Y + 0.2], [out, WALK_Y + 0.07], [out + RAMP, ROAD_Y + 0.06]];
  edges.slice(1).forEach(([d1, h1], i) => {
    const [d0, h0] = edges[i];
    pushFace(A, [[...at(p, d0), h0], [...at(q, d0), h0], [...at(q, d1), h1], [...at(p, d1), h1]], true, id);
  });
}

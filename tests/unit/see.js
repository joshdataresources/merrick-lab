// For the tests of what goes around parking: looks at cars from the street, through everything that is in the way.
import { FACADES } from '../../src/look/facade.js';

/** The parts of a line from p to q, from 0 to 1, that run through an outline. */
function through(ring, [px, py], [qx, qy]) {
  const at = [];
  ring.forEach(([x0, y0], i) => {
    const [x1, y1] = ring[(i + 1) % ring.length],
      k = (qx - px) * (y1 - y0) - (qy - py) * (x1 - x0);
    if (Math.abs(k) < 1e-12) return;
    const t = ((x0 - px) * (y1 - y0) - (y0 - py) * (x1 - x0)) / k,
      u = ((x0 - px) * (qy - py) - (y0 - py) * (qx - px)) / k;
    if (t > 0 && t < 1 && u >= 0 && u < 1) at.push(t);
  });
  // it ends inside
  if (at.length % 2) at.push(1);
  at.sort((a, b) => a - b);
  return Array.from({ length: at.length >> 1 }, (_, i) => [at[2 * i], at[2 * i + 1]]);
}

const minus3 = (a, b) => a.map((v, i) => v - b[i]),
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Whether a line from p to q goes through a flat piece with straight sides. */
function hits(pts, p, q) {
  const n = cross(minus3(pts[1], pts[0]), minus3(pts[2], pts[0])),
    d = minus3(q, p),
    k = dot(n, d);
  if (Math.abs(k) < 1e-12) return false;
  const t = dot(n, minus3(pts[0], p)) / k;
  if (!(t > 0 && t < 1)) return false;
  const at = p.map((v, i) => v + d[i] * t),
    sides = pts.map((a, i) => dot(n, cross(minus3(pts[(i + 1) % pts.length], a), minus3(at, a))));
  return sides.every((v) => v >= -1e-9) || sides.every((v) => v <= 1e-9);
}

/** Whether something stands between p and q, each [x, y, height]. made: from dressing(). Leaves do not count, as wind and winter move them. */
export function hidden({ boxes, blades, slats = [], panels }, p, q) {
  const h = (t) => p[2] + (q[2] - p[2]) * t,
    { slot } = FACADES.panels;
  for (const { ring, y0, y1 } of boxes)
    for (const [a, b] of through(ring, p, q)) if (Math.min(h(a), h(b)) < y1 && Math.max(h(a), h(b)) > y0) return true;
  for (const { ring, y0, rise, thick } of blades)
    for (const [a, b] of through(ring, p, q)) {
      // how far in the line is, from the outer edge of the blade to the inner one
      const [o, e, i] = ring,
        n = [e[1] - o[1], o[0] - e[0]],
        in_ = ([x, y]) => (x - o[0]) * n[0] + (y - o[1]) * n[1],
        off = [a, b].map((t) => h(t) - y0 - (rise * in_([0, 1].map((k) => p[k] + (q[k] - p[k]) * t))) / in_(i));
      if (Math.min(...off) < thick && Math.max(...off) > 0) return true;
    }
  for (const { pts } of slats) if (hits(pts, p, q)) return true;
  for (const { ring: [a, b], y0, y1, turn } of panels) {
    const k = (q[0] - p[0]) * (b[1] - a[1]) - (q[1] - p[1]) * (b[0] - a[0]),
      t = ((a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0])) / k,
      u = ((a[0] - p[0]) * (q[1] - p[1]) - (a[1] - p[1]) * (q[0] - p[0])) / k,
      l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!(t > 0 && t < 1 && u >= 0 && u <= 1) || h(t) < y0 || h(t) > y1) continue;
    const row = (h(t) - y0) / slot.every + turn;
    if (Math.min(u, 1 - u) * l < slot.rim || Math.abs(row - Math.floor(row) - 0.5) > slot.open / 2) return true;
  }
  return false;
}

/**
 * How much of the cars on one level shows from across the street, from 0 to 1. The wall runs along x with the street below it.
 * y: the floor they stand on. deep: how far the facade reaches in.
 */
export function seen(made, y, { deep, from = [40, 60, 100], eye = 5.5, x: [x0, x1] = [30, 170], high = 5.4 }) {
  let all = 0,
    n = 0;
  // only what is close to where a line goes through the wall can be in its way
  const near = {},
    CELL = 10;
  for (const kind of ['boxes', 'blades', 'slats', 'panels'])
    for (const m of made[kind] ?? []) {
      const ring = m.ring ?? m.pts,
        xs = ring.map((p) => p[0]);
      if (Math.min(...ring.map((p) => p[1])) > deep + 8) continue;
      if (kind === 'slats' && (Math.max(...ring.map((p) => p[2])) < y || Math.min(...ring.map((p) => p[2])) > y + 12)) continue;
      for (let c = Math.floor((Math.min(...xs) - CELL) / CELL); c <= (Math.max(...xs) + CELL) / CELL; c++) ((near[c] ??= { boxes: [], blades: [], slats: [], panels: [] }), near[c][kind].push(m));
    }
  const none = { boxes: [], blades: [], panels: [] };
  for (const far of from)
    for (const side of [-60, -15, 0, 40])
      for (let x = x0; x + 6.5 < x1; x += 9)
        for (let u = 0.35; u < 6.5; u += 0.83)
          for (let v = 0.6; v <= high; v += 0.4) {
            // the hood is lower than the roof, which is further in
            const back = v > 3.2 ? 5.5 : 0;
            all++;
            const p = [(x0 + x1) / 2 + side, -far, eye],
              q = [x + u, deep + 2.2 + back, y + v],
              at = p[0] + ((q[0] - p[0]) * far) / (q[1] + far);
            n += !hidden(near[Math.floor(at / CELL)] ?? none, p, q);
          }
  return n / all;
}

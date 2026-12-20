/* Pure: how a shape is kept on the lots and off what stands there. In ft. */
import { common, minus, overlap, polyArea } from './clip.js';
import { shift } from './edits.js';
import { bounds } from './shape.js';

const area = (polys) => polys.reduce((a, p) => a + polyArea(p), 0);
const around = (polys) => polys.reduce((s, p) => s + p[0].reduce((a, [x, y], i) => a + Math.hypot(x - p[0][(i + 1) % p[0].length][0], y - p[0][(i + 1) % p[0].length][1]), 0), 0);
/** Shapes are in tenths of a foot, so this much of one can lie over an edge that it stands on. */
const slack = (polys) => 1 + 0.06 * around(polys);

/** What some polygons have off the land, or over something that is there. */
const wrong = (polys, land, others) => [...minus(polys, land, true), ...common(polys, others)].filter((p) => polyArea(p) > 0.5);
/** True when all of it is on the land and nothing else stands there. */
export const fits = (polys, land, others) => area(polys) - overlap(polys, land) + overlap(polys, others) <= slack(polys);

/**
 * The least that a shape has to be moved to stand on the land and off the others, or nothing when there is no such place
 * close by. It is pushed straight back from the edge that it is over, again and again.
 */
export function nudge(polys, land, others, by = [0, 0]) {
  const b = bounds(polys),
    most = Math.max(b[2] - b[0], b[3] - b[1]),
    first = by;
  for (let i = 0; i < 10; i++) {
    const at = shift(polys, by);
    if (fits(at, land, others)) return by.map((v) => Math.round(v * 10) / 10);
    const bad = wrong(at, land, others).sort((p, q) => polyArea(q) - polyArea(p));
    let push = null;
    for (const p of bad) {
      push = wayOut(p, land, 1) || null;
      const off = overlap([p], others) > 0.5 * polyArea(p) ? wayOut(p, others, -1) : null;
      if (off && (!push || off.d < push.d || overlap([p], land) > 0.5 * polyArea(p))) push = off;
      if (push) break;
    }
    if (!push) return null;
    by = by.map((v, k) => v + push.n[k] * (push.d + 0.05));
    if (Math.hypot(by[0] - first[0], by[1] - first[1]) > most) return null;
  }
  return null;
}

/** The shortest way over one of the edges that a piece lies along. side: 1 is into the polygons, -1 out of them. */
function wayOut(piece, polys, side) {
  const [x0, y0, x1, y1] = bounds([piece]),
    pts = piece[0];
  let best = null;
  for (const poly of polys) {
    const b = bounds([poly]);
    if (b[0] > x1 + 1 || b[2] < x0 - 1 || b[1] > y1 + 1 || b[3] < y0 - 1) continue;
    for (const ring of poly) {
      const hole = ring !== poly[0],
        left = ring.reduce((a, [x, y], i) => a + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * y, 0) > 0 !== hole ? 1 : -1;
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length],
          l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (l < 2) return;
        const u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l],
          n = [-u[1] * left * side, u[0] * left * side], // the way it has to go
          far = pts.map((v) => (p[0] - v[0]) * n[0] + (p[1] - v[1]) * n[1]),
          on = pts.filter((v, k) => Math.abs(far[k]) < 0.4 && (v[0] - p[0]) * u[0] + (v[1] - p[1]) * u[1] > -0.5 && (v[0] - p[0]) * u[0] + (v[1] - p[1]) * u[1] < l + 0.5).length,
          d = Math.max(...far);
        if (on >= 2 && d > 0.02 && (!best || d < best.d)) best = { n, d };
      });
    }
  }
  return best;
}

/*
 * Pure: the ramps at the street corners, where the sidewalk and the bike path go down to the street, and the bollards that keep
 * cars off them. Their shapes come from tools/corners.py as [x, y, height, …], x and y in tenths of ft and the height in
 * hundredths of the way up from the street to the sidewalk. In ft, in the design's own axes. All sizes are a look.
 */
import { inside } from './edits.js';

const CELL = 20, // ft. The ramps are looked up by where they are
  EVERY = 5, // ft from one bollard to the next, so a wheelchair fits between two and a car does not
  CLEAR = 3.2, // ft that two are apart at least
  SIDE = 0.6; // ft they stay beside the bike path

/** A face as its points, [[x, y, 0 on the street to 1 on the sidewalk], …]. */
export const points = (f) => Array.from({ length: f.length / 3 }, (_, i) => [f[i * 3] / 10, f[i * 3 + 1] / 10, f[i * 3 + 2] / 100]);

/** The height of a flat face at any point, as a function. */
function plane(pts) {
  const [a] = pts;
  let best = [0, 0, 0];
  // from the two sides that are the farthest from being in one line
  for (let i = 1; i < pts.length - 1; i++) {
    const [u, v] = [pts[i], pts[i + 1]].map((p) => p.map((c, k) => c - a[k])),
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (Math.abs(n[2]) > Math.abs(best[2])) best = n;
  }
  const [x, y, z] = best;
  return ([px, py]) => (z ? a[2] - (x * (px - a[0]) + y * (py - a[1])) / z : a[2]);
}

/** How high the ramps are at a point, from 0 on the street to 1 on the sidewalk, or null where there is none. */
export function slopes({ walk, bike }) {
  const cells = new Map();
  for (const f of [...walk, ...bike]) {
    const p = points(f),
      [x, y] = [0, 1].map((k) => [Math.min(...p.map((c) => c[k])), Math.max(...p.map((c) => c[k]))]),
      face = { ring: [p.map((c) => c.slice(0, 2))], high: plane(p) };
    for (let i = Math.floor(x[0] / CELL); i <= Math.floor(x[1] / CELL); i++)
      for (let j = Math.floor(y[0] / CELL); j <= Math.floor(y[1] / CELL); j++) {
        const k = `${i} ${j}`;
        cells.has(k) ? cells.get(k).push(face) : cells.set(k, [face]);
      }
  }
  return (p) => {
    const at = cells.get(`${Math.floor(p[0] / CELL)} ${Math.floor(p[1] / CELL)}`)?.find((f) => inside(f.ring, p));
    return at ? Math.max(0, Math.min(1, at.high(p))) : null;
  };
}

/**
 * The sides of the ramps over the street, where the curb comes back up: faces that stand, as [[x, y, height], …]. Each is an
 * edge with nothing of a ramp on its other side.
 */
export function cheeks({ walk, bike }) {
  const seen = new Map(),
    on = slopes({ walk, bike }),
    alone = ([a, b]) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        n = [((b[1] - a[1]) / l) * 0.15, ((a[0] - b[0]) / l) * 0.15],
        m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      return on([m[0] + n[0], m[1] + n[1]]) === null || on([m[0] - n[0], m[1] - n[1]]) === null;
    };
  for (const f of [...walk, ...bike]) {
    const p = points(f);
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length],
        k = [a, b].map((c) => c.slice(0, 2).join()).sort().join(' ');
      seen.set(k, seen.has(k) ? null : [a, b]);
    });
  }
  return [...seen.values()].filter((e) => e && Math.max(e[0][2], e[1][2]) > 0.02 && Math.min(e[0][2], e[1][2]) < 0.98 && alone(e)).map(([a, b]) => [a, b, [b[0], b[1], -0.1], [a[0], a[1], -0.1]]);
}

/**
 * Where the bollards stand. lines: along the curb, from the data. path(p): whether a point is on the bike path, which stays open.
 * Gives [[x, y], …].
 */
export function bollards(lines, path) {
  const posts = [],
    open = ([x, y]) => [[0, 0], [SIDE, 0], [-SIDE, 0], [0, SIDE], [0, -SIDE]].some(([u, v]) => path([x + u, y + v]));
  for (const l of lines) {
    const p = Array.from({ length: l.length / 2 }, (_, i) => [l[i * 2] / 10, l[i * 2 + 1] / 10]),
      far = [0];
    for (let i = 1; i < p.length; i++) far.push(far[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const long = far[far.length - 1],
      at = (s) => {
        const i = Math.max(1, far.findIndex((f) => f >= s - 1e-9)),
          t = (s - far[i - 1]) / (far[i] - far[i - 1] || 1);
        return [0, 1].map((k) => p[i - 1][k] + t * (p[i][k] - p[i - 1][k]));
      };
    // the parts of the line beside the bike path
    const runs = [];
    for (let s = 0; s <= long; s += 0.1) {
      if (open(at(s))) continue;
      const r = runs[runs.length - 1];
      r && s - r[1] < 0.15 ? (r[1] = s) : runs.push([s, s]);
    }
    let last = null;
    for (const [a, b] of runs) {
      const n = Math.round((b - a) / EVERY);
      for (let i = 0; i <= n; i++) {
        const q = at(n ? a + ((b - a) * i) / n : (a + b) / 2);
        if (last && Math.hypot(last[0] - q[0], last[1] - q[1]) < CLEAR) continue;
        posts.push(q);
        last = q;
      }
    }
  }
  return posts;
}

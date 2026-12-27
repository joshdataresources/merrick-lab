/*
 * Pure: where the street lamps, the traffic lights and the signs stand. Lamps line the sidewalks of the wider streets. A crossing
 * with a light has one for each way that comes in, on the far side, and a street that has to stop has a sign. The two streets
 * whose names are known get a sign with it. In ft, in the design's own axes. All of it is only for looks.
 */
import { nameOf } from '../layout/streets.js';
import { along, green, greenLeft } from './roads.js';

const APART = 80, // ft between lamps
  CURB = 1.8, // ft from the curb to a post
  TRUNK = 5, // ft. A post keeps this far from a tree
  YELLOW = 2.5; // s, the last of the green

/** Steps from a point until something is true, or nothing within so many ft. */
const until = ([x, y], [dx, dy], most, test) => {
  for (let o = 0; o <= most; o += 0.5) if (test([x + dx * o, y + dy * o])) return o;
  return null;
};

/** ground: { walk(p), drive(p) }, whether a point is on a sidewalk, or on a street or bike lane. trees: [[x, y], …]. Gives [x, y, and the way to the street]. */
export function lamps(streets, paths, { walk, drive }, trees) {
  const out = [],
    free = ([x, y]) => !trees.some((t) => Math.hypot(t[0] - x, t[1] - y) < TRUNK) && !out.some((o) => Math.hypot(o[0] - x, o[1] - y) < APART / 2);
  for (const s of streets) {
    if (s.w < 30) continue;
    for (const p of paths.filter((q) => q.street === s))
      for (let d = 24; d < p.len - 14; d += APART) {
        for (const more of [0, 6, -6, 12, -12, 18, -18]) {
          if (d + more < 8 || d + more > p.len - 8) continue;
          const [x, y, dx, dy] = along(p, d + more),
            // the side with the cars. A bike lane or a planted strip on the way there does not count
            [o, e] = [1, -1].map((k) => [until([x, y], [dy * k, -dx * k], 34, (q) => drive(q) && drive([q[0] + dy * k * 9, q[1] - dx * k * 9])), k]).sort((a, b) => (a[0] ?? 99) - (b[0] ?? 99))[0];
          if (o === null) continue;
          const at = [CURB, 2.6, 3.6].map((k) => [x + dy * e * (o - k), y - dx * e * (o - k)]).find((q) => walk(q));
          if (!at || !free(at)) continue;
          out.push([...at, dy * e, -dx * e]);
          break;
        }
      }
  }
  return out;
}

/**
 * Small lamps beside some outlines, such as the lawns or the paths of a park: along each side, apart ft or a little less or more
 * from one to the next, and out ft from its line. Where there is no room, on the other side of the line. near: ft that two are
 * apart at least. least: ft of the shortest line that gets one. free: tells how high the ground is at a point where a lamp can
 * stand, or null. Gives [x, y, height].
 */
export function besideLines(outlines, { out, apart, near, least = near, free }) {
  const at = [];
  for (const r of outlines) {
    const area = r.reduce((a, [x, y], k) => a + x * r[(k + 1) % r.length][1] - r[(k + 1) % r.length][0] * y, 0),
      away = area > 0 ? 1 : -1;
    r.forEach(([x0, y0], i) => {
      const [x1, y1] = r[(i + 1) % r.length],
        l = Math.hypot(x1 - x0, y1 - y0),
        n = l < least ? 0 : Math.max(1, Math.round(l / apart)),
        [u, v] = [(x1 - x0) / l, (y1 - y0) / l];
      for (let k = 0; k < n; k++)
        for (const s of [away, -away]) {
          const d = ((k + 0.5) * l) / n,
            p = [x0 + u * d + v * s * out, y0 + v * d - u * s * out],
            h = at.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < near) ? null : free(p);
          if (h === null) continue;
          at.push([...p, h]);
          break;
        }
    });
  }
  return at;
}

const HANG = 48; // ft from one lamp on the platform to the next
/** Whether the open ground ends within so many ft of a point. open(p): whether a point is on it. */
export const atEdge = ([x, y], open, far = 6) => Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4).some((a) => !open([x + Math.cos(a) * far, y + Math.sin(a) * far]));

/** Whether a point is in the middle of something narrow, that ends within so many ft on two sides across from each other. */
export const amid = ([x, y], open, far = 12) =>
  Array.from({ length: 4 }, (_, i) => (i * Math.PI) / 4).some((a) => [far, -far].every((d) => !open([x + Math.cos(a) * d, y + Math.sin(a) * d])));

/** The lamps over the middle of a platform, as [x, y, how high the platform is]. */
export function onPlatform({ x: [x0, x1], y: [y0, y1], h }) {
  const n = Math.round((x1 - x0) / HANG);
  return Array.from({ length: n }, (_, i) => [x0 + ((i + 0.5) * (x1 - x0)) / n, (y0 + y1) / 2, h]);
}

const ROOMY = 20; // ft. A lamp hangs only where there is so much room under the ceiling
/** The lamps in a hall, in rows under its ceiling, as [x, y, its floor, its ceiling]. above: how high the ceiling is at a point. */
export function inHall({ x: [x0, x1], y: [y0, y1], h }, above) {
  const [n, m] = [(x1 - x0) / HANG, (y1 - y0) / HANG].map(Math.round);
  return Array.from({ length: n * m }, (_, i) => [x0 + (((i % n) + 0.5) * (x1 - x0)) / n, y0 + ((Math.floor(i / n) + 0.5) * (y1 - y0)) / m]).map((p) => [...p, h, above(p)]).filter(([, , , top]) => top - h > ROOMY);
}

const named = (s, names) => nameOf(s.pts[0], s.pts[s.pts.length - 1], s.w, names);

/**
 * { lights, stops }. Each has at: where its post stands, way: where the cars it is for go, and name: the street they come to,
 * where it is known. A light also has arm: ft from the post to over the middle of the lane, and heads: how far along the arm
 * each of its lights hangs.
 */
export function signs({ lanes }, { drive }, names) {
  const lights = [],
    stops = [];
  for (const l of lanes) {
    // one for all the lanes of a street
    if (l.i !== l.many - 1 || !(l.to.light || l.stop)) continue;
    const [x, y, dx, dy] = along(l, l.len),
      right = [dy, -dx],
      name = l.to.streets.filter((s) => s !== l.street).map((s) => named(s, names)).find((n) => n && n !== named(l.street, names)),
      /** The first post beside the lane, so far ahead of its end. */
      post = (far) => {
        const p = [x + dx * far, y + dy * far],
          o = until(p, right, 40, (q) => !drive(q) && !drive([q[0] + right[0] * 2, q[1] + right[1] * 2]));
        return o === null ? null : { at: [p[0] + right[0] * (o + CURB), p[1] + right[1] * (o + CURB)], off: o + CURB };
      };
    if (l.stop) {
      const p = post(-3);
      if (p) stops.push({ at: p.at, way: [dx, dy], name, lane: l });
      continue;
    }
    // past the middle of the crossing, where the curb comes back to the lane
    const mid = (l.to.p[0] - x) * dx + (l.to.p[1] - y) * dy;
    let best = null;
    for (let far = mid + 8; far < mid + 90; far += 2) {
      const p = post(far);
      if (p && p.off < 34 && (!best || p.off < best.off - 3)) best = p;
      // it is close enough to the lane
      if (best && best.off < 16) break;
    }
    if (!best) continue;
    lights.push({ at: best.at, way: [dx, dy], name, lane: l, node: l.to, group: l.group, arm: best.off + (l.many - 1) * 11, heads: l.many > 1 ? [best.off, best.off + (l.many - 1) * 11] : [best.off] });
  }
  return { lights, stops };
}

/** What a light shows: 0 for red, 1 for yellow and 2 for green. */
export const shows = (node, group, time) => (!green(node, group, time) ? 0 : greenLeft(node, group, time) < YELLOW ? 1 : 2);

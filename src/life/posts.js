/*
 * Pure: where the street lamps, the traffic lights and the signs stand. Lamps line the sidewalks of the wider streets. A crossing
 * with a light has one for each way that comes in, on the far side, and a street that has to stop has a sign. The two streets
 * whose names are known get a sign with it. In ft, in the design's own axes. All of it is only for looks.
 */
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

/** The streets that go through a point, each a name: [[name, [x, y]], …]. */
const nameOf = (s, names) =>
  names.find(([, [x, y]]) => {
    const [a, b] = [s.pts[0], s.pts[s.pts.length - 1]],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    // in line with the place where the name is known
    return s.w >= 45 && Math.abs(((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / l) < 10;
  })?.[0];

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
      name = l.to.streets.filter((s) => s !== l.street).map((s) => nameOf(s, names)).find((n) => n && n !== nameOf(l.street, names)),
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

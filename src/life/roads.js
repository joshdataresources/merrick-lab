/*
 * Pure: the streets as something to move on. Lanes for cars, on the right side, with the turns between them and lights where
 * bigger streets meet, and paths for people along the sidewalks. In ft, in the design's own axes. All of it is only for looks.
 */

const LANE = 11;
/** A line with the ft to each of its points, so a place on it can be found by how far along it is. */
export function track(pts) {
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, at, len: at[at.length - 1] };
}
/** The place s ft along a track, and the way it runs there: [x, y, dx, dy]. */
export function along({ pts, at, len }, s) {
  s = Math.max(0, Math.min(len, s));
  let i = 1;
  while (i < at.length - 1 && at[i] < s) i++;
  const l = at[i] - at[i - 1] || 1,
    k = (s - at[i - 1]) / l,
    [[x0, y0], [x1, y1]] = [pts[i - 1], pts[i]];
  return [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, (x1 - x0) / l, (y1 - y0) / l];
}
/** A line moved d ft to its right. */
export function beside(pts, d) {
  const dirs = pts.slice(1).map((p, i) => {
    const l = Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]) || 1;
    return [(p[0] - pts[i][0]) / l, (p[1] - pts[i][1]) / l];
  });
  return pts.map((p, i) => {
    const [a, b] = [dirs[Math.max(0, i - 1)], dirs[Math.min(dirs.length - 1, i)]],
      n = [(a[1] + b[1]) / 2, -(a[0] + b[0]) / 2],
      l = Math.max(0.5, Math.hypot(...n));
    return [p[0] + (n[0] / (l * l)) * d, p[1] + (n[1] / (l * l)) * d];
  });
}
/** A line without its first a ft and its last b ft. */
export function trimmed(pts, a, b) {
  const t = track(pts),
    k = Math.min(1, (t.len * 0.8) / Math.max(1, a + b)),
    [lo, hi] = [a * k, t.len - b * k];
  return [along(t, lo).slice(0, 2), ...pts.filter((_, i) => t.at[i] > lo + 1 && t.at[i] < hi - 1), along(t, hi).slice(0, 2)];
}

const lanesFor = (w) => (w >= 90 ? 3 : w >= 45 ? 2 : 1);
/** How far from the middle of the street the lanes run. The widest one has a median. */
const lanePlace = (w, i) => (w >= 90 ? 18 + i * LANE : w >= 45 ? 6.5 + i * LANE : Math.min(9, w / 4));
const speedFor = (w) => (w >= 90 ? 46 : w >= 45 ? 36 : w >= 30 ? 30 : 24); // ft in a second

/** A smooth turn from the end of one lane to the start of another. */
function turn(a, b) {
  const [x0, y0, ux, uy] = along(a, a.len),
    [x1, y1, vx, vy] = along(b, 0),
    k = ux * vy - uy * vx;
  let c = [(x0 + x1) / 2, (y0 + y1) / 2];
  if (Math.abs(k) > 0.2) {
    const t = ((x1 - x0) * vy - (y1 - y0) * vx) / k;
    if (t > 0 && t < 200) c = [x0 + ux * t, y0 + uy * t];
  } else if (ux * vx + uy * vy < 0) c = [(x0 + x1) / 2 + ux * 22, (y0 + y1) / 2 + uy * 22]; // back the way it came
  const n = 10,
    pts = Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n,
        s = 1 - t;
      return [0, 1].map((j) => s * s * [x0, y0][j] + 2 * s * t * c[j] + t * t * [x1, y1][j]);
    });
  return track(pts);
}

/**
 * ways: [[width, [x, y, …] in tenths, [right, left]], …], cut where the streets meet. right and left: where its sidewalks run, as [from, to] in ft from the middle. frame: the edge of the board, as [x0, y0, x1, y1].
 * Returns { nodes, lanes, doors }. A lane knows its street, where it ends, its speed and the turns it can take. doors: the
 * lanes that come in at the edge of the board.
 */
export function roadsFrom(ways, frame) {
  const nodes = [],
    find = (p) => {
      let n = nodes.find((m) => Math.hypot(m.p[0] - p[0], m.p[1] - p[1]) < 3);
      if (!n) nodes.push((n = { p, id: nodes.length, out: [], streets: [] }));
      return n;
    },
    streets = ways.map(([w, flat, walks = []]) => {
      const pts = [];
      for (let i = 0; i < flat.length; i += 2) pts.push([flat[i] / 10, flat[i + 1] / 10]);
      const s = { w, pts, walks, a: find(pts[0]), b: find(pts[pts.length - 1]) };
      s.a.streets.push(s);
      s.b.streets.push(s);
      return s;
    });
  const atEdge = ([x, y]) => x < frame[0] + 25 || y < frame[1] + 25 || x > frame[2] - 25 || y > frame[3] - 25;
  for (const n of nodes) {
    const wide = n.streets.map((s) => s.w).sort((p, q) => q - p);
    n.edge = n.streets.length === 1 && atEdge(n.p);
    // lights where two bigger streets cross
    n.light = n.streets.length > 2 && wide[0] >= 45 && wide[2] >= 30 ? { shift: (n.id * 7.3) % 26 } : null;
  }
  const room = (n, s) => (n.streets.length < 2 ? (n.edge ? 0 : 14) : Math.max(...n.streets.filter((o) => o !== s).map((o) => o.w / 2)) + 8);
  const lanes = [];
  for (const s of streets)
    for (const [from, to, pts] of [[s.a, s.b, s.pts], [s.b, s.a, [...s.pts].reverse()]])
      for (let i = 0; i < lanesFor(s.w); i++) {
        const t = track(trimmed(beside(pts, lanePlace(s.w, i)), room(from, s), room(to, s)));
        if (t.len < 6) continue;
        const l = { ...t, id: lanes.length, street: s, from, to, i, many: lanesFor(s.w), speed: speedFor(s.w), turns: [], group: 0 };
        const [, , dx, dy] = along(l, l.len);
        l.group = Math.abs(dx) > Math.abs(dy) ? 0 : 1;
        lanes.push(l);
        from.out.push(l);
      }
  for (const l of lanes) {
    if (l.to.edge) continue;
    const [, , ux, uy] = along(l, l.len),
      open = l.to.out.filter((o) => o.street !== l.street).map((o) => {
        const [, , vx, vy] = along(o, 0);
        return { o, a: Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) };
      }),
      // straight on keeps the lane, a right turn is made from the outer one and a left turn from the inner one
      good = open.filter(({ o, a }) => (Math.abs(a) < 0.6 ? o.i === Math.min(l.i, o.many - 1) : a < 0 ? l.i === l.many - 1 && o.i === o.many - 1 : l.i === 0 && o.i === 0)),
      list = good.length ? good : open.length ? open.filter(({ o }) => o.i === 0) : l.to.out.filter((o) => o.i === l.i).map((o) => ({ o, a: Math.PI }));
    l.turns = list.map(({ o, a }) => ({ to: o, path: Object.assign(turn(l, o), { speed: Math.abs(a) < 0.35 ? l.speed : 15, turning: true }), share: (Math.abs(a) < 0.6 ? 5 : 1) * Math.sqrt(o.street.w) }));
  }
  return { nodes, streets, lanes, doors: lanes.filter((l) => l.from.edge) };
}

const CYCLE = 26, // s for both ways
  GREEN = [11.5, 10.5];
/** Whether the light at a crossing is green for one way: 0 for east and west, 1 for north and south. left: the s it stays so. */
export function green(node, group, time) {
  if (!node.light) return true;
  const t = (time + node.light.shift) % CYCLE;
  return group === 0 ? t < GREEN[0] : t > 13 && t < 13 + GREEN[1];
}
export const greenLeft = (node, group, time) => {
  const t = (time + (node.light?.shift || 0)) % CYCLE;
  return group === 0 ? GREEN[0] - t : 13 + GREEN[1] - t;
};

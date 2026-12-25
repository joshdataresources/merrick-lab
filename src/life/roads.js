/*
 * Pure: the streets as something to move on. Lanes for cars, on the right side, with the turns between them and lights where
 * bigger streets meet, and paths for people along the sidewalks. In ft, in the design's own axes. All of it is only for looks.
 */

const LANE = 11,
  HALF = 3.4, // half a car, with a little room beside it
  STEP = 6; // how often the width of a street is measured along it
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
/** The place on a track that is closest to a point: [how far along it is, ft from there to the point]. */
export function closest({ pts, at }, [x, y]) {
  let best = [0, Infinity];
  for (let i = 1; i < pts.length; i++) {
    const [[x0, y0], [x1, y1]] = [pts[i - 1], pts[i]],
      l = at[i] - at[i - 1] || 1,
      s = Math.max(0, Math.min(l, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / l)),
      d = Math.hypot(x - x0 - ((x1 - x0) * s) / l, y - y0 - ((y1 - y0) * s) / l);
    if (d < best[1]) best = [at[i - 1] + s, d];
  }
  return best;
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

/** One lane each way, as the paint on the avenues has it: past 16 ft from the middle they have parking, between bump outs. Only the widest street has more. */
const lanesFor = (w) => (w >= 90 ? 3 : 1);
/** How far from the middle of the street the lanes run. The widest one has a median. */
const lanePlace = (w, i) => (w >= 90 ? 18 + i * LANE : Math.min(9, w / 4));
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

const BAND = 10; // ft
/** A quick test for whether a point is on some ground. polys: outlines with their holes. The edges are sorted into bands, so only the few beside a point are looked at. */
export function ground(polys) {
  const list = polys.map((rings) => {
    const bands = new Map(),
      box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const r of rings)
      r.forEach(([x, y], i) => {
        const [u, v] = r[(i + 1) % r.length];
        box[0] = Math.min(box[0], x), box[1] = Math.min(box[1], y), box[2] = Math.max(box[2], x), box[3] = Math.max(box[3], y); // prettier-ignore
        if (y === v) return;
        for (let b = Math.floor(Math.min(y, v) / BAND); b <= Math.floor(Math.max(y, v) / BAND); b++) bands.has(b) ? bands.get(b).push([x, y, u, v]) : bands.set(b, [[x, y, u, v]]);
      });
    return { box, bands };
  });
  return ([x, y]) =>
    list.some(({ box, bands }) => {
      if (x < box[0] || x > box[2] || y < box[1] || y > box[3]) return false;
      let hit = false;
      for (const [a, b, c, d] of bands.get(Math.floor(y / BAND)) || []) if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit;
      return hit;
    });
}
/**
 * Where the asphalt of a street really is. open(p): whether a point is on it. mid: how far its middle is from the line, to the
 * right. tight: how far from there the closest curb is on each side, which is at a bump out where there is one.
 */
function measure(s, ends, open) {
  const t = track(s.pts),
    sides = [[], []],
    from = s.w >= 90 ? lanePlace(s.w, 0) : 0, // past the median
    most = s.w / 2 + 12; // and here another street opens up
  for (let d = Math.min(ends[0], t.len / 3); d <= t.len - Math.min(ends[1], t.len / 3); d += STEP) {
    const [x, y, dx, dy] = along(t, d),
      at = [1, -1].map((e) => {
        let o = from;
        while (o < most && open([x + dy * e * o, y - dx * e * o])) o += 0.5;
        return o;
      });
    if (at[0] === from || at[1] === from) continue;
    at.forEach((o, k) => o < most && sides[k].push(o));
  }
  if (!sides[0].length || !sides[1].length) return { mid: 0, tight: [s.w / 2, s.w / 2] };
  const usual = sides.map((l) => [...l].sort((p, q) => p - q)[l.length >> 1]),
    mid = (usual[0] - usual[1]) / 2;
  return { mid, tight: [Math.min(...sides[0]) - mid, Math.min(...sides[1]) + mid] };
}
/** A lane without what runs past the end of the asphalt at the edge of the board. */
function onAsphalt(t, open, first, last) {
  const fits = (d) => {
    const [x, y, dx, dy] = along(t, d);
    return [HALF, -HALF].every((o) => open([x + dy * o, y - dx * o]));
  };
  let [a, b] = [0, t.len];
  if (first) while (a < t.len && !fits(a)) a += 2;
  if (last) while (b > a && !fits(b)) b -= 2;
  return b - a < 6 || (!a && b === t.len) ? t : track(cutTo(t, a, b));
}
const cutTo = (t, a, b) => [along(t, a).slice(0, 2), ...t.pts.filter((_, i) => t.at[i] > a + 1 && t.at[i] < b - 1), along(t, b).slice(0, 2)];

const REACH = [-7, 0, 7], // a car as three places along it
  LONG = [-16, -8, 0, 8, 16], // and a bus
  NEAR = 7.4; // ft. Closer than this, the middles of two cars are too close
/** Finds which ways over a crossing can't be used at the same time. hits: for two cars. wide: when one of them is a bus. */
function crossings(paths) {
  const spots = (p, reach) => Array.from({ length: Math.ceil(p.len / 3) + 1 }, (_, i) => along(p, i * 3)).flatMap(([x, y, dx, dy]) => reach.map((r) => [x + dx * r, y + dy * r])),
    all = paths.map((p) => [spots(p, REACH), spots(p, LONG)]),
    box = all.map(([, l]) => [Math.min(...l.map((q) => q[0])), Math.min(...l.map((q) => q[1])), Math.max(...l.map((q) => q[0])) + NEAR, Math.max(...l.map((q) => q[1])) + NEAR]),
    apart = (a, b) => a[0] > b[2] || b[0] > a[2] || a[1] > b[3] || b[1] > a[3],
    meet = (A, B) => A.some(([x, y]) => B.some(([u, v]) => (x - u) ** 2 + (y - v) ** 2 < NEAR * NEAR));
  for (const p of paths) ((p.hits = new Set()), (p.wide = new Set()));
  for (let i = 0; i < paths.length; i++)
    for (let j = i + 1; j < paths.length; j++) {
      const [p, q] = [paths[i], paths[j]];
      // from the same lane they follow each other
      if (p.from === q.from || apart(box[i], box[j])) continue;
      if (meet(all[i][0], all[j][0])) (p.hits.add(q), q.hits.add(p));
      if (p.hits.has(q) || meet(all[i][1], all[j][0]) || meet(all[i][0], all[j][1])) (p.wide.add(q), q.wide.add(p));
    }
}
/** Whether one street goes on as another at a crossing. */
function straight(n, s, o) {
  const way = (q) => {
    const [a, b] = q.a === n ? [q.pts[0], q.pts[1]] : [q.pts[q.pts.length - 1], q.pts[q.pts.length - 2]],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  const [a, b] = [way(s), way(o)];
  return a[0] * b[0] + a[1] * b[1] < -0.9;
}
/** The streets that wait at a crossing without a light: all but the two that run straight on, the widest ones first. */
function waiting(n) {
  if (n.light || n.streets.length < 3) return [];
  let best = [0, null];
  for (const s of n.streets) for (const o of n.streets) if (s !== o && s.w + o.w > best[0] && straight(n, s, o)) best = [s.w + o.w, [s, o]];
  return n.streets.filter((s) => !best[1]?.includes(s));
}

/**
 * ways: [[width, [x, y, …] in tenths, [right, left]], …], cut where the streets meet. right and left: where its sidewalks run, as [from, to] in ft from the middle. frame: the edge of the board, as [x0, y0, x1, y1].
 * open(p): whether a point is on the asphalt. With it, the lanes keep off the bump outs.
 * Returns { nodes, lanes, doors }. A lane knows its street, where it ends, its speed, the turns it can take and whether it has
 * a stop sign. doors: the lanes that come in at the edge of the board.
 */
export function roadsFrom(ways, frame, open = null) {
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
  // a lane ends before the sidewalk of the street that it comes to, so nobody on it has to walk around a car
  const past = (o) => Math.max(o.w / 2 + 8, ...o.walks.filter(Boolean).map((k) => k[1] + 2)),
    room = (n, s) => (n.streets.length < 2 ? (n.edge ? 0 : 14) : Math.max(...n.streets.filter((o) => o !== s && !straight(n, s, o)).map(past), 6));
  const lanes = [];
  for (const s of streets) {
    const { mid, tight } = open ? measure(s, [room(s.a, s), room(s.b, s)], open) : { mid: 0, tight: [s.w / 2, s.w / 2] };
    s.mid = mid;
    for (const [from, to, pts] of [[s.a, s.b, s.pts], [s.b, s.a, [...s.pts].reverse()]])
      for (let i = 0; i < lanesFor(s.w); i++) {
        const side = pts === s.pts ? 0 : 1,
          off = Math.min(lanePlace(s.w, i), Math.max(HALF, tight[side] - HALF - (lanesFor(s.w) - 1 - i) * LANE)) + (side ? -mid : mid);
        let t = track(trimmed(beside(pts, off), room(from, s), room(to, s)));
        if (open && (from.edge || to.edge)) t = onAsphalt(t, open, from.edge, to.edge);
        if (t.len < 6) continue;
        const l = { ...t, id: lanes.length, street: s, from, to, i, many: lanesFor(s.w), speed: speedFor(s.w), turns: [], group: 0 };
        const [, , dx, dy] = along(l, l.len);
        l.group = Math.abs(dx) > Math.abs(dy) ? 0 : 1;
        lanes.push(l);
        from.out.push(l);
      }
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
    l.turns = list.map(({ o, a }) => ({ to: o, path: Object.assign(turn(l, o), { speed: Math.abs(a) < 0.35 ? l.speed : 15, turning: true, from: l, to: o }), share: (Math.abs(a) < 0.6 ? 5 : 1) * Math.sqrt(o.street.w) }));
  }
  for (const n of nodes) {
    const list = waiting(n);
    for (const l of lanes) if (l.to === n) l.stop = list.includes(l.street);
    crossings(lanes.filter((l) => l.to === n).flatMap((l) => l.turns.map((t) => t.path)));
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

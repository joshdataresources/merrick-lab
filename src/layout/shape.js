/* Pure: cutting a shape with a line, the straight box in an odd lot, and the ground between two neighbors. In ft. */
import { common, join, minus, overlap, polyArea, ringArea, sweep } from './clip.js';

const FAR = 1e4;
const sum = (list) => list.reduce((a, b) => a + b, 0);
const area = (polys) => sum(polys.map(polyArea));
const tenth = (v) => Math.round(v * 10) / 10;

/** The box around some polygons: [x0, y0, x1, y1]. */
export function bounds(polys) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [r] of polys)
    for (const [x, y] of r) {
      if (x < b[0]) b[0] = x;
      if (y < b[1]) b[1] = y;
      if (x > b[2]) b[2] = x;
      if (y > b[3]) b[3] = y;
    }
  return b;
}

/** Where a line runs through some polygons: [[from, to], ...] along it, in ft from p. */
export function through(polys, p, u) {
  const at = [],
    n = [-u[1], u[0]];
  for (const poly of polys)
    for (const r of poly)
      r.forEach((a, i) => {
        const b = r[(i + 1) % r.length],
          da = (a[0] - p[0]) * n[0] + (a[1] - p[1]) * n[1],
          db = (b[0] - p[0]) * n[0] + (b[1] - p[1]) * n[1];
        if (da > 0 === db > 0) return;
        const k = da / (da - db);
        at.push((a[0] + (b[0] - a[0]) * k - p[0]) * u[0] + (a[1] + (b[1] - a[1]) * k - p[1]) * u[1]);
      });
  at.sort((x, y) => x - y);
  const out = [];
  for (let i = 0; i + 1 < at.length; i += 2) if (at[i + 1] - at[i] > 0.5) out.push([at[i], at[i + 1]]);
  return out;
}

/** The stretches that are in both of two lists. */
const both = (A, B) => A.flatMap(([a, b]) => B.map(([c, d]) => [Math.max(a, c), Math.min(b, d)])).filter(([a, b]) => b > a);

/** True when a point is inside one of some polygons. */
const within = (polys, [x, y]) =>
  polys.some((poly) =>
    poly.reduce((odd, r) => {
      r.forEach(([x0, y0], i) => {
        const [x1, y1] = r[(i + r.length - 1) % r.length];
        if (y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) odd = !odd;
      });
      return odd;
    }, false),
  );

/**
 * Some polygons cut along a line from p to q, as a list of parts. The line is run on to the edges of what it is drawn
 * across, and no further, so one wing can be cut off without cutting the next one. Nothing when it does not go through.
 */
export function cutBy(polys, [p, q]) {
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
  if (l < 2) return null;
  const u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l],
    n = [-u[1], u[0]],
    at = (along, side) => [p[0] + u[0] * along + n[0] * side, p[1] + u[1] * along + n[1] * side],
    // where there is ground on both sides of the line. A line can run right along a wall
    chords = both(through(polys, at(0, 0.3), u), through(polys, at(0, -0.3), u)).map(([a, b]) => ({ a, b, on: Math.min(b, l) - Math.max(a, 0) }));
  const best = chords.reduce((m, c) => (c.on > (m ? m.on : 0) ? c : m), null);
  if (!best) return null;
  const drawn = (c) => c === best || c.on > 0.6 * (c.b - c.a);
  const half = (s) => [[[at(-FAR, 0), at(FAR, 0), at(FAR, s * FAR), at(-FAR, s * FAR)]]],
    sides = [common(polys, half(1)), common(polys, half(-1))];
  // a part is one piece on one side, and what it hangs together with where the line was not drawn
  const pieces = sides.flat().map((poly) => ({ polys: [poly], of: null })),
    find = (pt) => pieces.find((x) => within(x.polys, pt)),
    root = (x) => (x.of ? root(x.of) : x);
  const touched = new Set();
  for (const c of chords) {
    const mid = (c.a + c.b) / 2,
      [x, y] = [find(at(mid, 0.3)), find(at(mid, -0.3))];
    if (!x || !y) continue;
    if (drawn(c)) touched.add(x).add(y);
    else if (root(x) !== root(y)) root(x).of = root(y);
  }
  const groups = new Map();
  for (const x of pieces) groups.set(root(x), [...(groups.get(root(x)) || []), x]);
  const parts = [...groups.values()].filter((g) => g.some((x) => touched.has(x))),
    loose = [...groups.values()].filter((g) => !parts.includes(g)).flat();
  if (parts.length < 2) return null;
  parts[0].push(...loose); // a separate piece that the line did not reach stays with the first part
  return parts.map((g) => (g.length > 1 ? join(g.flatMap((x) => x.polys)) : g[0].polys));
}

const ROWS = 48;
/** The biggest upright rectangle inside some polygons, as [x0, y0, x1, y1]. */
function upright(polys) {
  const [, y0, , y1] = bounds(polys),
    corners = polys.flatMap((p) => p.flat().map((c) => c[1])),
    ys = [...new Set([...corners, ...Array.from({ length: ROWS + 1 }, (_, i) => y0 + ((y1 - y0) * i) / ROWS)].map(tenth))].sort((a, b) => a - b),
    // just inside each strip, so an edge that runs along it counts for the right side
    rows = ys.slice(1).map((b, i) => [0.02, 0.98].map((k) => through(polys, [0, ys[i] + (b - ys[i]) * k], [1, 0])));
  let best = [0, null];
  for (let i = 0; i < rows.length; i++) {
    let free = [[-Infinity, Infinity]];
    for (let j = i; j < rows.length && free.length; j++) {
      free = both(both(free, rows[j][0]), rows[j][1]);
      for (const [a, b] of free) if ((b - a) * (ys[j + 1] - ys[i]) > best[0]) best = [(b - a) * (ys[j + 1] - ys[i]), [a, ys[i], b, ys[j + 1]]];
    }
  }
  return best;
}

/** Polygons turned around the origin. */
export const turn = (polys, a) => polys.map((p) => p.map((r) => r.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)])));

/**
 * The biggest box that fits in a lot of any shape, lined up with one of its edges. The streets run straight, so a box
 * along them is taken unless a turned one is clearly bigger.
 */
export function boxIn(polys) {
  const ways = new Map([[0, 0]]);
  for (const [r] of polys)
    r.forEach((p, i) => {
      const q = r[(i + 1) % r.length],
        l = Math.hypot(q[0] - p[0], q[1] - p[1]),
        a = Math.atan2(q[1] - p[1], q[0] - p[0]),
        k = Math.round((((a % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2)) * 50) / 50;
      if (l > 15 && k > 0.04 && k < Math.PI / 2 - 0.04) ways.set(k, ((a % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2));
    });
  let best = [0, null, 0];
  for (const a of ways.values()) {
    const [size, b] = upright(a ? turn(polys, -a) : polys);
    if (b && size > best[0] * (a && !best[2] ? 1.15 : 1)) best = [size, b, a];
  }
  if (!best[1]) return null;
  const [x0, y0, x1, y1] = best[1],
    out = turn([[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]], best[2])[0];
  return out.map((r) => r.map((c) => c.map(tenth)));
}

/** The way the longest edge of a polygon runs, as an angle that is the least turn away from upright. */
export function turned(poly) {
  const r = poly[0],
    [, a] = r.reduce(
      (m, p, i) => {
        const q = r[(i + 1) % r.length],
          l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        return l > m[0] ? [l, Math.atan2(q[1] - p[1], q[0] - p[0])] : m;
      },
      [0, 0],
    ),
    k = a - Math.round(a / (Math.PI / 2)) * (Math.PI / 2);
  return Math.abs(k) < 0.02 ? 0 : k;
}

/** True for one upright rectangle. */
export const isBox = (polys) => {
  const [x0, y0, x1, y1] = bounds(polys);
  return polys.length === 1 && polys[0].length === 1 && Math.abs(polyArea(polys[0]) - (x1 - x0) * (y1 - y0)) < 0.01 * polyArea(polys[0]) + 1;
};

const ALLEY = 15; // ft. Two neighbors this close can become one, and the gap between them is filled
const FACE = 10; // ft. They have to face each other for at least this long

/** The ground between two neighbors, running a little into both, or null when they are not side by side. gap: how far apart they can be. */
export function between(A, B, GAP = ALLEY) {
  const [a, b] = [bounds(A), bounds(B)],
    out = [];
  if (a[0] - b[2] > GAP || b[0] - a[2] > GAP || a[1] - b[3] > GAP || b[1] - a[3] > GAP) return null;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const c = common(
      A.flatMap((p) => sweep(p, [dx * GAP, dy * GAP])),
      B.flatMap((p) => sweep(p, [-dx * GAP, -dy * GAP])),
    );
    for (const p of c) {
      const s = bounds([p]);
      if ((dx ? s[3] - s[1] : s[2] - s[0]) >= FACE && area([p]) > 1) out.push(p);
    }
  }
  return out.length ? out : null;
}

/** A polygon made smaller by d on every side, for drawing it as a tile. As it is when there is no room for that. */
export function inset(poly, d) {
  const was = [poly],
    r = ringArea(poly[0]) > 0 ? poly[0] : [...poly[0]].reverse(),
    lines = r
      .map((p, i) => [p, r[(i + 1) % r.length]])
      .filter(([p, q]) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.5)
      .map(([p, q]) => {
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]),
          u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
        return { p: [p[0] - u[1] * d, p[1] + u[0] * d], u };
      });
  const pts = lines.map((b, i) => {
    const a = lines[(i + lines.length - 1) % lines.length],
      k = a.u[0] * b.u[1] - a.u[1] * b.u[0];
    if (Math.abs(k) < 0.05) return b.p;
    const t = ((b.p[0] - a.p[0]) * b.u[1] - (b.p[1] - a.p[1]) * b.u[0]) / k;
    return [a.p[0] + a.u[0] * t, a.p[1] + a.u[1] * t];
  });
  // where the new corners cross over each other, only what is still inside counts
  const out = pts.length > 2 && ringArea(pts) > 0 ? common([[pts]], was) : [],
    whole = out.length && poly.length > 1 ? minus(out, poly.slice(1).map((h) => [h]), true) : out;
  return area(whole) > 0.5 * polyArea(poly) && overlap(whole, was) > 0.99 * area(whole) ? whole : was;
}

const CLOSE = 8; // ft. A cut or a move this close to a corner or an edge goes to it

const ODD = 0.4; // how much longer a cut along a way with little wall counts
/**
 * The line that cuts straight across a shape at a point, the shortest way that its walls run, going a little past both. Close to a
 * corner, such as the notch of an L, it goes through the corner. turned: square to that way.
 */
export function crossLine(polys, p, turned = false) {
  if (!within(polys, p)) return null;
  // the ways its walls run, each with the walls square to it, and how much wall there is of each
  const ways = [];
  for (const [r] of polys)
    r.forEach((a, i) => {
      const b = r[(i + 1) % r.length],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 15) return;
      const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
        way = ways.find(({ u: w }) => Math.min(Math.abs(w[0] * u[1] - w[1] * u[0]), Math.abs(w[0] * u[0] + w[1] * u[1])) < 0.02);
      if (way) way.wall += l;
      else ways.push({ u, wall: l });
    });
  const most = Math.max(...ways.map((w) => w.wall));
  const chord = (q, u) => through(polys, q, u).find(([a, b]) => a <= 0.01 && b >= -0.01);
  let best = null;
  for (const { u: w, wall } of ways)
    for (const u of [w, [-w[1], w[0]]]) {
      const c = chord(p, u),
        l = c && (c[1] - c[0]) * (1 + ODD * (1 - wall / most));
      if (c && (!best || l < best.l - 1)) best = { u, l };
    }
  if (!best) return null;
  // the closest corner beside the line, if the line can go through it
  const u = turned ? [-best.u[1], best.u[0]] : best.u,
    n = [-u[1], u[0]],
    c0 = chord(p, u);
  if (!c0) return null;
  const [a, b] = c0;
  const off = polys
    .flatMap((x) => x.flat())
    .map(([x, y]) => [(x - p[0]) * n[0] + (y - p[1]) * n[1], (x - p[0]) * u[0] + (y - p[1]) * u[1]])
    .filter(([d, along]) => Math.abs(d) < CLOSE && along > a - CLOSE && along < b + CLOSE)
    .sort((x, y) => Math.abs(x[0]) - Math.abs(y[0]));
  for (const d of [...off.map((o) => o[0]), 0]) {
    const q = [p[0] + n[0] * d, p[1] + n[1] * d],
      // on the side where the point is, as a chord along a wall has two lengths
      c = through(polys, [q[0] - n[0] * Math.sign(d) * 0.3, q[1] - n[1] * Math.sign(d) * 0.3], u).find(([x, y]) => x <= CLOSE && y >= -CLOSE);
    if (!c) continue;
    const line = [c[0] - 2, c[1] + 2].map((k) => [q[0] + u[0] * k, q[1] + u[1] * k]);
    if (cutBy(polys, line)) return line;
  }
  return null;
}

/**
 * A step that lines a moved shape up with the edges of what it comes close to, in x and in y apart. tiers: lists of
 * polygons, the ones that matter most first. An edge of a later list only counts when none of the ones before is close.
 */
export const snapMove = (polys, tiers, by) => {
  const b = bounds(polys).map((v, i) => v + by[i % 2]);
  return by.map((v, k) => {
    const hit = tiers.map((near) => closest(b, near, k)).find((d) => Math.abs(d) <= CLOSE);
    return hit === undefined ? v : tenth(v + hit);
  });
};
/** How far a box is from the closest edge that faces it, in x (k 0) or in y (k 1). */
function closest(b, near, k) {
  const o = 1 - k;
  let best = CLOSE + 0.01;
  for (const p of near)
    p[0].forEach((q, i) => {
      const r = p[0][(i + 1) % p[0].length];
      if (Math.abs(q[k] - r[k]) > 1 || Math.abs(q[o] - r[o]) < 15) return;
      if (Math.max(q[o], r[o]) < b[o] - CLOSE || Math.min(q[o], r[o]) > b[o + 2] + CLOSE) return;
      for (const side of [b[k], b[k + 2]]) if (Math.abs(q[k] - side) < Math.abs(best)) best = q[k] - side;
    });
  return best;
}

/** "60 by 100 ft", along its own sides. "Up to" when it does not fill that. */
export function sizeText(polys) {
  const big = polys.reduce((m, p) => (!m || polyArea(p) > polyArea(m) ? p : m), null);
  if (!big) return '';
  const a = turned(big),
    [x0, y0, x1, y1] = bounds(a ? turn(polys, -a) : polys),
    [w, d] = [x1 - x0, y1 - y0];
  return `${area(polys) > 0.97 * w * d ? '' : 'Up to '}${Math.round(w)} by ${Math.round(d)} ft`;
}

const BESIDE = 0.8; // ft to each side of a lot line. A building has to cover both
/** The lot lines around a lot, without the parts that one building or deck covers on both sides: [[from, to], ...]. over: the ground of each building. */
export function linesOf(foot, over) {
  const out = [];
  for (const poly of foot)
    for (const r of poly)
      r.forEach((p, i) => {
        const q = r[(i + 1) % r.length],
          l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (l < 0.1) return;
        const u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l],
          at = (along, side) => [p[0] + u[0] * along - u[1] * side, p[1] + u[1] * along + u[0] * side],
          hid = over.flatMap((g) => both(through(g, at(0, BESIDE), u), through(g, at(0, -BESIDE), u))).map(([a, b]) => [Math.max(0, a), Math.min(l, b)]).filter(([a, b]) => b - a > 0.5).sort((a, b) => a[0] - b[0]);
        if (!hid.length) return out.push([p, q]);
        let from = 0;
        for (const [a, b] of [...hid, [l, l]]) {
          if (a - from > 1) out.push([at(from, 0), at(a, 0)]);
          from = Math.max(from, b);
        }
      });
  return out;
}

// Pure: how a park is laid out that the user makes on a lot. It is one of four kinds, never a mix, and its seed says where its
// curved paths, benches, trees, fountain and gazebo go: another seed gives another arrangement. The same park is the same every
// time. square: it is laid out at right angles and not in curves (see square.js). Parks from before there were kinds have none, and
// keep the straight paths of garden.js. In ft, in the design's own axes.
// How wide, how far apart and how many are looks, not rules.
import { dice } from '../scene/dice.js';
import { curved, polyArea } from './clip.js';
import { inside } from './edits.js';
import { fitsRound, openSpots, round, SIZES, WALK } from './garden.js';
import { fromSides } from './grove.js';
import { bounds, turned } from './shape.js';
import { bedsOn, fountainOn, gazeboOn, squareAt, squared, treesOn } from './square.js';

/** The kinds, by the name on the menu. has: what one comes with. ground: what its paths are made of. wide: ft of a path. */
export const PARKS = {
  park: { name: 'Park', has: ['trees', 'paths', 'benches', 'fountain', 'gazebo'], ground: 'paving', wide: 8 },
  plaza: { name: 'Plaza', has: ['trees', 'paths', 'benches', 'fountain'], ground: 'civic-paver', wide: 0 },
  arboretum: { name: 'Arboretum', has: ['trees', 'paths', 'benches', 'gazebo'], ground: 'open', wide: 6 },
  trails: { name: 'Trails', has: ['trees', 'paths', 'benches'], ground: 'open', wide: 5 },
};
/** What a new park can start with, by the buttons of the Park tool: only grass, paths on it, trees on it, or all that belongs to its kind. */
export const STARTS = { grass: { trees: false }, path: { trees: false, paths: true }, trees: {}, full: null };
/** What a park can come with, other than its trees. Bushes are never there until someone asks for them, so older parks stay as they were. */
export const FEATURES = ['paths', 'benches', 'fountain', 'gazebo'];
export const GAZEBO = { r: 9, sizes: [1, 0.75], round: 3 }; // ft from the middle to a corner, how big it can be, and ft of free ground around it
export const BENCH = { long: 6, deep: 2 }; // ft

const SMALL = 16000, // sq ft. A smaller park has a fountain or a gazebo, not both, and narrower paths
  LARGE = 45000; // and from here on a path goes around too
const area = (polys) => polys.reduce((a, p) => a + polyArea(p), 0);
const biggest = (polys) => polys.reduce((m, p) => (polyArea(p) > polyArea(m) ? p : m));
const tenth = (v) => Math.round(v * 10) / 10;
const between = (r, a, b) => a + (b - a) * r();
/** Numbers of its own for each part of a park, so nothing else moves when one part is taken out. */
const part = (seed, n) => dice(1 + ((seed * 977 + n * 7919) % 1000003));

/** What a new park starts with: { paths: true, … }. A small one gets a fountain or a gazebo, whichever comes up. */
export function startsWith(kind, foot, seed) {
  const has = new Set(PARKS[kind].has);
  if (has.has('fountain') && has.has('gazebo') && area(foot) < SMALL) has.delete(part(seed, 1)() < 0.5 ? 'fountain' : 'gazebo');
  return Object.fromEntries(FEATURES.filter((k) => has.has(k)).map((k) => [k, true]));
}

/** Points in an order that looks random. */
function mixed(list, r) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const k = Math.floor(r() * (i + 1));
    [out[i], out[k]] = [out[k], out[i]];
  }
  return out;
}
/** A round thing somewhere on open ground: { at, s, h }, as big as it can be there, or nothing. share: how open, from the most open place down. */
function somewhere(foot, sizes, wide, here, r, share) {
  const spots = openSpots(foot, here.out),
    most = Math.max(0, ...spots.map((s) => s.free));
  for (const s of sizes) {
    const list = mixed(spots.filter(({ free }) => free >= wide(s) && free >= most * share), r);
    for (const { p } of list.slice(0, 160)) {
      const h = fitsRound(foot, wide(s), p, here);
      if (h !== null) return { at: p.map(tenth), s, h };
    }
  }
  return null;
}
/** Where the fountain goes. r: how wide the drawn one is. here: { out: what stands there, height: of the ground at a point }. */
export const fountainSpot = (foot, c, r, here) => (c.square ? fountainOn(foot, c, SIZES, (s) => r * s + WALK, here) : somewhere(foot, SIZES, (s) => r * s + WALK, here, part(c.seed, 2), 0.72));
/** Where the gazebo goes: { at, s, h, turn }. keep: round places it stays off, as [[x, y], r]. */
export function gazeboSpot(foot, c, here, keep = []) {
  const r = part(c.seed, 3),
    out = [...here.out, ...keep.map(([at, wide]) => round(at, wide))],
    wide = (s) => GAZEBO.r * s + GAZEBO.round;
  if (c.square) return gazeboOn(foot, c, GAZEBO.sizes, wide, here, out, keep.length > 0);
  const is = somewhere(foot, GAZEBO.sizes, wide, { ...here, out }, r, 0.45);
  return is && { ...is, turn: r() * 0.785 };
}
/** The most open place, more or less, where the paths of a park without a fountain meet. */
export function hubOf(foot, seed, out) {
  const spots = openSpots(foot, out);
  if (!spots.length) {
    const [x0, y0, x1, y1] = bounds(foot);
    return [(x0 + x1) / 2, (y0 + y1) / 2];
  }
  const most = Math.max(...spots.map((s) => s.free)),
    good = spots.filter((s) => s.free >= most * 0.72);
  return good[Math.floor(part(seed, 2)() * good.length)].p.map(tenth);
}

// ---- Curves

/** A smooth line through some points, with a point about every 4 ft. closed: it ends where it starts. */
export function smooth(pts, closed = false) {
  const n = pts.length,
    at = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]),
    out = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)],
      m = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 4));
    for (let k = 0; k < m; k++) {
      const t = k / m;
      out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
    }
  }
  if (!closed) out.push(at(n - 1));
  return out;
}
/** The ground of a path along a line, w ft wide. */
function band(line, w, closed = false) {
  const n = line.length,
    side = (s) =>
      line.map(([x, y], i) => {
        const a = closed ? line[(i + n - 1) % n] : line[Math.max(0, i - 1)],
          b = closed ? line[(i + 1) % n] : line[Math.min(n - 1, i + 1)],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [x - ((b[1] - a[1]) / l) * s, y + ((b[0] - a[0]) / l) * s];
      }),
    [p, q] = [side(w / 2), side(-w / 2)];
  if (!closed) return [[...p, ...q.reverse()]];
  return area([[p]]) > area([[q]]) ? [p, q] : [q, p];
}
/** How far it is from a point in some direction to the nearest side of any outline. */
function reach([x, y], [u, v], polys) {
  let near = Infinity;
  for (const poly of polys)
    for (const r of poly)
      for (let i = 0; i < r.length; i++) {
        const [x0, y0] = r[i],
          [x1, y1] = r[(i + 1) % r.length],
          d = u * (y1 - y0) - v * (x1 - x0);
        if (Math.abs(d) < 1e-9) continue;
        const t = ((x0 - x) * (y1 - y0) - (y0 - y) * (x1 - x0)) / d,
          k = ((x0 - x) * v - (y0 - y) * u) / d;
        if (t > 0 && k >= 0 && k <= 1 && t < near) near = t;
      }
  return near;
}
/** A way around a point, at some share of the way to the sides. */
function loop(own, out, hub, share, w, r) {
  const n = 18,
    all = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 2 * Math.PI,
        far = reach(hub, [Math.cos(a), Math.sin(a)], [own, ...out]);
      return { a, far, d: far * (share + (r() - 0.5) * 0.16) };
    }),
    // no sharp turns: each is like the ones beside it
    even = all.map((_, i) => [-2, -1, 0, 1, 2].reduce((s, k) => s + all[(i + k + n) % n].d * [0.1, 0.24, 0.32, 0.24, 0.1][k + 2], 0));
  return smooth(all.map(({ a, far }, i) => { const d = Math.max(w * 1.6, Math.min(even[i], far - w / 2 - 7)); return [hub[0] + Math.cos(a) * d, hub[1] + Math.sin(a) * d]; }), true); // prettier-ignore
}
/** Where paths come in: around the outline, about as far apart from each other. */
function gates([ring], n, r) {
  const sides = ring.map((a, i) => [a, ring[(i + 1) % ring.length]]).map(([a, b]) => ({ a, b, l: Math.hypot(b[0] - a[0], b[1] - a[1]) })),
    around = sides.reduce((s, e) => s + e.l, 0),
    first = r();
  return Array.from({ length: n }, (_, i) => {
    let d = (((first + i + (r() - 0.5) * 0.5) / n + 1) % 1) * around;
    for (const { a, b, l } of sides) {
      if (d <= l) return [0, 1].map((k) => a[k] + ((b[k] - a[k]) * d) / l);
      d -= l;
    }
    return ring[0];
  });
}
/** A curved way from one point to another, and some ft on. It bends to one side or to both, as far as the park has room for it. */
function bend(own, from, to, r, on = 0) {
  const d = [to[0] - from[0], to[1] - from[1]],
    l = Math.hypot(...d) || 1,
    n = [-d[1] / l, d[0] / l],
    big = l * between(r, 0.08, 0.17) * (r() < 0.5 ? 1 : -1),
    [b, c] = r() < 0.45 ? [big, -big * 0.8] : [big, big * 0.8],
    at = (k, off) => [0, 1].map((i) => from[i] + d[i] * k + n[i] * off),
    within = (k, off) => {
      for (let i = 0; i < 5 && !(inside(own, at(k, off)) && fromSides(at(k, off), [own]) > 6); i++) off /= 2;
      return at(k, off);
    };
  return smooth([from, within(0.33, b), within(0.68, c), to, ...(on ? [at(1 + on / l, 0)] : [])]);
}
/** The longer way through a park from a point, and the way across: { d, e, D, long }. D: how far it goes both ways. long: it is a strip. */
function lengthwise(own, hub) {
  const a = turned(own),
    u = [Math.cos(a), Math.sin(a)],
    v = [-u[1], u[0]],
    span = (d) => own[0].map(([x, y]) => (x - hub[0]) * d[0] + (y - hub[1]) * d[1]).reduce(([lo, hi], t) => [Math.min(lo, t), Math.max(hi, t)], [Infinity, -Infinity]),
    [U, V] = [span(u), span(v)],
    [l, w] = [U[1] - U[0], V[1] - V[0]];
  return l >= w ? { d: u, e: v, D: U, E: V, long: l > 3 * w } : { d: v, e: u, D: V, E: U, long: w > 3 * l };
}
/** A place k ft along a park, at some share of the way to one of its sides. */
function aside(own, hub, d, e, k, share) {
  const q = [0, 1].map((j) => hub[j] + d[j] * k),
    s = Math.sign(share) || 1,
    // on ground outside of the park, such as in a corner, it stays in the middle
    off = inside(own, q) ? Math.min(400, reach(q, [e[0] * s, e[1] * s], [own])) * share : 0;
  return [0, 1].map((j) => q[j] + e[j] * off);
}
/** Entrances of a strip, on both of its long sides in turn, with a short way from each to the nearest path. */
function doors(own, hub, { d, e, D }, line, w, r) {
  const n = Math.max(2, Math.round((D[1] - D[0]) / 190)),
    first = r() < 0.5 ? 0 : 1;
  return Array.from({ length: n }, (_, i) => aside(own, hub, d, e, D[0] + ((D[1] - D[0]) * (i + 0.5 + (r() - 0.5) * 0.5)) / n, (i + first) % 2 ? 0.999 : -0.999)).map((g) => ({ line: bend(own, nearest(line, g), g, r, 8), w }));
}
const nearest = (line, p) => line.reduce((m, q) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(m[0] - p[0], m[1] - p[1]) ? q : m));

/** The lines that paths run along, for each kind that has them: { line, w, closed }. big: large enough for one more. */
const LINES = {
  park(own, out, hub, w, big, r) {
    const way = lengthwise(own, hub),
      { d, e, D } = way;
    if (way.long) {
      // one that winds along the strip, through the place where they meet
      const n = Math.max(3, Math.round((D[1] - D[0]) / 115)),
        side = r() < 0.5 ? 1 : -1,
        at = Array.from({ length: n + 1 }, (_, i) => (i === 0 ? D[0] - 10 : i === n ? D[1] + 10 : D[0] + ((D[1] - D[0]) * (i + (r() - 0.5) * 0.4)) / n)).filter((k) => Math.abs(k) > 55),
        line = smooth([...at.map((k, i) => ({ k, p: k < D[0] || k > D[1] ? [0, 1].map((j) => hub[j] + d[j] * k) : aside(own, hub, d, e, k, (i % 2 ? side : -side) * between(r, 0.2, 0.55)) })), { k: 0, p: hub }].sort((a, b) => a.k - b.k).map((q) => q.p));
      return [{ line, w }, ...doors(own, hub, way, line, w, r)];
    }
    const around = own[0].reduce((s, a, i) => s + Math.hypot(a[0] - own[0][(i + 1) % own[0].length][0], a[1] - own[0][(i + 1) % own[0].length][1]), 0),
      ways = gates(own, Math.max(3, Math.min(6, Math.round(around / 230))), r).map((g) => ({ line: bend(own, hub, g, r, 8), w }));
    return big ? [...ways, { line: loop(own, out, hub, 0.56, w, r), w, closed: true }] : ways;
  },
  // one way around, and a few that lead to it
  arboretum(own, out, hub, w, big, r) {
    const way = lengthwise(own, hub),
      { d, e, D } = way;
    if (way.long) {
      const n = Math.max(3, Math.round((D[1] - D[0]) / 80)),
        at = Array.from({ length: n }, (_, i) => D[0] + 22 + ((D[1] - D[0] - 44) * i) / (n - 1)),
        side = (s) => at.map((k, i) => aside(own, hub, d, e, k, s * (i === 0 || i === n - 1 ? 0.3 : between(r, 0.38, 0.74)))),
        line = smooth([...side(1), ...side(-1).reverse()], true);
      return [{ line, w, closed: true }, ...doors(own, hub, way, line, w, r)];
    }
    const outer = loop(own, out, hub, 0.68, w, r),
      ways = gates(own, big ? 4 : 2, r).map((g) => ({ line: bend(own, nearest(outer, g), g, r, 8), w }));
    if (!big) return [{ line: outer, w, closed: true }, ...ways];
    // a large one has a smaller way around inside it, with two that lead to it
    const inner = loop(own, out, hub, 0.33, w, r),
      a = r() * 6.283;
    return [{ line: outer, w, closed: true }, ...ways, { line: inner, w, closed: true }, ...[a, a + 2.6].map((t) => nearest(outer, [hub[0] + 1e4 * Math.cos(t), hub[1] + 1e4 * Math.sin(t)])).map((p) => ({ line: bend(own, p, nearest(inner, p), r), w }))];
  },
  // two that wind along the park and cross each other, and in a large one that is no strip one more the other way
  trails(own, out, hub, w, big, r) {
    const { d, e, D, E, long } = lengthwise(own, hub),
      strand = (d, e, [lo, hi], turns, sign) => {
        const step = (hi - lo) / turns;
        return smooth(Array.from({ length: turns + 1 }, (_, i) => (i === 0 || i === turns ? [0, 1].map((j) => hub[j] + d[j] * (i ? hi + 10 : lo - 10)) : aside(own, hub, d, e, lo + step * (i + (r() - 0.5) * 0.4), (i % 2 ? 1 : -1) * sign * between(r, 0.3, 0.68)))));
      },
      count = ([lo, hi], wide) => Math.max(3, Math.round((hi - lo) / Math.max(long ? 85 : 60, wide * 0.42))),
      turns = count(D, E[1] - E[0]);
    return [{ line: strand(d, e, D, turns, 1), w }, { line: strand(d, e, D, turns, -1), w }, ...(big && !long ? [{ line: strand(e, d, E, count(E, D[1] - D[0]), 1), w }] : [])];
  },
};

/** The planted islands of a plaza, as [x, y, r]. A tree stands in the middle of each. keep: round places without one, as [[x, y], r]. */
export function islands(foot, seed, out, keep) {
  const r = part(seed, 5),
    made = [];
  for (const { p, free } of mixed(openSpots(foot, out), r)) {
    const wide = between(r, 5, 8);
    if (free < wide + 9 || keep.some(([at, k]) => Math.hypot(at[0] - p[0], at[1] - p[1]) < k + wide + 9) || made.some((m) => Math.hypot(m[0] - p[0], m[1] - p[1]) < m[2] + wide + 26)) continue;
    made.push([...p.map(tenth), tenth(wide)]);
  }
  return made;
}

/** The paving of a plaza: all of it but what is in the way. */
const tiled = (foot, off) => curved.minus(foot, off).filter((p) => polyArea(p) > 20);
/**
 * What is paved, as polygons. hub: where the paths meet. place: ft of paving around it. fountain: { at, wide } that has paving of
 * its own. gazebo: { at, s } that a path leads to. beds: the islands of a plaza.
 */
export function pavedIn(foot, { kind, seed }, { hub, place, fountain, gazebo, out = [], beds = [] }) {
  const own = foot.find((p) => inside(p, hub)) ?? biggest(foot),
    off = [...out, ...(fountain ? [round(fountain.at, fountain.wide)] : [])];
  if (kind === 'plaza') return tiled(foot, [...off, ...beds.map(([x, y, r]) => round([x, y], r))]);
  const r = part(seed, 4),
    size = area([own]),
    w = PARKS[kind].wide * (size < SMALL ? 0.75 : 1),
    lines = LINES[kind](own, out, hub, w, size > LARGE, r),
    all = lines.map(({ line, w, closed }) => band(line, w, closed));
  // where the paths meet there is a round place. A fountain or a gazebo that no path comes by gets one of its own
  const middle = kind === 'park' || fountain,
    spur = (to) => {
      const from = nearest(lines.flatMap((l) => l.line).filter((p) => inside(own, p)).concat(middle && Math.hypot(hub[0] - to[0], hub[1] - to[1]) > 1 ? [hub] : []), to);
      if (Math.hypot(from[0] - to[0], from[1] - to[1]) > w) all.push(band(bend(own, from, to, r), w));
    };
  if (middle) all.push(round(hub, place));
  if (fountain) spur(fountain.at);
  if (gazebo) {
    all.push(round(gazebo.at, GAZEBO.r * gazebo.s + 2.5));
    spur(gazebo.at);
  }
  return curved.minus(curved.common(curved.join(all), [own]), off).filter((p) => polyArea(p) > 6 * w);
}

/**
 * Points beside the edge of some outlines, about every so many ft, as [x, y, and the way to the outline]. off: ft from the edge.
 * free(p, way): whether one can be there. most: how many.
 */
export function beside(polys, { every, off, first = 0.5, free, most = Infinity }) {
  const out = [];
  for (const ring of polys.flat()) {
    const n = ring.length,
      turn = ring.reduce((s, [x, y], i) => s + x * ring[(i + 1) % n][1] - ring[(i + 1) % n][0] * y, 0) > 0 ? 1 : -1;
    let left = every * first;
    for (let i = 0; i < n && out.length < most; i++) {
      const [a, b] = [ring[i], ring[(i + 1) % n]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 1e-6) continue;
      const [u, v] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      for (; left <= l; left += every) {
        const q = [a[0] + u * left, a[1] + v * left];
        // the side of the edge that is not paved. A hole has it inside
        for (const s of [turn, -turn]) {
          const way = [-v * s, u * s],
            p = [q[0] - way[0] * off, q[1] - way[1] * off];
          if (free(p, way)) {
            out.push([...p, ...way]);
            break;
          }
        }
      }
      left -= l;
    }
  }
  return out.slice(0, most);
}

/** Whether a bench stands on open ground there: neither of its ends is on a path or on something else, and it keeps in from the sides. */
const benchFits = (foot, paved, out) => ([x, y], [dx, dy]) =>
  [-1, 0, 1].every((k) => {
    const p = [x - dy * k * (BENCH.long / 2), y + dx * k * (BENCH.long / 2)];
    return foot.some((g) => inside(g, p)) && !paved.some((g) => inside(g, p)) && !out.some((g) => inside(g, p)) && fromSides(p, foot) > 2.5;
  }) &&
  // and it looks at a path
  paved.some((g) => inside(g, [x + dx * 3, y + dy * 3]));
/** The benches of a park, as [x, y, and the way they face]: beside the paths, or around the middle of a park with none. rings: round things to sit around, as [[x, y], r]. beds: the islands of a plaza, with benches on the paving beside them. */
export function benchesIn(foot, seed, { paved, out = [], hub, rings = [], beds = [], a: square }) {
  const r = part(seed, 6),
    size = area(foot),
    around = ([at, wide], n) => {
      // at right angles, one on each side, next to where the path comes in
      if (square !== undefined) return [0, 1, 2, 3].map((k) => [Math.cos(square + k * 1.5708), Math.sin(square + k * 1.5708)]).map(([u, v]) => [at[0] + u * wide - v * 8.5, at[1] + v * wide + u * 8.5, -u, -v]);
      const first = r() * 6.283;
      return Array.from({ length: n }, (_, i) => first + (i * 6.283) / n).map((a) => [at[0] + Math.cos(a) * wide, at[1] + Math.sin(a) * wide, -Math.cos(a), -Math.sin(a)]);
    },
    clear = ([x, y]) => foot.some((g) => inside(g, [x, y])) && fromSides([x, y], [...foot, ...out]) > 3,
    apart = (list) => list.filter((b, i) => !list.slice(0, i).some((c) => Math.hypot(b[0] - c[0], b[1] - c[1]) < 13));
  const near = rings.flatMap((g) => around(g, 4)).filter(clear);
  if (!paved.length) return apart([...near, ...(rings.length ? [] : around([hub, 14], 4).filter(clear))]);
  const many = Math.max(3, Math.min(26, Math.round(size / 2600)));
  if (beds.length) {
    const beside = beds.flatMap(([x, y, wide]) => {
        const a = square === undefined ? r() * 6.283 : square + Math.floor(r() * 4) * 1.5708;
        return [a, square === undefined ? a + between(r, 1.8, 3.6) : a + Math.PI].map((t) => [x + Math.cos(t) * (wide + BENCH.deep / 2 + 0.7), y + Math.sin(t) * (wide + BENCH.deep / 2 + 0.7), Math.cos(t), Math.sin(t)]);
      }),
      open = ([x, y]) => clear([x, y]) && !rings.some(([at, wide]) => Math.hypot(at[0] - x, at[1] - y) < wide + 4);
    return apart([...near, ...mixed(beside.filter(open), r)]).slice(0, Math.max(many, near.length));
  }
  return apart([...near, ...mixed(beside(paved, { every: 19, off: BENCH.deep / 2 + 0.6, first: r(), free: benchFits(foot, paved, [...out, ...rings.map(([at, wide]) => round(at, wide - 1))]) }), r)]).slice(0, Math.max(many, near.length));
}

/** How the trees of each kind stand: apart, against the main park. size: how big, from and to. lawn: a round place without any, against the size of the park. rows: their sizes at right angles, row by row. */
const PLANTED = {
  park: { apart: 0.95, size: [0.8, 1.15], lawn: 0.2, rows: [1] },
  arboretum: { apart: 0.8, size: [0.6, 1.3], lawn: 0, rows: [1.05, 0.75] },
  trails: { apart: 0.66, size: [0.7, 1.12], lawn: 0, rows: [0.9] },
};
/**
 * The trees, as [x, y, ground height, crown radius, height]. usual: { spacing, sizes } of the main park. taken: trees that are
 * there already. paved, out: what they keep off. rings: round things, as [[x, y], r]. beds: the islands of a plaza. frames: what rows go by at right angles.
 */
export function treesIn(foot, { kind, seed, square }, { usual, taken = [], paved = [], out = [], rings = [], beds = [], frames = [] }) {
  const r = part(seed, 7),
    pick = (from, to) => {
      const [wide, tall] = usual.sizes[Math.floor(r() * usual.sizes.length)],
        k = between(r, from, to);
      return [tenth(wide * k), tenth(tall * (0.35 + 0.65 * k))];
    };
  if (kind === 'plaza') return beds.map(([x, y]) => [x, y, 0, ...(square ? [tenth(usual.sizes[0][0] * 0.68), tenth(usual.sizes[0][1] * 0.79)] : pick(0.55, 0.8))]);
  const { apart, size, lawn, rows } = PLANTED[kind];
  if (square) return treesOn(frames, { seed, foot, usual, apart, sizes: rows, taken, paved, out, rings });
  const S = usual.spacing * apart,
    made = [],
    [X0, Y0, X1, Y1] = bounds(foot),
    // trees that are there already, as far as they are near
    stand = taken.filter(([x, y]) => x > X0 - S && x < X1 + S && y > Y0 - S && y < Y1 + S);
  for (const own of foot) {
    const [x0, y0, x1, y1] = bounds([own]),
      ground = polyArea(own),
      open = [between(r, x0, x1), between(r, y0, y1), Math.sqrt(ground) * lawn],
      // the paths as boxes and rings, as every point asks
      near = paved.map((p) => ({ p, box: bounds([p]) }));
    for (let n = Math.min(6000, Math.ceil((ground / S ** 2) * 45)); n > 0; n--) {
      const p = [between(r, x0, x1), between(r, y0, y1)].map(tenth),
        [wide, tall] = pick(...size);
      if (!inside(own, p) || Math.hypot(p[0] - open[0], p[1] - open[1]) < open[2]) continue;
      const free = (q) => Math.hypot(p[0] - q[0], p[1] - q[1]) >= S * 0.55 + 0.45 * Math.min(S, (q[3] ?? wide) + wide - 4);
      if (!made.every(free) || !stand.every(free)) continue;
      if (rings.some(([at, k]) => Math.hypot(p[0] - at[0], p[1] - at[1]) < k + wide * 0.8)) continue;
      if (out.some((o) => inside(o, p)) || fromSides(p, [own, ...out]) < Math.max(5, wide * 0.6)) continue;
      if (near.some(({ p: path, box: b }) => p[0] > b[0] - 4 && p[0] < b[2] + 4 && p[1] > b[1] - 4 && p[1] < b[3] + 4 && (inside(path, p) || fromSides(p, [path]) < 3.5))) continue;
      made.push([...p, 0, wide, tall]);
    }
  }
  return made;
}

/** How the bushes of each kind stand. per: sq ft of park for each group of them. rows: whether some stand in rows along the paths. */
const GROWN = { park: { per: 5200, rows: true }, arboretum: { per: 2400, rows: true }, trails: { per: 3000, rows: false } };
const MOST_BUSHES = 420; // in one park
/**
 * The bushes, as [x, y, ground height, radius, height]: in rows beside the paths, in groups on the lawn, around the gazebo, and on
 * the islands of a plaza. paved, out, rings, beds, benches: what they keep off, as in layOut. lawn(p): the height of the grass at a
 * point, or null where there is none. edges: whether the rows go by that and not by the paths. square: only hedges, along the paths or
 * along the sides where there are none.
 */
export function bushesIn(foot, { kind = 'park', seed, square }, { paved = [], out = [], rings = [], beds = [], benches = [], lawn, edges = false }) {
  const r = part(seed, 8),
    made = [],
    near = paved.map((p) => ({ p, box: bounds([p]) })),
    off = ([x, y], k) => near.every(({ p, box: b }) => x < b[0] - k || x > b[2] + k || y < b[1] - k || y > b[3] + k || (!inside(p, [x, y]) && fromSides([x, y], [p]) > k)),
    size = () => between(r, 1.7, 3.3),
    put = ([x, y], wide, free) => {
      const p = [tenth(x), tenth(y)],
        h = free || (foot.some((g) => inside(g, p)) && fromSides(p, foot) > wide + 0.8 && off(p, wide * 0.8 + 0.3) && !out.some((g) => inside(g, p) || fromSides(p, [g]) < wide + 0.5)) ? lawn(p, wide) : null;
      if (h === null || made.length >= MOST_BUSHES || made.some((m) => Math.hypot(m[0] - p[0], m[1] - p[1]) < (m[3] + wide) * 0.62)) return;
      if (rings.some(([at, k]) => Math.hypot(at[0] - p[0], at[1] - p[1]) < k + wide) || benches.some((b) => Math.hypot(b.at[0] - p[0], b.at[1] - p[1]) < BENCH.long / 2 + wide + 0.6)) return;
      made.push([...p, h, tenth(wide), tenth(wide * between(r, 1.15, 1.6))]);
    };
  if (kind === 'plaza') {
    for (const [x, y, wide] of beds) {
      const n = Math.round(wide * 0.9),
        first = r() * 6.283;
      for (let i = 0; i < n; i++) {
        const a = first + (i * 6.283) / n,
          k = between(r, 1, 1.5);
        put([x + Math.cos(a) * (wide - k - 0.5), y + Math.sin(a) * (wide - k - 0.5)], k, true);
      }
    }
    return made;
  }
  const { per, rows } = GROWN[kind];
  // a low row around the gazebo, open where a path comes in
  for (const [at, k] of rings) for (let i = 0, n = Math.floor((k + 3) * 1.9); i < n; i++) if (i % 5) put([at[0] + Math.cos((i * 6.283) / n) * (k + 2.6), at[1] + Math.sin((i * 6.283) / n) * (k + 2.6)], between(r, 1.5, 2));
  if (edges) {
    // a park that is drawn has no paths of its own here, so its rows go along the edges of the grass
    const [x0, y0, x1, y1] = bounds(foot),
      wave = [0, 1, 2, 3].map(() => between(r, 0.05, 0.13)),
      turn = [0, 1].map(() => r() * 6.283);
    for (let x = x0 + 2; x < x1; x += 3.4)
      for (let y = y0 + 2; y < y1; y += 3.4) {
        if (Math.sin(x * wave[0] + y * wave[1] + turn[0]) + Math.sin(y * wave[2] - x * wave[3] + turn[1]) < 0.55) continue;
        const p = [x + (r() - 0.5) * 0.8, y + (r() - 0.5) * 0.8];
        if (lawn(p, 2) !== null && lawn(p, 4.6) === null) put(p, between(r, 1.7, 2.2));
      }
  } else if (square) {
    const on = (p) => foot.some((g) => inside(g, p));
    let left = 0;
    for (const [x, y] of paved.length ? beside(paved, { every: 3, off: 2.9, free: () => true }) : beside(foot, { every: 3, off: 4, free: on })) if (left++ % 9 < 7) put([x, y], 1.9);
  } else if (rows) {
    let left = 0,
      on = false;
    for (const [x, y] of beside(paved, { every: 3, off: 2.7, first: r(), free: () => true })) {
      if (left-- <= 0) [on, left] = [!on, Math.round(on ? between(r, 9, 26) : between(r, 5, 12))];
      if (on) put([x, y], between(r, 1.7, 2.3));
    }
  }
  if (square) return made;
  // groups of a few sizes, more of them by the edges of the lawn than in the middle of it
  for (const own of foot) {
    const [x0, y0, x1, y1] = bounds([own]);
    for (let n = Math.ceil(polyArea(own) / per), tries = n * 14; n > 0 && tries > 0; tries--) {
      const at = [between(r, x0, x1), between(r, y0, y1)];
      if (!inside(own, at)) continue;
      const edge = fromSides(at, [own, ...paved]);
      if (edge < 3 || (edge > 22 && r() < 0.8)) continue;
      const before = made.length;
      for (let k = 3 + Math.floor(r() * 5); k > 0; k--) put([at[0] + (r() - 0.5) * 11, at[1] + (r() - 0.5) * 8], size());
      if (made.length > before) n--;
    }
  }
  return made;
}

/**
 * All of a park but its trees: { fountain, gazebo, hub, beds, paths, benches: [{ at, way, h }], rings, frames }. park: { kind, seed, and
 * whether it has paths, benches and a gazebo, and whether it is square }. r: how wide the drawn fountain is. here: { out, height } as in garden.js.
 * fountain: where it stands, or nothing. hub: where the paths meet when there is no fountain. ways(hub, ft around it that they
 * leave open): other paths than the ones of its kind.
 */
export function layOut(foot, c, { r, here, fountain, hub: given, ways }) {
  const { kind, seed, paths: walks, benches: seats, gazebo: wanted } = c,
    { out } = here,
    wet = fountain ? [[fountain.at, r * fountain.s + WALK]] : [],
    gazebo = wanted ? gazeboSpot(foot, c, here, wet) : null,
    rings = [...wet, ...(gazebo ? [[gazebo.at, GAZEBO.r * gazebo.s + 2.5]] : [])],
    middle = wet.length ? { at: fountain.at, wide: wet[0][1] - 1 } : null,
    sq = c.square && !ways ? squared(foot, c, { wide: PARKS[kind].wide, walks, out, fountain: middle, gazebo: gazebo && { at: gazebo.at, half: GAZEBO.r * gazebo.s + 2.5 } }) : null,
    hub = fountain?.at ?? given ?? (kind === 'park' ? gazebo?.at : null) ?? sq?.hub ?? hubOf(foot, seed, out),
    beds = kind !== 'plaza' ? [] : sq ? bedsOn(foot, c, out, rings) : islands(foot, seed, out, rings),
    paths = !walks ? [] : ways ? ways(hub, wet.length ? wet[0][1] - 1 : 0) : sq ? (kind === 'plaza' ? tiled(foot, [...out, ...(middle ? [round(middle.at, middle.wide)] : []), ...beds.map(([x, y, half]) => squareAt([x, y], half, sq.frame.a))]) : sq.paths) : pavedIn(foot, { kind, seed }, { hub, place: wet.length ? wet[0][1] + 3 : 13, fountain: middle, gazebo, out, beds }),
    benches = (seats ? benchesIn(foot, seed, { paved: paths, out, hub, beds, a: sq?.frame.a, rings: rings.map(([at, wide]) => [at, wide + 2]) }) : [])
      .map(([x, y, dx, dy]) => ({ at: [x, y], way: [dx, dy], h: fitsRound(foot, BENCH.long / 2, [x, y], here) }))
      .filter((b) => b.h !== null);
  return { fountain, gazebo, hub, beds, paths, benches, rings, frames: sq ? [sq.frame] : [] };
}

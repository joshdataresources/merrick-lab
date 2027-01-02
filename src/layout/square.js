// Pure: a park laid out at right angles. Its paths are straight and cross square to each other, the trees stand in rows between
// them, and the fountain and the gazebo are on its middle line. The first arrangement is even on all sides, and the same for
// lots of the same size, so the paths of lots side by side run on into each other. In ft, in the design's own axes.
// How far apart and how many are looks, not rules.
import { dice } from '../scene/dice.js';
import { curved, polyArea } from './clip.js';
import { inside } from './edits.js';
import { fitsRound, openSpots } from './garden.js';
import { fromSides } from './grove.js';
import { turned } from './shape.js';

/** From one arrangement to the next, in the number that is saved with a park. */
export const NEXT = 1009;
/** Which arrangement it is: 1 for the first one, 2 after one shuffle, and so on. */
export const turnOf = ({ id = 0, seed }) => 1 + Math.max(0, Math.round((seed - id - 1) / NEXT));
/** One of a list, the next one with every turn. */
const pick = (list, n) => list[(n - 1) % list.length];
const tenth = (v) => Math.round(v * 10) / 10;

/**
 * The open ground of a park, along its sides: { own, a, L, W, m }. a: the angle of its longer way. L, W: how long and how wide.
 * m: its middle, along those two ways. out: what stands there.
 */
export function frameOf(foot, out = []) {
  const free = curved.minus(foot, out),
    own = (free.length ? free : foot).reduce((m, p) => (polyArea(p) > polyArea(m) ? p : m)),
    up = turned(own),
    span = (a) => own[0].map(([x, y]) => x * Math.cos(a) + y * Math.sin(a)).reduce(([lo, hi], t) => [Math.min(lo, t), Math.max(hi, t)], [Infinity, -Infinity]),
    size = (a) => ((s) => s[1] - s[0])(span(a)),
    a = size(up) >= size(up + Math.PI / 2) ? up : up + Math.PI / 2,
    [U, V] = [span(a), span(a + Math.PI / 2)];
  return { own, a, L: U[1] - U[0], W: V[1] - V[0], m: [(U[0] + U[1]) / 2, (V[0] + V[1]) / 2] };
}
/** The point u ft along a park and v ft across it, from its middle. */
const at = ({ a, m }, u, v) => [(m[0] + u) * Math.cos(a) - (m[1] + v) * Math.sin(a), (m[0] + u) * Math.sin(a) + (m[1] + v) * Math.cos(a)];
/** How far along and across a point is: [u, v]. */
export const along = ({ a, m }, [x, y]) => [x * Math.cos(a) + y * Math.sin(a) - m[0], y * Math.cos(a) - x * Math.sin(a) - m[1]];
/** A square or a box along the sides of a park, as a polygon. */
const box = (F, u0, v0, u1, v1) => [[at(F, u0, v0), at(F, u1, v0), at(F, u1, v1), at(F, u0, v1)]];
/** A square around a point, so many ft from its middle to each side. a: the angle of its sides. */
export const squareAt = ([x, y], half, a) => {
  const [c, s] = [Math.cos(a) * half, Math.sin(a) * half];
  return [[[x - c + s, y - s - c], [x + c + s, y + s - c], [x + c - s, y + s + c], [x - c - s, y - s + c]]];
};

/** Where something round goes on the middle line of a park: { at, s, h }, as big as it can be, or nothing. share: how far from the middle, against half its length. */
function onLine(foot, F, sizes, wide, here, share) {
  const aim = at(F, (share * F.L) / 2, 0),
    spots = openSpots(foot, here.out);
  for (const s of sizes) {
    const there = [{ p: aim, free: Infinity }, ...spots].filter((q) => q.free >= wide(s)).sort((p, q) => Math.hypot(p.p[0] - aim[0], p.p[1] - aim[1]) - Math.hypot(q.p[0] - aim[0], q.p[1] - aim[1]));
    for (const { p } of there.slice(0, 200)) {
      const q = p.map(tenth),
        h = fitsRound(foot, wide(s), q, here);
      if (h !== null) return { at: q, s, h };
    }
  }
  return null;
}
/** Where the fountain goes, and the gazebo. out: what that stays off, with the fountain. beside: there is one, and it has the middle. */
export const fountainOn = (foot, c, sizes, wide, here) => onLine(foot, frameOf(foot, here.out), sizes, wide, here, pick([0, 0.5, -0.5, 0.25, -0.25], turnOf(c)));
export function gazeboOn(foot, c, sizes, wide, here, out, beside) {
  const F = frameOf(foot, here.out),
    is = onLine(foot, F, sizes, wide, { ...here, out }, pick(beside ? [0.56, -0.56, 0.7, -0.7] : [0, 0.5, -0.5, 0.25, -0.25], turnOf(c)));
  // two of its eight sides face along the path
  return is && { ...is, turn: F.a + Math.PI / 8 };
}

const OVER = 10, // ft that a path runs on past the side, where it is cut off
  LARGE = 45000; // sq ft. From here on there is a way around too, as with curved paths
/**
 * The lines of the paths, as [u0, v0, u1, v1] along the sides of the park. hub: [u, v] of what they meet at, or nothing. w: how
 * wide they are. n: which arrangement.
 */
export function linesOf(kind, { L, W }, { hub, w, n }) {
  const lengthways = (v) => [-L / 2 - OVER, v, L / 2 + OVER, v],
    across = (u) => [u, -W / 2 - OVER, u, W / 2 + OVER],
    ring = (u, v) => [[-u, -v, u, -v], [u, -v, u, v], [u, v, -u, v], [-u, v, -u, -v]],
    evenly = (count, from = 0) => Array.from({ length: count }, (_, i) => ((i + 0.5) / count - 0.5) * L + from),
    big = L * W > LARGE,
    // one line across at the hub, and more where the park goes on
    crosses = (every, shift = 0) => {
      if (!hub) return evenly(Math.max(1, Math.round(L / every)), shift);
      const list = [hub[0]];
      for (const s of [1, -1]) for (let u = hub[0] + s * every; Math.abs(u) < L / 2 - every / 3; u += s * every) list.push(u);
      return list;
    },
    // room for a way around: a path on each side, and some lawn in and outside of it
    roomy = W > 8 * w + 24;
  if (kind === 'arboretum' && roomy) {
    const s = pick([0.62, 0.74, 0.5], n),
      rim = (W / 2) * (1 - s),
      [u, v] = [L / 2 - rim, W / 2 - rim],
      doors = L > 3 * W ? evenly(Math.max(2, Math.round(L / 190)), pick([0, 24, -24], n)) : [pick([0, 0.3, -0.3], n) * L],
      list = [...ring(u, v), ...doors.flatMap((k) => [[k, v, k, W / 2 + OVER], [k, -v, k, -W / 2 - OVER]]), [u, 0, L / 2 + OVER, 0], [-u, 0, -L / 2 - OVER, 0]];
    // a large one has a smaller way around inside it
    return big && v > 60 ? [...list, ...ring(u - v * 0.5, v * 0.5), [0, v * 0.5, 0, v], [0, -v * 0.5, 0, -v]] : list;
  }
  if (kind === 'trails' && roomy) {
    const v = (W / 2) * pick([0.36, 0.5, 0.26], n),
      steps = evenly(Math.max(2, Math.round(L / 90)), pick([0, 14, -14], n));
    return [lengthways(v), lengthways(-v), ...steps.map(across)];
  }
  const v = hub ? hub[1] : roomy ? pick([0, 0.3, -0.3, 0.16, -0.16], n) * W * 0.9 : pick([0, 0.18, -0.18], n) * W,
    list = [lengthways(v), ...crosses(170, hub ? 0 : pick([0, 0.22, -0.22, 0.12, -0.12], n) * Math.min(L, 170)).map(across)];
  // a large one has a way around too, or after a shuffle two more along it
  if (big && roomy) list.push(...(n % 2 ? ring(L / 2 - W * 0.17, W * 0.33) : [lengthways(W * 0.3), lengthways(-W * 0.3)]));
  return list;
}

/** The ground of some lines, w ft wide, with full corners. */
const strips = (F, lines, w) => lines.map(([u0, v0, u1, v1]) => box(F, Math.min(u0, u1) - w / 2, Math.min(v0, v1) - w / 2, Math.max(u0, u1) + w / 2, Math.max(v0, v1) + w / 2));
/** A straight way from a point to the closest line, square to it. */
function spur([u, v], lines) {
  const ways = lines.map(([u0, v0, u1, v1]) => {
    const [a, b] = [Math.max(Math.min(u0, u1), Math.min(Math.max(u0, u1), u)), Math.max(Math.min(v0, v1), Math.min(Math.max(v0, v1), v))];
    return { d: Math.abs(a - u) + Math.abs(b - v), way: [[u, v, a, v], [a, v, a, b]] };
  });
  return ways.reduce((m, q) => (q.d < m.d ? q : m), { d: Infinity, way: [] }).way.filter(([u0, v0, u1, v1]) => Math.abs(u1 - u0) + Math.abs(v1 - v0) > 1);
}

/**
 * The paths, as polygons, and what the trees and benches go by: { paths, hub, frame }. wide: ft of a path. walks: whether it has paths at all.
 * fountain: { at, wide } with paving of its own, wide ft from the middle. gazebo: { at, half } with a square around it, half ft to each side.
 */
export function squared(foot, { kind, id, seed }, { wide, walks = true, fountain, gazebo, out = [] }) {
  const F = frameOf(foot, out),
    n = turnOf({ id, seed }),
    w = wide * (F.L * F.W < 16000 ? 0.75 : 1),
    meet = fountain ?? (kind === 'park' ? gazebo : null),
    lines = linesOf(kind, F, { hub: meet && along(F, meet.at), w, n }),
    all = [...lines, ...[fountain, gazebo].filter(Boolean).flatMap((g) => spur(along(F, g.at), lines))],
    round = fountain ? [[Array.from({ length: 40 }, (_, i) => [fountain.at[0] + fountain.wide * Math.cos((i * Math.PI) / 20), fountain.at[1] + fountain.wide * Math.sin((i * Math.PI) / 20)])]] : [],
    places = [...(fountain ? [squareAt(fountain.at, fountain.wide + 3, F.a)] : []), ...(gazebo ? [squareAt(gazebo.at, gazebo.half, F.a)] : [])],
    paths = curved.minus(curved.common(curved.join([...strips(F, all, w), ...places]), [F.own]), [...out, ...round]).filter((p) => polyArea(p) > 4 * w);
  return { paths: walks ? paths : [], frame: { a: F.a, L: F.L, W: F.W, m: F.m, kind, w, lines: walks ? lines : [] }, hub: meet?.at ?? at(F, lines.find(([u0, , u1]) => u0 === u1)?.[0] ?? 0, lines.find(([, v0, , v1]) => v0 === v1)?.[1] ?? 0) };
}
/** Where trees stand in rows, as [x, y, ft to the next one or the side, which row]: even in each of the lawns between the paths. A wide lawn of a park stays open in its middle. */
function rowsOf(F, spacing) {
  const { lines, kind, w } = F;
  const cuts = (i, far) => [-far / 2, ...new Set(lines.filter((l) => l[i] === l[i + 2]).map((l) => l[i]))].sort((a, b) => a - b),
    lawns = (i, far) => {
      const all = cuts(i, far),
        list = all.map((k, j) => [k + (j ? w / 2 : 0), (all[j + 1] ?? far / 2) - (j + 1 < all.length ? w / 2 : 0)]);
      return list.filter(([a, b]) => b - a > 12);
    },
    places = ([a, b]) => {
      const n = Math.max(1, Math.round((b - a) / spacing));
      return Array.from({ length: n }, (_, k) => a + ((b - a) * (k + 0.5)) / n);
    };
  return lawns(0, F.L).flatMap((U) =>
    lawns(1, F.W).flatMap((V) => {
      const [us, vs] = [places(U), places(V)];
      return us.flatMap((u, i) => vs.filter((v, j) => !(kind === 'park' && us.length > 2 && vs.length > 2 && i && j && i < us.length - 1 && j < vs.length - 1)).map((v) => [...at(F, u, v).map(tenth), tenth(Math.min((U[1] - U[0]) / us.length, (V[1] - V[0]) / vs.length) / 2), i]));
    }),
  );
}
/** The trees in rows, as [x, y, ground height, crown radius, height]. frames: of squared. apart, sizes: against the trees of the main park, and the sizes go from row to row. The rest as in treesIn. */
export function treesOn(frames, { seed, foot, usual, apart, sizes, taken = [], paved = [], out = [], rings = [] }) {
  const r = dice(1 + ((seed * 977) % 1000003)),
    [wide, tall] = usual.sizes[0];
  return frames.flatMap((f) => rowsOf(f, usual.spacing * apart)).flatMap(([x, y, room, row]) => {
    // smaller where the lawn is narrow
    const k = Math.min(sizes[row % sizes.length], room / 0.62 / wide) * (0.97 + 0.06 * r()),
      R = tenth(wide * k),
      p = [x, y];
    if (!foot.some((g) => inside(g, p)) || fromSides(p, [...foot, ...out]) < Math.max(5, R * 0.55) || out.some((o) => inside(o, p))) return [];
    if (paved.some((q) => inside(q, p) || fromSides(p, [q]) < 3.5) || rings.some(([at, far]) => Math.hypot(at[0] - x, at[1] - y) < far + R * 0.6)) return [];
    if (taken.some((t) => Math.hypot(t[0] - x, t[1] - y) < 0.6 * (R + (t[3] ?? R)))) return [];
    return [[x, y, 0, R, tenth(tall * (0.35 + 0.65 * k))]];
  });
}

/** The square beds of a plaza, in rows, as [x, y, ft to each side]. keep: round places without one, as [[x, y], r]. */
export function bedsOn(foot, c, out, keep) {
  const F = frameOf(foot, out),
    n = turnOf(c),
    wide = pick([6, 5, 7], n),
    step = pick([36, 30, 42, 33], n),
    // even between the two sides, as close to them as there is room to walk by
    line = (far) => {
      const half = far / 2 - wide * 1.42 - 5.5,
        k = Math.floor((half * 2) / step) + 1;
      return k < 2 ? [0] : Array.from({ length: k }, (_, i) => -half + (i * half * 2) / (k - 1));
    };
  return line(F.L).flatMap((u, i) =>
    line(F.W).flatMap((v, j) => {
      const p = at(F, u, v).map(tenth);
      // after a shuffle every other one can be left out
      if (n % 3 === 2 && (i + j) % 2) return [];
      if (!foot.some((g) => inside(g, p)) || out.some((o) => inside(o, p)) || fromSides(p, [...foot, ...out]) < wide * 1.42 + 5 || keep.some(([at, k]) => Math.hypot(at[0] - p[0], at[1] - p[1]) < k + wide * 1.42 + 7)) return [];
      return [[...p, wide]];
    }),
  );
}

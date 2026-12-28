// Pure: what a park has. Its trees can be taken out, and it can have a fountain: the one that the user drew in the Blender
// design, in the square west of the station. In ft, in the design's own axes.
import { common, minus, polyArea } from './clip.js';
import { inside } from './edits.js';
import { fromSides } from './grove.js';
import { turned } from './shape.js';

/** How big the fountain can be, against the one in the design. A smaller park gets a smaller one. A look. */
export const SIZES = [1, 0.7, 0.45];
/** ft of paving around it, to walk on. */
export const WALK = 5;
const FLAT = 0.6, // ft. Ground this even counts as flat
  EDGE = 0.5; // ft around the drawn one that still belong to it

/** A lot that is a park now. The main park is none while it is cleared. */
export const isPark = (c, parkGone = false) => !!c.cell && c.into === undefined && c.zone === 'park' && !(c.main && parkGone);

/**
 * The fountain as it is drawn: { stay, at, base, r, faces, drawn }. stay: which drawn park it is in. at: its middle.
 * base: the height of the ground there. r: from the middle to its edge. faces: its faces around that middle, up from the
 * ground. drawn: their places in the list of that park.
 */
export function drawnFountain(data) {
  const stay = data.stays.findIndex((s) => s.park && !s.main),
    list = data.stays[stay].f.map(([, f]) => Array.from({ length: f.length / 3 }, (_, i) => f.slice(i * 3, i * 3 + 3).map((v) => v / 10))),
    // the upper bowl and the column stand higher than anything else in that square
    high = list.filter((p) => Math.max(...p.map((q) => q[2])) > 5).flat(),
    at = [0, 1].map((k) => (Math.min(...high.map((p) => p[k])) + Math.max(...high.map((p) => p[k]))) / 2),
    far = (p) => Math.max(...p.map((q) => Math.hypot(q[0] - at[0], q[1] - at[1]))),
    r = Math.max(...list.filter((p) => Math.max(...p.map((q) => q[2])) > 5).map(far)),
    drawn = new Set(list.map((p, i) => i).filter((i) => far(list[i]) < r + EDGE && Math.max(...list[i].map((q) => q[2])) > Math.min(...high.map((q) => q[2])) + 0.2)),
    faces = [...drawn].map((i) => list[i]),
    base = Math.min(...faces.flat().map((q) => q[2]));
  return { stay, at, base, r: Math.max(...faces.map(far)), faces: faces.map((p) => p.map((q) => [q[0] - at[0], q[1] - at[1], q[2] - base])), drawn };
}

const ROUND = Array.from({ length: 12 }, (_, i) => [Math.cos((i * Math.PI) / 6), Math.sin((i * Math.PI) / 6)]);
/** How high the ground is under a circle, or nothing where it is not flat. */
function level([x, y], r, height) {
  const h = [[x, y], ...[0.5, 1].flatMap((k) => ROUND.map(([u, v]) => [x + u * r * k, y + v * r * k]))].map(height);
  return Math.max(...h) - Math.min(...h) < FLAT ? Math.max(...h) : null;
}
/** ft from a point to what a fountain keeps off: the sides of the park and what stands there. Nothing outside of the park or on what stands there. */
function room(foot, out, p) {
  if (!foot.some((g) => inside(g, p)) || out.some((g) => inside(g, p))) return 0;
  return fromSides(p, [...foot, ...out]);
}

/** How high the ground is where something round fits, wide ft from its middle to its edge, or null. out: what stands there. height: of the ground at a point. */
export const fitsRound = (foot, wide, at, { out, height }) => (room(foot, out, at) < wide ? null : level(at, wide, height));
/** The biggest fountain that fits at a point: { at, s, h }, or nothing. r: how wide the drawn one is. */
export function fits(foot, r, at, here) {
  for (const s of SIZES) {
    const h = fitsRound(foot, r * s + WALK, at, here);
    if (h !== null) return { at, s, h };
  }
  return null;
}

/** Points all over a park, close to each other, with the ft of open ground around each: { p, free }. */
export function openSpots(foot, out) {
  const pts = foot.flatMap((p) => p[0]),
    [x0, x1, y0, y1] = [0, 1].flatMap((k) => [Math.min(...pts.map((p) => p[k])), Math.max(...pts.map((p) => p[k]))]),
    step = Math.max(2, Math.sqrt((x1 - x0) * (y1 - y0)) / 36),
    line = (a, b) => {
      const n = Math.max(1, Math.floor((b - a) / step));
      return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
    };
  return Object.assign(line(x0, x1).flatMap((x) => line(y0, y1).map((y) => ({ p: [x, y], free: room(foot, out, [x, y]) }))).filter((s) => s.free > 0), { step });
}

/** Where a fountain goes by itself: as close as it can be to the middle, where most room is around it. */
export function placeIn(foot, r, { out, height }) {
  const all = openSpots(foot, out),
    { step } = all,
    spots = all.filter((s) => s.free > r * SIZES.at(-1) + WALK);
  if (!spots.length) return null;
  const most = Math.max(...spots.map((s) => s.free)),
    // in a long park many places have the same room. The one in the middle of them is taken
    best = spots.filter((s) => s.free > most - step),
    mid = [0, 1].map((k) => best.reduce((a, s) => a + s.p[k], 0) / best.length);
  spots.sort((a, b) => Math.hypot(a.p[0] - mid[0], a.p[1] - mid[1]) - Math.hypot(b.p[0] - mid[0], b.p[1] - mid[1]));
  for (const s of SIZES)
    for (const { p, free } of spots) {
      const wide = r * s + WALK,
        h = free < wide ? null : level(p, wide, height);
      if (h !== null) return { at: p.map((v) => Math.round(v * 10) / 10), s, h };
    }
  return null;
}

/** How paths look: ft wide, ft from one that crosses to the next, and ft of paving from the middle of the place where they meet. */
export const PATH = 9;
const APART = 170,
  MEET = 15,
  FAR = 4000; // ft. Longer than any park
/** A round place, as a polygon. */
export const round = ([x, y], r) => [Array.from({ length: 28 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 14), y + r * Math.sin((i * Math.PI) / 14)])];
/**
 * The paths of a park, as polygons: one along it and others across, through a round place at hub. r: ft around the hub that
 * something else fills, such as a fountain with its paving. out: what stands there.
 */
export function pathsIn(foot, hub, { r = 0, out = [] } = {}) {
  const own = foot.find((p) => inside(p, hub));
  if (!own) return [];
  const a = turned(own),
    u = [Math.cos(a), Math.sin(a)],
    v = [-u[1], u[0]],
    reach = (d) => {
      const at = own[0].map(([x, y]) => (x - hub[0]) * d[0] + (y - hub[1]) * d[1]);
      return [Math.min(...at), Math.max(...at)];
    },
    [U, V] = [reach(u), reach(v)],
    // the longer way
    [d, e, D] = U[1] - U[0] >= V[1] - V[0] ? [u, v, U] : [v, u, V],
    at = (k, w) => [hub[0] + d[0] * k + e[0] * w, hub[1] + d[1] * k + e[1] * w],
    band = (k0, k1, w0, w1) => [[at(k0, w0), at(k1, w0), at(k1, w1), at(k0, w1)]],
    h = PATH / 2,
    lines = [band(-FAR, FAR, -h, h)];
  // one across at the hub, and more as far as the park goes on
  for (let k = Math.min(0, Math.ceil(D[0] / APART + 0.5)); k <= Math.max(0, D[1] / APART - 0.5); k++) lines.push(band(k * APART - h, k * APART + h, -FAR, FAR));
  if (!r) lines.push(round(hub, MEET));
  return minus(common(lines, [own]), [...out, ...(r ? [round(hub, r)] : [])]).filter((p) => polyArea(p) > 2 * PATH);
}

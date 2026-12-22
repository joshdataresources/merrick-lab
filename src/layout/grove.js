// Trees for a lot that is a park: as far apart, and as big, as the trees in the main park of the user's Blender design.
import { inside } from './edits.js';

const TIGHT = 1e-6; // ft. Rounding, so two trees exactly one spacing apart both stay

/** How far a point is from a side [a, b]. */
function fromSide([x, y], [x0, y0], [x1, y1]) {
  const dx = x1 - x0,
    dy = y1 - y0,
    t = dx || dy ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(x - x0 - t * dx, y - y0 - t * dy);
}
/** How far a point is from the nearest side of any of the polygons. */
export const fromSides = (p, polys) => Math.min(...polys.flatMap((poly) => poly.flatMap((r) => r.map((a, i) => fromSide(p, a, r[(i + 1) % r.length])))));

/** The trees in a park: { spacing: the middle distance from each tree to its nearest neighbor, sizes: [crown radius, height] of each }. */
export function parkTrees(trees, poly) {
  const here = trees.filter(([x, y]) => inside(poly, [x, y])),
    near = here.map((a) => Math.min(...here.filter((b) => b !== a).map((b) => Math.hypot(a[0] - b[0], a[1] - b[1])))).sort((a, b) => a - b),
    m = near.length >> 1;
  return { spacing: near.length % 2 ? near[m] : (near[m - 1] + near[m]) / 2, sizes: here.map((t) => [t[3], t[4]]) };
}

/**
 * Trees for one polygon of a lot, as [x, y, ground height, crown radius, height]. They stand at least spacing apart,
 * and from the trees already there (taken: [x, y]). They keep half a spacing in from the sides, or stand down the middle
 * of a lot narrower than that. None stands on out, the polygons of what is on the lot. Sizes go round the list.
 */
export function grove(poly, { spacing: S, sizes, taken = [], out = [] }) {
  const step = S / 3,
    xs = poly[0].map((p) => p[0]),
    ys = poly[0].map((p) => p[1]),
    // the points tried, in rows centered on the lot
    line = (lo, hi) => {
      const n = Math.max(1, Math.floor((hi - lo) / step)),
        a = lo + (hi - lo - (n - 1) * step) / 2;
      return Array.from({ length: n }, (_, i) => a + i * step);
    },
    sides = [poly, ...out],
    spots = [];
  for (const y of line(Math.min(...ys), Math.max(...ys)))
    for (const x of line(Math.min(...xs), Math.max(...xs))) {
      const p = [x, y];
      if (inside(poly, p) && !out.some((o) => inside(o, p))) spots.push({ p, d: fromSides(p, sides) });
    }
  if (!spots.length) return [];
  // as far in as the lot lets them, up to half a spacing
  const most = Math.max(...spots.map((s) => s.d)),
    least = Math.min(S / 2, most - step / 2),
    open = spots.filter((s) => s.d >= least - TIGHT);
  for (const s of open) s.near = Math.min(Infinity, ...taken.map((t) => Math.hypot(t[0] - s.p[0], t[1] - s.p[1])));
  const made = [];
  for (;;) {
    let best = null;
    for (const s of open) {
      if (s.near < S - TIGHT) continue;
      // furthest in first, then the one closest to a tree that stands, so they fill in rows
      const score = Math.min(2 * s.d, S);
      if (!best || score > best.score + TIGHT || (Math.abs(score - best.score) <= TIGHT && s.near < best.s.near - TIGHT)) best = { s, score };
    }
    if (!best) break;
    const q = best.s.p;
    made.push(q);
    for (const s of open) s.near = Math.min(s.near, Math.hypot(q[0] - s.p[0], q[1] - s.p[1]));
  }
  return made.map(([x, y], k) => [x, y, 0, ...sizes[k % sizes.length]]);
}

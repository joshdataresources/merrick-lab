// Pure: where on the streets one sees a building, or a park, best. In ft, in the design's own axes.
import { inside } from '../layout/edits.js';
import { wallsIn } from '../layout/form.js';

const FAR = [24, 130], // ft from the wall
  STEP = 7,
  CURB = 0.5, // ft. Lower ground than this is the street itself
  CARS = 1000, // the same as so many ft: one only stands in the street where nothing else is in front
  HIDDEN = 25, // the same, for each end of the wall that something stands in front of
  SIDE = 60; // the same, for a wall that has no street in front of it

/** Whether a line from p to q goes over a polygon. */
function over(poly, p, q) {
  const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  return inside(poly, p) || poly.some((r) => r.some((a, i) => {
    const b = r[(i + 1) % r.length];
    return side(p, q, a) > 0 !== side(p, q, b) > 0 && side(a, b, p) > 0 !== side(a, b, q) > 0;
  }));
}
/** How far a point is from the line between two others. */
function off([x, y], [ax, ay], [bx, by]) {
  const dx = bx - ax,
    dy = by - ay,
    t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

const LENS = 55, // degrees from top to bottom, picked by eye from 50, 55 and 60 (2026-12-25)
  WIDEST = 90; // from side to side. Past that, what is at the sides of a very wide window would stretch
/** The lens on the street, in degrees from top to bottom. aspect: how many times as wide as high the window is. */
export const lensFor = (aspect) => Math.min(LENS, (Math.atan(Math.tan((WIDEST * Math.PI) / 360) / aspect) * 360) / Math.PI);

/** How far the head goes up, in degrees, to see something from its foot to its top, which are that far up or down from the eye. fov: how much is in view. */
export function headUp(top, foot, fov) {
  // the top with a little sky over it, or the middle where there is too much to see at once
  return Math.max(0, Math.min(top - 0.36 * fov, (top + foot) / 2));
}

/**
 * Where to stand and what to look at: { at: [x, y], to: [x, y] }, or nothing when no street is near. H: how high it is.
 * footing: how high the ground is, or nothing where one can't stand. blocks: what stands in the way. trees: [x, y, ground, crown radius, height].
 */
export function frontOf(polys, H, { footing, blocks = [], trees = [] }) {
  // far enough back to see all of it, from the shops to the roof. Along the street counts too, as many streets are narrow
  const ideal = Math.max(45, Math.min(FAR[1], H * 1.75));
  let best = null;
  for (const { wall: [p, q], n, len } of wallsIn(polys, 10)) {
    const mid = [0, 1].map((k) => (p[k] + q[k]) / 2),
      u = [(q[0] - p[0]) / len, (q[1] - p[1]) / len],
      out = (t) => [0, 1].map((k) => p[k] + (q[k] - p[k]) * t + n[k]), // a point just off the wall
      front = [8, 16, 24, 32].some((d) => footing([0, 1].map((k) => mid[k] + n[k] * d)) !== null);
    for (let d = FAR[0]; d <= FAR[1]; d += STEP)
      for (let s = -6; s <= 6; s++) {
        // straight in front, or a little to the side, for a look along the wall
        const aside = (s / 6) * Math.min(len / 2 + 30, 80),
          far = Math.hypot(d, aside),
          at = [0, 1].map((k) => mid[k] + n[k] * d + u[k] * aside);
        const h = footing(at);
        if (h === null || blocks.some((b) => over(b, at, out(0.5)))) continue;
        const ends = [0.05, 0.95].filter((t) => blocks.some((b) => over(b, at, out(t)))).length;
        const leaves = trees.reduce((a, t) => a + (off(t, at, mid) < t[3] + 2 ? 1 : 0), 0),
          // too close is not as bad as too far, as one can look up
          score = (far < ideal ? 0.6 * (far - ideal) : ideal - far) - (front ? 0 : SIDE) - 0.25 * Math.abs(aside) - 28 * leaves - HIDDEN * ends - (h < CURB ? CARS : 0) + 0.12 * Math.min(len, 150);
        if (!best || score > best.score) best = { score, at, to: mid };
      }
  }
  return best && { at: best.at, to: best.to };
}

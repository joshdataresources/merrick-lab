import pc from 'polygon-clipping';

/** [x, y, x, y] in tenths of a foot to [[x, y], [x, y]] in feet. */
export const pairs = (flat) => {
  const out = [];
  for (let i = 0; i < flat.length; i += 2) out.push([flat[i] / 10, flat[i + 1] / 10]);
  return out;
};

const rect = ([x0, x1, y0, y1]) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]];

/** The part of a polygon (outer ring, then holes) inside any of the rectangles. Returns a list of polygons. */
export function clip(poly, rects) {
  const rs = rects.filter((r) => r[1] - r[0] > 0.01 && r[3] - r[2] > 0.01).map(rect);
  if (!rs.length) return [];
  const zone = rs.length > 1 ? pc.union(rs[0], ...rs.slice(1)) : [rs[0]];
  return pc.intersection([poly], zone).map((p) => p.map((r) => r.slice(0, -1)));
}

export const ringArea = (r) => {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const [x0, y0] = r[i],
      [x1, y1] = r[(i + 1) % r.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
};

export const polyArea = (p) => p.reduce((a, r, i) => a + (i ? -1 : 1) * Math.abs(ringArea(r)), 0);

// whole tenths of a foot, so edges that touch are exactly the same
const tenths = (p) => p.map((r) => r.map(([x, y]) => [Math.round(x * 10), Math.round(y * 10)]));
/** Corners that turn. Points along a straight wall would draw as extra vertical lines. */
const corners = (r) =>
  r.filter(([x, y], i) => {
    const [x0, y0] = r[(i + r.length - 1) % r.length],
      [x1, y1] = r[(i + 1) % r.length],
      l = Math.hypot(x1 - x0, y1 - y0);
    return l < 0.01 || Math.abs((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)) / l > 0.25;
  });

/** Polygons that touch or overlap, joined into as few as possible. Holes under 25 sq ft close up. */
export const join = (polys) =>
  pc
    .union(...polys.map((p) => [tenths(p)]))
    .map((p) => p.map((r) => corners(r.slice(0, -1).map(([x, y]) => [x / 10, y / 10]))).filter((r, i) => r.length > 2 && (!i || Math.abs(ringArea(r)) > 25)));

/** True when a polygon overlaps any of the others. */
export const meets = (poly, others) => others.length > 0 && pc.intersection([tenths(poly)], others.map(tenths)).length > 0;

const reach = (polys) => {
  const p = polys.flatMap((q) => q[0]);
  return [0, 1].flatMap((k) => [p.reduce((m, c) => Math.min(m, c[k]), Infinity), p.reduce((m, c) => Math.max(m, c[k]), -Infinity)]);
};
/** How much ground two lists of polygons share, in sq ft. */
export function overlap(a, b) {
  if (!a.length || !b.length) return 0;
  const p = reach(a),
    q = reach(b);
  if (p[1] <= q[0] || q[1] <= p[0] || p[3] <= q[2] || q[3] <= p[2]) return 0;
  return pc.intersection(a.map(tenths), b.map(tenths)).reduce((s, poly) => s + polyArea(poly.map((r) => r.slice(0, -1))), 0) / 100;
}

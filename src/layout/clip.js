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
const THREAD = 0.35; // ft. A spike is no wider than this
/** An outline without spikes: places where it runs out along a line and straight back, with no ground to speak of between. */
export function noSpikes(r) {
  const out = [...r],
    at = (i) => out[(i + 2 * out.length) % out.length],
    // whether the way from b to c runs straight back along the way from a to b
    back = (a, b, b2, c) => {
      const u = [b[0] - a[0], b[1] - a[1]],
        v = [c[0] - b2[0], c[1] - b2[1]],
        [l, m] = [Math.hypot(...u), Math.hypot(...v)];
      return l > 0.01 && m > 0.01 && (u[0] * v[0] + u[1] * v[1]) / (l * m) < -0.99 && Math.abs(u[0] * v[1] - u[1] * v[0]) / Math.max(l, m) < THREAD;
    };
  for (let i = 0; i < out.length && out.length > 4; ) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    if (back(a, b, b, c)) out.splice(i, 1);
    // the tip is an edge of its own when the spike has some width
    else if (Math.hypot(c[0] - b[0], c[1] - b[1]) < THREAD && back(a, b, c, d) && Math.min(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(d[0] - c[0], d[1] - c[1])) > 2) {
      const j = (i + 1) % out.length;
      out.splice(Math.max(i, j), 1);
      out.splice(Math.min(i, j), 1);
    } else {
      i++;
      continue;
    }
    i = Math.max(0, i - 2);
  }
  return out;
}
/** Corners that turn. Points along a straight wall would draw as extra vertical lines. */
const corners = (r) => {
  const out = noSpikes(r);
  // one at a time, so a corner drawn as two points close together keeps one of them
  for (let i = 0; i < out.length && out.length > 3; ) {
    const [x, y] = out[i],
      [x0, y0] = out[(i + out.length - 1) % out.length],
      [x1, y1] = out[(i + 1) % out.length],
      l = Math.hypot(x1 - x0, y1 - y0);
    if (l > 0.01 && Math.abs((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)) / l <= 0.25) {
      out.splice(i, 1);
      i = Math.max(0, i - 1);
    } else i++;
  }
  return out;
};

/** Polygons that touch or overlap, joined into as few as possible. Holes under 25 sq ft close up. */
export const join = (polys) =>
  pc
    .union(...polys.map((p) => [tenths(p)]))
    .map((p) => p.map((r) => corners(r.slice(0, -1).map(([x, y]) => [x / 10, y / 10]))).filter((r, i) => r.length > 2 && (!i || Math.abs(ringArea(r)) > 25)));

/** True when a polygon overlaps any of the others. */
export const meets = (poly, others) => others.length > 0 && pc.intersection([tenths(poly)], others.map(tenths)).length > 0;

const reaches = new WeakMap();
/** The box around one polygon: [x0, x1, y0, y1]. */
function reach(p) {
  if (!reaches.has(p)) reaches.set(p, p[0].reduce((b, [x, y]) => [Math.min(b[0], x), Math.max(b[1], x), Math.min(b[2], y), Math.max(b[3], y)], [Infinity, -Infinity, Infinity, -Infinity]));
  return reaches.get(p);
}
/** The polygons that can touch any of some others, going by the boxes around them. */
const close = (polys, others) =>
  polys.filter((p) => {
    const a = reach(p);
    return others.some((q) => {
      const b = reach(q);
      return a[1] > b[0] && b[1] > a[0] && a[3] > b[2] && b[3] > a[2];
    });
  });
/** How much ground two lists of polygons share, in sq ft. */
export function overlap(a, b) {
  const p = close(a, b),
    q = close(b, p);
  if (!p.length || !q.length) return 0;
  return pc.intersection(p.map(tenths), q.map(tenths)).reduce((s, poly) => s + polyArea(poly.map((r) => r.slice(0, -1))), 0) / 100;
}

const THIN = 6; // ft. Pieces that are narrower than about this are not worth building on
const ROOMY = 1500; // sq ft. A piece this big is, thin tail or not. Same as the smallest open lot in tools/build_design.py
const around = (r) => r.reduce((s, [x, y], i) => s + Math.hypot(x - r[(i + 1) % r.length][0], y - r[(i + 1) % r.length][1]), 0);
const clean = (found) =>
  found.map((p) => p.map((r) => corners(r.slice(0, -1).map(([x, y]) => [x / 10, y / 10]))).filter((r, i) => r.length > 2 && (!i || Math.abs(ringArea(r)) > 25))).filter((p) => p.length && p[0].length > 2);

/** What is left of some polygons without the others. Thin slivers are dropped, or kept with all. */
export function minus(polys, others, all = false) {
  const near = close(others, polys);
  if (!near.length) return polys;
  return clean(pc.difference(polys.map(tenths), near.map(tenths))).filter((p) => all || polyArea(p) > ROOMY || (2 * polyArea(p)) / around(p[0]) > THIN);
}

/** The ground that two lists of polygons share. */
export function common(a, b) {
  const p = close(a, b),
    q = close(b, p);
  return p.length && q.length ? clean(pc.intersection(p.map(tenths), q.map(tenths))) : [];
}

// hundredths of a foot, and every point stays, so a curve stays one
const fine = (p) => p.map((r) => r.map(([x, y]) => [Math.round(x * 100), Math.round(y * 100)]));
const smoothly = (found) => found.map((p) => p.map((r) => r.slice(0, -1).map(([x, y]) => [x / 100, y / 100])).filter((r, i) => r.length > 2 && Math.abs(ringArea(r)) > (i ? 4 : 1))).filter((p) => p.length);
/** join, common and minus for shapes with curves. */
export const curved = {
  join: (polys) => (polys.length ? smoothly(pc.union(...polys.map((p) => [fine(p)]))) : []),
  common: (a, b) => (a.length && b.length ? smoothly(pc.intersection(a.map(fine), b.map(fine))) : []),
  minus: (polys, others) => (polys.length && others.length ? smoothly(pc.difference(polys.map(fine), others.map(fine))) : polys),
};

/** The ground a polygon passes over when it slides by [dx, dy]. Holes are filled. */
export const sweep = (poly, [dx, dy]) => {
  const r = poly[0],
    to = ([x, y]) => [x + dx, y + dy];
  return join([[r], [r.map(to)], ...r.map((a, i) => [[a, r[(i + 1) % r.length], to(r[(i + 1) % r.length]), to(a)]]).filter((q) => Math.abs(ringArea(q[0])) > 0.5)]);
};

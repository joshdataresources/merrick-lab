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

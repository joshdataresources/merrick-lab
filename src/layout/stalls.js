// Pure: where the parking spaces of one level are painted, in rows with an aisle to drive out on. A picture, not a count: the
// number of spaces comes from the area, in edits.js, because these rows leave no room for stairs and most ramps.
import { inside } from './edits.js';
import { bounds, turn, turned } from './shape.js';

/** In ft. The usual size of a space in a parking lot, and of the aisles between the rows. A look, not a rule of the plan. */
export const SPACE = { wide: 9, deep: 18 };
const AISLE = 24, // as wide as this at the ends of the rows in the middle, so cars can get around them
  LEAST = 20, // the least width of an aisle between two rows
  EDGE = 2, // from the edge of the level, where its wall is
  CLEAR = 3; // from the opening of the ramp

/** The rows that fit across so many ft: the most there can be, each with an aisle on one side. [[the middle, the way a car points, at a wall], …] */
function rowsIn(width) {
  let best = { rows: 0 };
  // so many aisles have a row on both sides, or the one at one wall or at both walls is left out
  for (let n = 1; n * LEAST < width; n++)
    for (const rows of [2 * n, 2 * n - 1, 2 * n - 2]) {
      const aisle = (width - rows * SPACE.deep) / n;
      if (aisle >= LEAST && rows > best.rows) best = { n, rows, aisle };
    }
  const { n, rows, aisle } = best,
    out = [];
  if (!rows) return out;
  let c = 0;
  const row = (nose, wall) => (out.push([c + SPACE.deep / 2, nose, wall]), (c += SPACE.deep));
  if (rows > 2 * n - 2) row(-1, true);
  for (let i = 0; i < n; i++) {
    c += aisle;
    if (i < n - 1) (row(1, false), row(-1, false));
  }
  if (rows === 2 * n) row(1, true);
  return out;
}

/** Whether two shapes touch, going by their outer corners: a shape with a dent counts as filled. */
const touch = (a, b) =>
  ![a, b].some((r) =>
    r.some(([x, y], i) => {
      const [p, q] = r[(i + 1) % r.length],
        off = (list) => list.map(([u, v]) => (u - x) * (q - y) - (v - y) * (p - x)),
        [s, t] = [off(a), off(b)];
      return Math.max(...s) <= Math.min(...t) || Math.max(...t) <= Math.min(...s);
    }),
  );

const known = new WeakMap();
/**
 * The parking spaces on one level: { at: its middle, along: the way across it, nose: the way a car points }. The rows run along
 * the longest side. ramp: from rampFor(), with the ground it keeps
 * clear, or only its opening, [x0, y0, x1, y1]. built: the ground of what stands on the roof.
 */
export function stallsOf(poly, { ramp, built = [] } = {}) {
  const key = JSON.stringify([ramp?.clear ?? ramp, built]);
  if (known.get(poly)?.key === key) return known.get(poly).list;
  // straight streets first: the level is turned so its longest side runs along them
  const lean = turned(poly),
    [x0, y0, x1, y1] = bounds(turn([poly], -lean)),
    long = x1 - x0 >= y1 - y0,
    [a0, a1, c0, c1] = long ? [x0, x1, y0, y1] : [y0, y1, x0, x1],
    back = (p) => turn([[[p]]], lean)[0][0][0],
    way = (a, c) => back(long ? [a, c] : [c, a]),
    away = [...(ramp ? [ramp.clear ?? [[ramp[0] - CLEAR, ramp[1] - CLEAR], [ramp[2] + CLEAR, ramp[1] - CLEAR], [ramp[2] + CLEAR, ramp[3] + CLEAR], [ramp[0] - CLEAR, ramp[3] + CLEAR]]] : []), ...built.map((p) => p[0])],
    { wide, deep } = SPACE,
    list = [];
  for (const [mid, nose, wall] of rowsIn(c1 - c0 - 2 * EDGE)) {
    const c = c0 + EDGE + mid,
      [from, to] = [a0 + (wall ? EDGE : AISLE), a1 - (wall ? EDGE : AISLE)],
      n = Math.floor((to - from) / wide),
      first = (from + to - n * wide) / 2;
    for (let i = 0; i < n; i++) {
      const a = first + (i + 0.5) * wide,
        // the space, and the ground behind it that a car needs to back out
        need = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([u, v]) => way(a + (u * wide) / 2, c + nose * (v > 0 ? deep / 2 : -deep / 2 - LEAST))),
        // the edge has a wall, so it stays off that by a little on a slant too
        [p, q] = [1.5, deep / 2 + 1.5].map((d, k) => [-1, 1].map((u) => way(a + u * (wide / 2 + (k ? 0 : d)), c + nose * (k ? d : 0)))),
        whole = [...need, ...p, ...q];
      if (!whole.every((x) => inside(poly, x)) || away.some((r) => touch(r, need))) continue;
      list.push({ at: way(a, c), along: way(1, 0), nose: way(0, nose) });
    }
  }
  known.set(poly, { key, list });
  return list;
}

/** The lines between the spaces, as [from, to]. Two spaces side by side share one. */
export function stallLines(list) {
  const out = new Map();
  for (const { at: [x, y], along: [u, v], nose: [a, b] } of list)
    for (const s of [-1, 1]) {
      const m = [x + (u * s * SPACE.wide) / 2, y + (v * s * SPACE.wide) / 2],
        ends = [-1, 1].map((k) => [m[0] + (a * k * SPACE.deep) / 2, m[1] + (b * k * SPACE.deep) / 2]);
      out.set(m.map((c) => Math.round(c * 2)).join(), ends);
    }
  return [...out.values()];
}

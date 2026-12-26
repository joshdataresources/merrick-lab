/*
 * Pure: which lamps light which patch of ground. There are hundreds of lamps and each lights a small part of the town, so the
 * board is cut into cells and each cell knows the few that reach it. The graphics card then works out only those. In ft, in the
 * design's own axes.
 */

/** The most lamps that one patch has. */
export const PER = 8;
const SIDE = 32; // ft. How wide a patch is

/** How the light of a lamp ends at its reach, without an edge. k: from 0 under the lamp to 1 there. */
export const AWAY = (k) => (1 - k * k) ** 2;

/**
 * list: [{ at: [x, y], reach, high }]. Gives { cols, rows, of }. of has PER numbers for each patch, row by row: which of the
 * lamps light it, the brightest there first, then -1.
 */
export function lampCells(list, [x0, y0, x1, y1]) {
  const cols = Math.ceil((x1 - x0) / SIDE),
    rows = Math.ceil((y1 - y0) / SIDE),
    [w, h] = [(x1 - x0) / cols, (y1 - y0) / rows],
    found = Array.from({ length: cols * rows }, () => []),
    clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  list.forEach(({ at: [x, y], reach, high }, n) => {
    const [i0, i1] = [x - reach, x + reach].map((v) => clamp(Math.floor((v - x0) / w), 0, cols - 1)),
      [j0, j1] = [y - reach, y + reach].map((v) => clamp(Math.floor((v - y0) / h), 0, rows - 1));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        // where the patch comes closest to the lamp
        const d = Math.hypot(clamp(x, x0 + i * w, x0 + (i + 1) * w) - x, clamp(y, y0 + j * h, y0 + (j + 1) * h) - y);
        if (d < reach) found[j * cols + i].push([(high ** 2 / (d * d + high ** 2)) * AWAY(d / reach), n]);
      }
  });
  const of = new Int16Array(cols * rows * PER).fill(-1);
  found.forEach((l, c) => l.sort((a, b) => b[0] - a[0]).slice(0, PER).forEach(([, n], k) => (of[c * PER + k] = n)));
  return { cols, rows, of };
}

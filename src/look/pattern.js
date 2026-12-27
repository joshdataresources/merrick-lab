/* Pure: one small picture that the surfaces of the map read their texture from. It is made here once, when the app opens, so
   there is no file to load and the graphics card has nothing to work out. It repeats without a seam. Each of its four parts is
   as bright as it is dark, so from far away, where a pixel covers all of it, a surface has the color it had without. */
import { dice } from '../scene/dice.js';

export const SIDE = 512; // pixels

/** Adds soft spots that repeat to v, so many from one side to the other. big: how much they show. */
function spots(v, n, big, r) {
  const grid = Float32Array.from({ length: n * n }, () => (r() - 0.5) * big),
    row = new Float32Array(n + 1),
    left = new Uint16Array(SIDE),
    part = new Float32Array(SIDE);
  for (let x = 0; x < SIDE; x++) {
    const at = (x / SIDE) * n,
      t = at - Math.floor(at);
    left[x] = Math.floor(at);
    part[x] = t * t * (3 - 2 * t);
  }
  for (let y = 0, i = 0; y < SIDE; y++) {
    const j = left[y] * n,
      j1 = ((left[y] + 1) % n) * n;
    for (let k = 0; k < n; k++) row[k] = grid[j + k] + (grid[j1 + k] - grid[j + k]) * part[y];
    row[n] = row[0];
    for (let x = 0; x < SIDE; x++, i++) v[i] += row[left[x]] + (row[left[x] + 1] - row[left[x]]) * part[x];
  }
}
const cloudy = (list, r) => (v) => list.forEach(([n, big]) => spots(v, n, big, r)),
  /** A part from its value at each pixel. */
  each = (f) => (v) => {
    for (let y = 0, i = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++, i++) v[i] = f(x, y);
  };

/** How much of the picture each part covers, in ft. The shader reads each at its own size. */
export const COVERS = { clouds: 720, specks: 64, slabs: 40, bond: [32, 32] };

/**
 * Red, green, blue and alpha: clouds, for the soft light and dark of a big surface. Specks, from 8 ft down to a few inches, for
 * grass and asphalt. Slabs, eight by eight of 5 ft with their joints. A bond, eight stones by sixteen rows, for pavers and shingles.
 */
export function pattern() {
  const r = dice(5),
    slab = Array.from({ length: 64 }, r),
    stone = Array.from({ length: 128 }, r),
    /** 1 in the joints of n stones side by side. wide: a share of one stone. */
    joints = (n, wide) => Uint8Array.from({ length: SIDE }, (_, x) => { const at = ((x + 0.5) / SIDE) * n; return Math.abs(at - Math.round(at)) < wide / 2 ? 1 : 0; }), // prettier-ignore
    [around, side, row] = [joints(8, 0.075), joints(8, 0.05), joints(16, 0.13)],
    parts = [
      cloudy([[9, 1], [19, 0.6], [41, 0.35], [83, 0.2]], r),
      cloudy([[8, 0.7], [17, 0.8], [37, 0.9], [79, 1], [167, 1.1]], r),
      each((x, y) => 0.42 * (slab[(y >> 6) * 8 + (x >> 6)] - 0.5) - Math.max(around[x], around[y])),
      each((x, y) => {
        const n = y >> 5,
          at = (x + (n % 2) * 32) % SIDE; // every other row starts half a stone later
        return 0.9 * (stone[n * 8 + (at >> 6)] - 0.5) - Math.max(0.6 * side[at], row[y]);
      }),
    ],
    out = new Uint8Array(SIDE * SIDE * 4);
  parts.forEach((fill, k) => {
    const v = new Float32Array(SIDE * SIDE);
    fill(v);
    let mean = 0,
      most = 0;
    for (const a of v) mean += a / v.length;
    for (const a of v) most = Math.max(most, Math.abs(a - mean));
    for (let i = 0; i < v.length; i++) out[i * 4 + k] = Math.round(127.5 + (127 * (v[i] - mean)) / most);
  });
  return out;
}

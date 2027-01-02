// Pure: a single family home, which is a building on one lot with a pitched roof. The sizes come from the houses in the user's
// Blender model: 16.4 ft up to the roof, a roof that rises 0.6 ft for each ft, and the usual size of the ones on T2 lots.
import { overlap, polyArea } from './clip.js';
import { boxIn } from './shape.js';

/** floor: ft for each floor. start and most: floors. wide and long: the size on a lot where no house was. share: of the lot's width and depth, at most. over: how far the roof sticks out. */
export const HOME = { floor: 8.2, start: 2, most: 3, wide: 42, long: 53, share: 0.7, pitch: 0.6, over: 1, thick: 0.45 };
/** The looks a new one has: boards, and nothing but a home on every floor. */
export const HOME_LOOKS = { style: 'siding', main: 'homes', ground: false };
/** The usual heights of floors, with the ones of a home. */
export const homeFloors = (usual) => ({ ...usual, ground: HOME.floor, upper: HOME.floor });

const way = ([a, b]) => [b[0] - a[0], b[1] - a[1]],
  size = (v) => Math.hypot(...v);

/**
 * Where a home stands on some ground: right where the biggest house on it was, or else in the middle of it. foot: one outline.
 * houses: [x0, y0, x1, y1] of the ones on the lot. Nothing when there is no room for one.
 */
export function homeOn(foot, houses = []) {
  const was = houses
    .map(([x0, y0, x1, y1]) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]])
    .filter((p) => overlap([p], [foot]) > 0.97 * polyArea(p))
    .sort((a, b) => polyArea(b) - polyArea(a))[0];
  if (was) return was;
  const box = boxIn([foot]);
  if (!box) return null;
  const r = box[0],
    [u, v] = [way([r[0], r[1]]), way([r[1], r[2]])],
    [l, w] = [size(u), size(v)],
    long = l >= w,
    [L, W] = [Math.min(HOME.long, HOME.share * Math.max(l, w)), Math.min(HOME.wide, HOME.share * Math.min(l, w))],
    [a, b] = [(long ? L : W) / l / 2, (long ? W : L) / w / 2];
  if (L * W < 400) return null;
  return [[[-a, -b], [a, -b], [a, b], [-a, b]].map(([s, t]) => [0, 1].map((k) => Math.round((r[0][k] + u[k] * (0.5 + s) + v[k] * (0.5 + t)) * 10) / 10))];
}

/**
 * The pitched roof on top of a home: { ends, slopes, top }, with [x, y, ft over the walls]. The ridge runs along the longer way. ends:
 * the two triangles of wall under it. slopes: both sides, a little over the walls. Nothing when the top floor is no straight box.
 */
export function gableOf(b) {
  if (!b.home || b.layers.length === 0) return null;
  const top = b.layers[b.layers.length - 1].polys,
    r = top.length === 1 && top[0].length === 1 && top[0][0].length === 4 ? top[0][0] : null;
  if (!r) return null;
  const [u, v] = [way([r[0], r[1]]), way([r[1], r[2]])],
    flip = size(u) < size(v),
    [A, B, C, D] = flip ? [r[1], r[2], r[3], r[0]] : r,
    [l, w] = flip ? [size(v), size(u)] : [size(u), size(v)];
  if (l < 1 || w < 1 || Math.abs(u[0] * v[0] + u[1] * v[1]) > 0.05 * l * w) return null;
  const e = way([A, B]).map((k) => k / l), // along the ridge
    n = way([B, C]).map((k) => k / w), // across it
    high = (w / 2) * HOME.pitch,
    at = (p, s, t, z) => [p[0] + e[0] * s + n[0] * t, p[1] + e[1] * s + n[1] * t, z],
    o = HOME.over,
    [p, q] = [at(A, -o, w / 2, high), at(B, o, w / 2, high)];
  return {
    high,
    ends: [[at(D, 0, 0, 0), at(A, 0, 0, 0), at(A, 0, w / 2, high)], [at(B, 0, 0, 0), at(C, 0, 0, 0), at(B, 0, w / 2, high)]],
    slopes: [[at(A, -o, -o, -o * HOME.pitch), at(B, o, -o, -o * HOME.pitch), q, p], [at(C, o, o, -o * HOME.pitch), at(D, -o, o, -o * HOME.pitch), p, q]],
  };
}

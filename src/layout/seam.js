// Pure: the drawing leaves a slit of up to half a foot between the bike path and the sidewalk around it. These strips close it.
import { inside } from './edits.js';
import { wallsIn } from './form.js';

const WIDE = 0.7, // ft
  LONG = 20; // ft of one strip, so a side that is partly at a street is closed only where the sidewalk is

const boxed = (polys) => polys.map((p) => [p, [0, 1].flatMap((k) => [Math.min(...p[0].map((c) => c[k])), Math.max(...p[0].map((c) => c[k]))])]);

/** Strips along the sides of some polygons, only where others are right beside them. */
export function seams(polys, others) {
  const list = boxed(others),
    on = ([x, y]) => list.some(([p, b]) => x >= b[0] && x <= b[1] && y >= b[2] && y <= b[3] && inside(p, [x, y])),
    out = [];
  for (const { wall: [a, b], n, len } of wallsIn(polys, 0.5)) {
    const parts = Math.ceil(len / LONG),
      at = (t, d) => [0, 1].map((k) => a[k] + (b[k] - a[k]) * t + n[k] * d);
    for (let i = 0; i < parts; i++) {
      const [s, e] = [i / parts, (i + 1) / parts];
      if (on(at((s + e) / 2, WIDE))) out.push([[at(s, 0), at(e, 0), at(e, WIDE), at(s, WIDE)]]);
    }
  }
  return out;
}

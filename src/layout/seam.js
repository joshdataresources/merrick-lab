// Pure: the drawing leaves a slit of up to half a foot between the bike path and the sidewalk around it. These strips close it.
import { inside } from './edits.js';
import { wallsIn } from './form.js';

const WIDE = 0.7, // ft
  STEP = 1; // ft. How finely a side is looked at, so a strip ends where the sidewalk does, at a street or a ramp

const boxed = (polys) => polys.map((p) => [p, [0, 1].flatMap((k) => [Math.min(...p[0].map((c) => c[k])), Math.max(...p[0].map((c) => c[k]))])]);

/** Strips along the sides of some polygons, only where others are right beside them. */
export function seams(polys, others) {
  const list = boxed(others),
    on = ([x, y]) => list.some(([p, b]) => x >= b[0] && x <= b[1] && y >= b[2] && y <= b[3] && inside(p, [x, y])),
    out = [];
  for (const { wall: [a, b], n, len } of wallsIn(polys, 0.5)) {
    const count = Math.ceil(len / STEP),
      at = (t, d) => [0, 1].map((k) => a[k] + (b[k] - a[k]) * t + n[k] * d);
    let from = null;
    for (let i = 0; i <= count; i++) {
      const closed = i < count && on(at((i + 0.5) / count, WIDE));
      if (closed && from === null) from = i;
      if (closed || from === null) continue;
      const [s, e] = [from / count, i / count];
      out.push([[at(s, 0), at(e, 0), at(e, WIDE), at(s, WIDE)]]);
      from = null;
    }
  }
  return out;
}

// Drawing the pitched roof of a single family home. It is part of the shape, so lines and depth have it too.
import { gableOf, HOME } from '../layout/homes.js';
import { STYLES, styleOf } from '../look/facade.js';
import { ground, pushFace, vertex } from './geometry.js';

/**
 * The roof over the top floor, which ends y ft up. walls, roof: where the triangles go for the wall under it and for the roof. E: its
 * edges. id: which building it is.
 */
export function pushGable(b, y, { walls, roof, E, id }) {
  const g = gableOf(b);
  if (!g) return;
  const top = b.layers[b.layers.length - 1],
    fh = top.y1 - top.y0,
    ft = STYLES[styleOf(b, top)].bay,
    up = (pts, d = 0) => pts.map(([x, z, h]) => [x, z, y + h + d]);
  for (const tri of g.ends) {
    const [a, c, t] = tri,
      l = Math.hypot(c[0] - a[0], c[1] - a[1]),
      n = [(c[1] - a[1]) / l, 0, (c[0] - a[0]) / l],
      // the wall goes on up here with no windows
      v = [[a, 0], [c, l], [t, l / 2]].map(([p, s]) => vertex(walls, p[0], y + p[2], -p[1], n, s / ft, p[2] / fh, -ft, fh));
    walls.windows = true;
    // the other way round in the scene, where north is back
    walls.ix.push(...v);
    walls.own.push(id);
  }
  const d = HOME.thick;
  for (const s of g.slopes) {
    pushFace(roof, up(s, d), true, id);
    pushFace(roof, [...up(s)].reverse(), false, id);
    for (let i = 0; i < 3; i++) {
      // the edge at the eave and at both ends. The ridge has none
      const [p, q] = [s[(i + 3) % 4], s[(i + 4) % 4]];
      pushFace(roof, [[p[0], p[1], y + p[2]], [q[0], q[1], y + q[2]], [q[0], q[1], y + q[2] + d], [p[0], p[1], y + p[2] + d]], false, id);
    }
  }
  if (E) for (const s of g.slopes) s.forEach((p, i) => { const q = s[(i + 1) % 4]; E.push(ground(p)[0], y + p[2] + d, ground(p)[1], ground(q)[0], y + q[2] + d, ground(q)[1]); }); // prettier-ignore
}

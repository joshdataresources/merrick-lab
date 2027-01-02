// Pure: what is on the flat roof of a building. A low rim goes around every one, and the roof itself is plain, planted or has
// solar panels. All of it is a look, in ft: no height on a card and no footprint counts it, and lines and depth leave it out.
import { minus, polyArea } from '../layout/clip.js';
import { inside } from '../layout/edits.js';
import { bounds, inset, turned } from '../layout/shape.js';
import { rimOf } from './facade.js';

/** What there is to pick from, by the name on the card. */
export const ROOFS = { plain: { name: 'Nothing' }, green: { name: 'Green roof' }, solar: { name: 'Solar panels' } };
/** The rim: how high and how thick it is, and the stone on top of it with how far that sticks out. */
export const RIM = { high: 2.4, thick: 1.1, cap: 0.35, out: 0.12 };
/** One solar panel, how far apart the rows are, how steep it is in degrees, how high its low edge is and how much it keeps off the rim. */
export const SOLAR = { wide: 3.4, long: 6.6, every: 9.6, tilt: 12, low: 0.8, off: 4, gap: 0.14 };
const LAWN = 2.6, // ft from the rim to what grows
  LEAST = 350; // sq ft. A smaller roof stays plain

/** What stands on a level. */
const over = (b, l) => b.layers.filter((m) => m !== l && Math.abs(m.y0 - l.y1) < 0.01).flatMap((m) => m.polys);
const tops = (b) => (b.home ? [] : b.layers.filter((l) => l.roof && l.use !== 'parking')); // a single family home has a pitched roof

/** The flat roofs of a building that can be seen, other than ones that are too small to use: [{ poly, y }, …]. */
export const flatRoofs = (b) =>
  tops(b).flatMap((l) => {
    const on = over(b, l);
    return (on.length ? minus(l.polys, on, true) : l.polys).filter((p) => polyArea(p) > LEAST).map((poly) => ({ poly, y: l.y1 }));
  });

/** The rim around each roof, in pieces that end where a higher part of the building stands: [{ l, poly, ring, cap, y }, …]. cap: the stone on top of it. */
export const rimsOf = (b) =>
  tops(b).flatMap((l) => {
    const on = over(b, l),
      free = (ring) => (on.length ? minus([[ring]], on, true).filter((p) => polyArea(p) > 0.3) : [[ring]]);
    return l.polys.flatMap((poly) => {
      const caps = rimOf(poly, RIM.thick + RIM.out, -RIM.out);
      return rimOf(poly, RIM.thick).flatMap((ring, i) => {
        const walls = free(ring),
          stones = free(caps[i]);
        return walls.map((p, k) => ({ l, poly, ring: p[0], cap: (stones[k] ?? p)[0], y: l.y1 }));
      });
    });
  });

/** Where grass and plants are on a green roof. */
export const planted = (poly) => inset(poly, RIM.thick + LAWN).filter((p) => p !== poly && polyArea(p) > 60);

/**
 * The solar panels on a roof, as [x, y, the way they look down], in rows that go along the building and face its southern side.
 * units: machines on that roof, as outlines, that they stay off.
 */
export function panelsIn(poly, units = []) {
  const ground = inset(poly, SOLAR.off).filter((p) => p !== poly),
    a = turned(poly),
    // the way along the building that goes more from west to east
    u = Math.abs(Math.cos(a)) >= Math.abs(Math.sin(a)) ? [Math.cos(a), Math.sin(a)] : [-Math.sin(a), Math.cos(a)],
    down = u[0] > 0 ? [u[1], -u[0]] : [-u[1], u[0]],
    flat = Math.cos((SOLAR.tilt * Math.PI) / 180) * SOLAR.long,
    at = (s, t) => [u[0] * s - down[0] * t, u[1] * s - down[1] * t],
    boxes = units.map((r) => bounds([[r]])),
    clear = ([x, y]) => !boxes.some(([x0, y0, x1, y1]) => x > x0 - 2.5 && x < x1 + 2.5 && y > y0 - 2.5 && y < y1 + 2.5),
    out = [];
  for (const p of ground) {
    const s = p[0].map(([x, y]) => x * u[0] + y * u[1]),
      t = p[0].map(([x, y]) => -x * down[0] - y * down[1]),
      [s0, s1, t0, t1] = [Math.min(...s), Math.max(...s), Math.min(...t), Math.max(...t)],
      rows = Math.max(1, Math.floor((t1 - t0 - flat) / SOLAR.every) + 1),
      first = t0 + (t1 - t0 - flat - (rows - 1) * SOLAR.every) / 2,
      many = Math.floor((s1 - s0) / SOLAR.wide),
      from = s0 + (s1 - s0 - many * SOLAR.wide) / 2;
    for (let i = 0; i < rows; i++)
      for (let k = 0; k < many; k++) {
        const [x0, x1, y0, y1] = [from + k * SOLAR.wide, from + (k + 1) * SOLAR.wide, first + i * SOLAR.every, first + i * SOLAR.every + flat],
          all = [at(x0 + 0.1, y0 + 0.1), at(x1 - 0.1, y0 + 0.1), at(x1 - 0.1, y1 - 0.1), at(x0 + 0.1, y1 - 0.1), at((x0 + x1) / 2, (y0 + y1) / 2)];
        if (all.every((c) => inside(p, c) && clear(c))) out.push([...all[4], ...down]);
      }
  }
  return out;
}

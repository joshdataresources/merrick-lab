// The ramp of a parking deck: a straight flight up to each level, one over the other, with low walls along them. At the top there
// is a low wall around the opening in the roof. Where it is comes from layout/ramps.js. In the axes of the model, in ft.
import { flights } from '../layout/ramps.js';
import { STYLES } from '../look/facade.js';
import { pushBlock, pushFace } from './geometry.js';

const { base: HIGH, thick: THICK } = STYLES.common.deck, // the walls, as around a level
  ROAD = 1.2, // how thick a flight is
  BAND = 1.8, // how far the wall along the outside goes down below it
  POST = 1.5, // the posts along the outside
  EVERY = 32,
  DASH = [9, 9], // the line in the middle, and the gaps in it
  LINE = 0.4;

/**
 * All of it. to: gives the triangles for a surface by its name. body: the name of what it is built of. road: what one drives on, by
 * whether that is the open flight at the top, or nothing where it has no surface of its own. paint: whether it has lines. base: the height of the ground.
 */
export function pushRamp(to, b, r, { id = b.id, body, road, paint, base = 0 }) {
  const A = to(body),
    { l, w, at } = r,
    side = r.on === 'side',
    list = flights(b),
    top = list[list.length - 1][1],
    /** A block from s0 to s1 and d0 to d1. low and high give the heights at a place along it. */
    block = (s0, s1, d0, d1, low, high) => {
      const c = [[s0, d0], [s1, d0], [s1, d1], [s0, d1]];
      pushBlock(A, c.map(([s, d]) => [...at(s, d), low(s)]), c.map(([s, d]) => [...at(s, d), high(s)]), id);
    };
  list.forEach(([y0, y1], i) => {
    const from = i ? y0 : base,
      z = (s) => from + ((y1 - from) * s) / l,
      last = i === list.length - 1,
      flat = (name, s0, s1, d0, d1, up, shape = [[s0, d0], [s1, d0], [s1, d1], [s0, d1]]) => pushFace(to(name), shape.map(([s, d]) => [...at(s, d), z(s) + up]), true, id);
    block(0, l, 0.02, w - 0.02, (s) => (i ? z(s) - ROAD : 0), z);
    if (road) flat(road(last), 0, l, THICK, w - THICK, 0.04);
    // along the outside, and toward the levels up to the one under the roof, where the wall around the opening is
    if (side) block(0, l, 0, THICK, (s) => (i ? z(s) - BAND : 0), (s) => z(s) + HIGH);
    if (!last) for (const [d0, d1] of side ? [[w - THICK, w]] : [[0, THICK], [w - THICK, w]]) block(0, l, d0, d1, z, (s) => z(s) + HIGH);
    if (!paint || !(side || last)) return;
    const c = w / 2;
    for (let s = 4; s + DASH[0] < l - 2; s += DASH[0] + DASH[1]) flat('paint-white', s, s + DASH[0], c - LINE / 2, c + LINE / 2, 0.08);
    // up on the right, and down on the other side
    const right = (([x, y], [p, q]) => x * q - y * p)([at(1, 0)[0] - at(0, 0)[0], at(1, 0)[1] - at(0, 0)[1]], [at(0, 1)[0] - at(0, 0)[0], at(0, 1)[1] - at(0, 0)[1]]) < 0;
    for (const s of [l * 0.2, l * 0.7])
      for (const k of [1, -1]) {
        const d = c + (k > 0 === right ? 1 : -1) * (w / 4 - THICK / 2);
        flat('paint-white', s - 4 * k, s + 1 * k, d - 0.3, d + 0.3, 0.08, k > 0 ? undefined : [[s - 1, d - 0.3], [s + 4, d - 0.3], [s + 4, d + 0.3], [s - 1, d + 0.3]]);
        flat('paint-white', 0, 0, 0, 0, 0.08, [[s + 1 * k, d - 1.3], [s + 5 * k, d], [s + 1 * k, d + 1.3]]);
      }
  });
  // around the opening in the roof, other than where cars come up
  const flatAt = (y) => () => y;
  for (const [d0, d1] of side ? [[w, w + THICK]] : [[-THICK, 0], [w, w + THICK]]) block(-THICK, l, d0, d1, flatAt(top - 3), flatAt(top + HIGH));
  block(-THICK, 0, side ? 0 : 0, w, flatAt(top - 3), flatAt(top + HIGH));
  if (!side) return;
  const n = Math.max(2, Math.round(l / EVERY)),
    [from, to_] = list[list.length - 1];
  for (let i = 0; i <= n; i++) {
    const s = Math.max(POST / 2, Math.min(l - POST / 2, (i * l) / n)),
      high = i ? from + ((to_ - from) * s) / l + HIGH - 0.1 : to_ + HIGH;
    block(s - POST / 2, s + POST / 2, 0.06, POST, flatAt(0), flatAt(high));
  }
}

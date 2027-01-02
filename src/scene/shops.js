// A floor of shops in the Render look: front wall, a stone ledge to sit on under each window, and doors on the ground floor. All
// of it is cut into the block, so nothing goes past its outline. The settings are in look/facade.js.
import { ringArea } from '../layout/clip.js';
import { shopsOf } from '../look/facade.js';
import { roomOf, told } from '../look/stores.js';
import { acc, ground, pushFlat, vertex } from './geometry.js';

/** A face with four corners [x, y, z], from the lower left as seen from the side that shows. says: what each tells its material. */
function quad(A, corners, n, says) {
  const v = corners.map(([x, y, z], i) => vertex(A, x, y, z, n, ...says[i]));
  A.ix.push(v[0], v[2], v[1], v[0], v[3], v[2]);
}
/** An upright one, from a to b. at: what it says to its material, by the end and the height. */
function upright(A, a, b, y0, y1, at) {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]],
    l = Math.hypot(dx, dz);
  if (l < 0.01 || y1 - y0 < 0.01) return;
  quad(A, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], [dz / l, 0, -dx / l], [at(0, y0), at(1, y0), at(1, y1), at(0, y1)]); // prettier-ignore
}
const FLAT = Array(4).fill([0.5, 0.5, 0, 0]);

/** The walls, stone, glass and door steps of one outline, each as triangles of their own. */
function cut(poly, y0, y1, style, walk, doors, b, gap) {
  const { seat, deep, cap, lip, head, lintel } = style.shop,
    [wall, stone, glass, step] = [acc(), acc(), acc(), acc()],
    fh = y1 - y0,
    top = y1 - head,
    ledge = walk + seat;
  poly.forEach((ring, h) => {
    const r = ringArea(ring) > 0 === (h === 0) ? ring : [...ring].reverse();
    for (const { l, ft, at, side: first, openings, cut: way } of shopsOf(r, style, doors, b.single, gap)) {
      // counted in windows along the wall, so the pattern of the wall goes on from the floor above. Less than 0: no windows here
      const face = (s0, s1, d, a, b) => upright(wall, at(s0, d), at(s1, d), a, b, (end, y) => [ft ? (end ? s1 : s0) / ft : 0, (y - y0) / fh, -ft, fh]),
        // the sides of an opening are counted in windows too, from s0 to s1 along the wall, so they go on with its pattern
        side = (s0, s1, a, b) => upright(wall, a, b, y0, top, (end, y) => [(end ? s1 : s0) / ft, (y - y0) / fh, -ft, fh]),
        beam = (s0, s1, a, b) => upright(stone, at(s0, 0), at(s1, 0), a, b, () => FLAT[0]),
        level = (A, s0, s1, d, y, up) => {
          const c = [at(s0, 0), at(s1, 0), at(s1, d), at(s0, d)].map(([x, z]) => [x, y, z]);
          quad(A, up > 0 ? c : c.reverse(), [0, up, 0], FLAT);
        };
      let done = 0;
      for (const { from, to, door, shop } of way ? [...openings, { from: way[0], to: way[1] }].sort((p, q) => p.from - q.from) : openings) {
        face(done, from, 0, y0, y1);
        done = to;
        // cars drive in here. The frame and what is behind it are drawn with it
        if (way && from === way[0]) {
          face(from, to, 0, gap.y, y1);
          continue;
        }
        // over it: the stone beam and the rest of the wall
        beam(from, to, top, top + lintel);
        face(from, to, 0, top + lintel, y1);
        level(stone, from, to, deep, top, -1);
        side(from, from + deep, at(from, 0), at(from, deep));
        side(to - deep, to, at(to, deep), at(to, 0));
        // a door, or glass down to the sidewalk where a style has no ledge, has floor in front of it
        const low = door || !seat;
        if (low) level(step, from, to, deep, walk, 1);
        else {
          face(from, to, lip, y0, ledge - cap);
          beam(from, to, ledge - cap, ledge);
          if (lip) level(stone, from, to, lip, ledge - cap, -1);
          level(stone, from, to, deep, ledge, 1);
        }
        // the glass knows its place in ft: from its left side, and above the sidewalk. A width less than 0 is a door
        const w = to - from,
          what = told(top - walk, roomOf(b, h, first, shop), b.single ? b.id : undefined);
        upright(glass, at(from, deep), at(to, deep), low ? walk : ledge, top, (end, y) => [end * w, y - walk, door ? -w : w, what]);
      }
      face(done, l, 0, y0, y1);
    }
  });
  return { wall, stone, glass, step };
}

const add = (A, B, id) => {
  const n = A.p.length / 3;
  for (const k of ['p', 'n', 'uv', 'bay']) for (const v of B[k]) A[k].push(v);
  for (const i of B.ix) A.ix.push(n + i);
  for (let i = 0; i < B.ix.length; i += 3) A.own.push(id);
};
const made = new WeakMap(); // by outline. A change to one block leaves the outlines of all others as they are

/**
 * The shops of one outline, from y0 to y1. poly is in the design's axes. to: gives the triangles of a material by its name. wall
 * and glass: the names of its materials. walk: the height of the sidewalk, which doors and ledges are measured from, or of the
 * floor. doors: false above the ground. under: it can be seen from below. single: one store on the whole floor. gap: where cars
 * drive in, from pushWayIn().
 */
export function pushShops(to, poly, y0, y1, { id, style, wall, glass, walk, roof, doors = true, under = false, single = false, gap = null }) {
  const scene = () => poly.map((r) => r.map(ground)),
    // the floors of a straight building share one outline
    all = made.get(poly) || [],
    key = gap && gap.line.join(),
    m = all.find((x) => x.y0 === y0 && x.y1 === y1 && x.style === style && x.doors === doors && x.id === id && x.single === single && x.key === key) || { y0, y1, style, doors, id, single, key, parts: cut(scene(), y0, y1, style, walk, doors, { id, single }, gap) };
  made.set(poly, [m, ...all.filter((x) => x !== m && x.y0 !== y0)]);
  for (const [name, part] of [[wall, 'wall'], ['stone', 'stone'], [glass, 'glass'], ['paving', 'step']]) add(to(name), m.parts[part], id); // prettier-ignore
  to(wall).windows = to(glass).windows = true;
  if (roof) pushFlat(to(wall), scene(), y1, id);
  if (under) pushFlat(to(wall), scene(), y0, id, -1);
}

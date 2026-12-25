// Pure: which street a lot or a building faces, by name. In ft, in the design's own axes.
import { inside } from './edits.js';
import { wallsIn } from './form.js';

/** The two main streets, each with a place on it. They have a label on the board, and signs. */
export const NAMED = [
  ['Merrick Ave', [-23, 560]],
  ['Sunrise Hwy', [-450, -490]],
];
const WIDE = 45, // ft. Both are wide streets, so a narrow one that happens to lie in line with them is not one of them
  IN_LINE = 10, // ft
  FRONT = 10, // ft. A shorter wall is no front
  OUT = 4, // ft. So far in front of a wall on the street edge is the sidewalk
  ACROSS = 90; // ft, from the street edge to the middle of the widest street, with some room

/** The name of a street that runs from a to b and is w ft wide, when it is one of those. */
export const nameOf = ([ax, ay], [bx, by], w, names = NAMED) =>
  names.find(([, [x, y]]) => w >= WIDE && Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / (Math.hypot(bx - ax, by - ay) || 1) < IN_LINE)?.[0];

/**
 * The streets of the design, as [from, to, name, width] for each straight part. ways: see roadsFrom in life/roads.js. known: names, and
 * for each way the number of its name, or one for each of its parts. -1 is a street without a name, like the one along the tracks.
 */
export const readStreets = (ways, known) =>
  ways.flatMap(([wide, flat], w) => {
    const pts = Array.from({ length: flat.length / 2 }, (_, i) => [flat[2 * i] / 10, flat[2 * i + 1] / 10]),
      name = known.ways[w];
    return pts.slice(1).map((q, i) => [pts[i], q, known.names[Array.isArray(name) ? name[i] : name], wide]);
  });

/** How far it is from p, going the way n, to the line from a to b. Nothing when it does not get there. */
export function reach([x, y], [nx, ny], [ax, ay], [bx, by]) {
  const dx = bx - ax,
    dy = by - ay,
    k = nx * dy - ny * dx;
  if (Math.abs(k) < 1e-9) return null;
  const far = ((ax - x) * dy - (ay - y) * dx) / k,
    t = ((ax - x) * ny - (ay - y) * nx) / k;
  return far >= 0 && t >= 0 && t <= 1 ? far : null;
}

/**
 * The names of the streets that some lots have a front on, the one with the longest front first. blocks: the ground up to
 * the street edge. streets: from readStreets.
 */
export function facing(polys, blocks, streets) {
  const fronts = new Map();
  for (const { wall: [p, q], n, len } of wallsIn(polys, FRONT)) {
    const mid = [0, 1].map((k) => (p[k] + q[k]) / 2),
      out = [0, 1].map((k) => mid[k] + n[k] * OUT);
    if (blocks.some((b) => inside(b, out))) continue;
    let best = null;
    for (const [a, b, name] of streets) {
      const far = reach(mid, n, a, b);
      if (far !== null && far < ACROSS && (!best || far < best.far)) best = { far, name };
    }
    if (best?.name) fronts.set(best.name, (fronts.get(best.name) ?? 0) + len);
  }
  return [...fronts].sort((a, b) => b[1] - a[1]).map(([name]) => name);
}

/** Whether it is one of the long numbers. Many streets here have two sets, so the same shop is number 42 and number 2171. */
const isLong = ([, , no]) => parseInt(no) >= 1000;

/**
 * The address that some lots have today, like "44 Merrick Ave". Of all that are on them it is on the street they face with the
 * most, from the set of numbers that street has more of, and the middle one, so a single one out of place does not count.
 * Lots on no street with a name have one only when there is no choice. on: from facing. known: names, and addresses as
 * [x, y, number, name]. Nothing where the lots have none.
 */
export function addressOn(polys, on, known) {
  const here = known.addresses.filter((a) => polys.some((p) => inside(p, a))),
    one = new Set(here.map(([, , no, k]) => `${no} ${known.names[k]}`));
  if (!on.length) return one.size === 1 ? [...one][0] : null;
  // South Hewlett Ave is a part of Hewlett Ave
  const faced = known.names.map((name) => on.some((s) => name === s || name.endsWith(` ${s}`))),
    by = known.names.map((_, k) => (faced[k] ? here.filter((a) => a[3] === k) : [])),
    k = by.reduce((best, l, i) => (l.length > by[best].length ? i : best), 0);
  if (!by[k].length) return null;
  const all = known.addresses.filter((a) => a[3] === k),
    long = 2 * all.filter(isLong).length > all.length,
    set = by[k].filter((a) => isLong(a) === long),
    list = [...new Set((set.length ? set : by[k]).map((a) => a[2]))].sort((a, b) => parseInt(a) - parseInt(b) || (a < b ? -1 : 1));
  return `${list[(list.length - 1) >> 1]} ${known.names[k]}`;
}

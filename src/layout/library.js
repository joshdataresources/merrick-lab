// Pure: the parking of the library, on both sides of Narwood Ave, after the user's picture of it. tools/build_design.py draws it.
import { groundOf, inside } from './edits.js';

const pairs = (r) => Array.from({ length: r.length / 2 }, (_, i) => [r[i * 2] / 10, r[i * 2 + 1] / 10]);

/**
 * What of it is on the board now: { lines, spaces }. lines: the shapes that are painted, as { p, lot }. spaces: { at, nose, lot }.
 * lot: whether it is on a lot, or on the asphalt of the street. It is not there on a lot that is built on or a park.
 */
export function libraryParking({ p, at }, P) {
  const here = P.filter((c) => c.into === undefined),
    lots = here.filter((c) => c.cell),
    blocks = here.filter((c) => !c.cell),
    // a building of the Blender design has floors and no outline of its own
    on = (c, q) => (c.cell ? c.foot : groundOf(c)).some((f) => inside(f, q)),
    /** Whether a place is on a lot, or nothing when the parking is gone there. */
    place = (q) => {
      const lot = lots.find((c) => on(c, q));
      // on a T2 lot it stays until something is there
      return (lot?.build && lot.zone !== 'T2') || lot?.park || blocks.some((b) => on(b, q)) ? undefined : !!lot;
    },
    keep = (list) => list.filter((c) => c.lot !== undefined);
  return {
    lines: keep(p.map((q) => q.map(pairs)).map((q) => ({ p: q, lot: place(q[0][0]) }))),
    spaces: keep(Array.from({ length: at.length / 4 }, (_, i) => at.slice(i * 4, i * 4 + 4)).map(([x, y, dx, dy]) => ({ at: [x / 10, y / 10], nose: [dx, dy], lot: place([x / 10, y / 10]) }))),
  };
}

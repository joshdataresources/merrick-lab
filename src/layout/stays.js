/*
 * Pure: the buildings of the town that can not be changed (the user, 2026-12-27): the school, the clinic, the two churches,
 * the firehouse and the library. Their lots stay as they are for as long as they stand there. A board from before, where
 * something was built over one of them, still opens the same, and there the lot is free. The plain building next to the
 * church can be replaced like any other.
 */
import { show } from './board.js';
import { bounds } from './shape.js';
import { overlap, polyArea } from './clip.js';
import { groundOf, staysGone } from './edits.js';

/** What each is called. */
export const PLACES = { school: 'The school', clinic: 'The clinic', chapel: 'The church', church: 'The church', firehouse: 'The firehouse', library: 'The library' };

const ON = 0.2; // share of the building that has to stand on a lot to hold it. Its neighbor may reach under its edge
const area = (polys) => polys.reduce((a, p) => a + polyArea(p), 0);
const apart = (a, b) => a[0] >= b[2] || b[0] >= a[2] || a[1] >= b[3] || b[1] >= a[3];
const here = (b) => !!b && b.into === undefined;
const fixed = (S) => S.board.stays.map((s, i) => [s, i]).filter(([s]) => PLACES[s.is]);
const boxes = new WeakMap();
const boxOf = (polys) => boxes.get(polys) || boxes.set(polys, bounds(polys)).get(polys);
/** The box around what stands on the ground, where it was moved to. */
const placed = (b) => {
  const [x0, y0, x1, y1] = bounds(b.cell ? b.foot : groundOf(b)),
    [x, y] = b.at || [0, 0];
  return [x0 + x, y0 + y, x1 + x, y1 + y];
};
const gone = (S) => {
  const v = show(S);
  return staysGone(v.P, S.board.stays, v.parkGone);
};

const known = new WeakMap();
/** The lots that such a building stands on: Map of a lot's number to the places of its buildings in the list of what stays. */
export function heldIn(S) {
  if (known.has(S)) return known.get(S);
  const out = new Map(),
    off = gone(S);
  for (const [s, i] of fixed(S)) {
    if (off.has(i)) continue;
    const all = area(s.ground),
      box = boxOf(s.ground);
    for (const c of S.things) if (here(c) && c.cell && !apart(boxOf(c.foot), box) && overlap(s.ground, c.foot) > ON * all) out.set(c.id, [...(out.get(c.id) || []), i]);
  }
  known.set(S, out);
  return out;
}

/** The change without the lots that can't be changed, so a stroke over many still changes the others. */
export function without(S, c) {
  if (!Array.isArray(c.ids) || c.do === 'merge') return c;
  const held = heldIn(S),
    ids = c.ids.filter((i) => !held.has(i));
  return ids.length === c.ids.length ? c : { ...c, ids };
}

const flat = (polys) => JSON.stringify(polys);
/**
 * The building, by its place in the list, that a change c from S to T would touch: its lot gets another shape, zone or owner, or
 * something is built over it. null when none is. Going back to the plan is always fine.
 */
export function touched(S, T, c) {
  if (S === T || c?.do === 'plan') return null;
  const held = heldIn(S);
  if (!held.size) return null;
  for (const [id, [i]] of held) {
    const [a, b] = [S.things[id], T.things[id]];
    if (a !== b && (!here(b) || a.zone !== b.zone || !!a.kept !== !!b.kept || (a.foot !== b.foot && flat(a.foot) !== flat(b.foot)))) return i;
  }
  // only what is new, and close to one of them, is looked at
  const standing = [...new Set([...held.values()].flat())],
    near = T.things.some((b, k) => b !== S.things[k] && here(b) && standing.some((i) => !apart(placed(b), boxOf(S.board.stays[i].ground))));
  if (!near) return null;
  const off = gone(T);
  return standing.find((i) => off.has(i)) ?? null;
}

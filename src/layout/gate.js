// Pure: the one opening where cars drive in and out of a parking deck, or of a building with parking on the ground floor. One with
// parking higher up, such as over shops, has it when the user asks for it. It is on the quietest street the block touches, or where the user dragged it to. Where the ramp goes inside is not drawn. In ft.
import { useOf, wallsAround } from '../look/facade.js';
import { groundOf, inside } from './edits.js';
import { floorsOf } from './form.js';
import { bounds } from './shape.js';
import { NAMED, reach } from './streets.js';
import { ringArea } from './clip.js';

/**
 * How wide the opening is: two lanes, or one where the wall is too short for that. The design guide for parking garages of the
 * City of Kitchener, Ontario has 20 to 30 ft for two lanes and 12 to 15 ft for one. No number for the Town of Hempstead was
 * found. The rest is a look. jamb: the frame on each side.
 */
export const GATE = { wide: 24, two: [20, 30], one: 14, lane: [12, 15], jamb: 2 };
const STEP = 6, // ft. How often a wall is checked for a street in front of it
  OUT = 4, // so far in front of a wall on the street edge is the sidewalk
  YARD = 60, // the deepest yard between a wall and its street
  ACROSS = 90, // from the street edge to the middle of the widest street, with some room
  END = 60, // the same where a street comes to an end in front of the wall
  EDGE = 1, // from the frame to a corner, at least
  NEAR = 40; // so far from where it was put, a wall still is the same one
const PLAIN = { bay: 1e4, window: { w: 3, frame: 0 } };
const mains = NAMED.map(([name]) => name);

/** Whether it can have an opening for cars in the ground floor for the parking higher up: a building that is not on a roof. */
export const canDrive = (b) => !!b && !b.cell && !b.lot && !b.deck && !b.open && !b.up && !b.home && b.layers.length > 0 && floorsOf(b).every((l, i) => i || useOf(b, l) !== 'parking') && floorsOf(b).some((l) => useOf(b, l) === 'parking');
/** Whether cars go into it on the ground: parking on the ground floor, and not on a roof, or an opening that was asked for. */
export const hasGate = (b) => !!b && !b.cell && !b.lot && !b.open && !b.up && b.layers.length > 0 && (!!b.deck || useOf(b, floorsOf(b)[0]) === 'parking' || (!!b.drive && canDrive(b)));

const off = ([x, y], [ax, ay], [bx, by]) => {
  const [dx, dy] = [bx - ax, by - ay],
    t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(ax + t * dx - x, ay + t * dy - y);
};
/** The street that a point on a wall looks at: { name, wide }. Nothing when somebody else's lot, another building or no street is in front of it. */
function streetAt(p, n, { own, others, blocks, streets }) {
  let c, d;
  for (d = OUT; d <= YARD; d += OUT) {
    c = [p[0] + n[0] * d, p[1] + n[1] * d];
    if (!blocks.some((r) => inside(r, c))) break;
    if (others.some((g) => inside(g, c)) || !own.some((g) => inside(g, c))) return null;
  }
  if (d > YARD) return null;
  const nearest = (far, most) => streets.reduce((m, s) => ((d = far(s)) !== null && d < (m ? m.d : most) ? { d, s } : m), null),
    on = nearest(([a, b]) => reach(c, n, a, b), ACROSS) || nearest(([a, b]) => off(c, a, b), END);
  return on && { name: on.s[2], wide: on.s[3] };
}

/** Whether a wall is on the line where the raised part of a park ends. No street is there. */
export const onCut = ({ cut }, w) => !!cut && [w.at(0, 0), w.at(w.l, 0)].every((p) => Math.abs(p[0] * cut.n[0] + p[1] * cut.n[1] - cut.at) < 0.3);
const near = (box, by) => ([x0, y0, x1, y1]) => x0 < box[2] + by && x1 > box[0] - by && y0 < box[3] + by && y1 > box[1] - by;
/** The parts of its walls on the ground that look at a street: { w: the wall, lo, hi, street: { name, wide } }. */
function streetWalls(b, { P, blocks, streets }, grid) {
  const ground = groundOf(b),
    by = near(bounds(ground), YARD),
    here = (list) => list.filter((p) => by(bounds([p]))),
    of = {
      own: b.cells.flatMap((i) => P[i].foot),
      // the steps up to a raised park are in the way too
      others: [...here(P.filter((o) => !o.cell && o.into === undefined && !o.up && o.id !== b.id).flatMap(groundOf)), ...(b.steps ? [b.steps.poly] : [])],
      blocks: blocks.filter((r) => by(bounds([[r[0]]]))),
      streets,
    };
  return ground.flatMap(([r]) =>
    wallsAround(ringArea(r) > 0 ? r : [...r].reverse(), grid ?? PLAIN).flatMap((w) => {
      const out = [],
        k = Math.max(1, Math.ceil((w.l - 2) / STEP));
      if (w.l < GATE.lane[0] || onCut(b, w)) return out;
      for (let i = 0; i <= k; i++) {
        const s = 1 + (i * (w.l - 2)) / k,
          [a, c] = [w.at(s, 0), w.at(s, -1)],
          street = streetAt(a, [c[0] - a[0], c[1] - a[1]], of),
          last = out[out.length - 1];
        if (!street) continue;
        if (last && last.i === i - 1 && last.street.name === street.name && last.street.wide === street.wide) ((last.i = i), (last.hi = s));
        else out.push({ w, i, lo: s, hi: s, street });
      }
      return out.map((f) => ({ ...f, lo: f.lo <= 1 ? 0 : f.lo, hi: f.hi >= w.l - 1 ? w.l : f.hi }));
    }),
  );
}

/**
 * The place on a front that comes closest to s: { from, to }, or nothing without room. With windows on the wall it goes between
 * them: it can be a little wider or narrower, as much as the guide lets it, so its frame cuts none of them.
 */
function placeOn({ w, lo, hi }, s, grid) {
  const room = hi - lo - 2 * (GATE.jamb + EDGE),
    two = room >= GATE.wide,
    [wide, [least, most]] = two ? [GATE.wide, GATE.two] : [GATE.one, GATE.lane];
  if (room < wide) return null;
  const fits = (c, h) => c - h >= lo + GATE.jamb + EDGE - 1e-6 && c + h <= hi - GATE.jamb - EDGE + 1e-6,
    whole = (c, h) => ({ from: c - h, to: c + h }),
    h = wide / 2;
  if (grid && w.count) {
    const { ft } = w,
      pier = Math.max(GATE.jamb * 2, ft - grid.window.w) / 2, // half of the wall between two windows
      sill = Math.min(0.5, pier - GATE.jamb), // the stone under a window reaches past it
      list = [];
    for (let k = 1; k < 2 * w.count; k++) {
      // the frame goes on a pier on each side
      const c = (k * ft) / 2;
      let best = null;
      for (let j = k % 2 ? 0.5 : 1; j * ft - pier <= most / 2; j++) {
        const x = Math.max(j * ft - pier, Math.min(j * ft + pier - GATE.jamb - sill, h));
        if (2 * x >= least && 2 * x <= most && fits(c, x) && (!best || Math.abs(x - h) < Math.abs(best - h))) best = x;
      }
      if (best) list.push([c, best]);
    }
    // where that never works out, it at least stands in the middle of two bays
    if (!list.length) for (let k = 1; k < w.count; k++) if (fits(k * ft, h)) list.push([k * ft, h]);
    if (list.length) return whole(...list.reduce((m, x) => (Math.abs(x[0] - s) < Math.abs(m[0] - s) - 1e-6 ? x : m)));
  }
  return whole(Math.max(lo + GATE.jamb + EDGE + h, Math.min(hi - GATE.jamb - EDGE - h, s)), h);
}

const known = new WeakMap();
/** What is worked out for one building while the board stays as it is. */
function mine(b, P) {
  if (!known.has(P)) known.set(P, new WeakMap());
  const all = known.get(P);
  if (!all.has(b)) all.set(b, {});
  return all.get(b);
}
/** The fronts with room for an opening, the best one first. */
function choices(b, town, grid) {
  if (!hasGate(b)) return [];
  const m = mine(b, town.P);
  if (m.list && m.grid === grid) return m.list;
  const list = streetWalls(b, town, grid)
    .map((f) => ({ ...f, long: f.hi - f.lo }))
    .filter((f) => placeOn(f, (f.lo + f.hi) / 2, grid))
    // the narrowest street first, as the plan counts no cars. The two main streets come last
    .sort((p, q) => main(p) - main(q) || p.street.wide - q.street.wide || q.long - p.long);
  Object.assign(m, { grid, list, gate: undefined });
  return list;
}
/** The opening on a front, as close to s as it can be. */
function opening({ w, lo, hi, street }, s, grid) {
  const { from, to } = placeOn({ w, lo, hi }, s, grid),
    mid = (from + to) / 2,
    [a, c] = [w.at(mid, 0), w.at(mid, -1)];
  return { street: street.name, wide: to - from, line: [w.at(from, 0), w.at(to, 0)], n: [c[0] - a[0], c[1] - a[1]] };
}
const main = ({ street: { name } }) => mains.includes(name);
/** The walls on a street that have room for an opening, as { w: the wall, lo, hi, street: { name, wide } }, in the order for people: the two main streets first, then the widest. */
export const fronts = (b, town) => [...choices(b, town, null)].sort((p, q) => main(q) - main(p) || q.street.wide - p.street.wide || q.long - p.long);
const middle = (f, grid) => opening(f, (f.lo + f.hi) / 2, grid);
/** The front that is closest to a point, and how far along it that is: { f, s, d }. */
function closest(list, at) {
  let best = null;
  for (const f of list) {
    const [p, q] = [f.w.at(0, 0), f.w.at(f.w.l, 0)],
      l = Math.hypot(q[0] - p[0], q[1] - p[1]),
      s = Math.max(f.lo, Math.min(f.hi, ((at[0] - p[0]) * (q[0] - p[0]) + (at[1] - p[1]) * (q[1] - p[1])) / l)),
      c = f.w.at(s, 0),
      d = Math.hypot(c[0] - at[0], c[1] - at[1]);
    if (!best || d < best.d) best = { f, s, d };
  }
  return best;
}
/**
 * The opening of a deck or a building: { street: its name, wide, line: [from, to] on the wall, n: the way it faces }, or nothing where
 * it has none or no room for one. town: { P: all there is, blocks: the ground up to the street edge, streets: from readStreets }.
 * grid: the style whose windows are on that wall.
 */
export function gateOf(b, town, grid = null) {
  const list = choices(b, town, grid);
  if (!list.length) return null;
  const m = mine(b, town.P);
  if (!m.gate) {
    const put = b.gate && closest(list, b.gate);
    // a wall that is far from where it was put is another one, as that one is gone
    m.gate = put && put.d < NEAR ? opening(put.f, put.s, grid) : middle(list[0], grid);
  }
  return m.gate;
}
/** The same while it is dragged: on the wall that is closest to a point. */
export function gateNear(b, town, grid, at) {
  const put = closest(choices(b, town, grid), at);
  return put && opening(put.f, put.s, grid);
}
/** One opening in the middle of each front that has room for it, the best one first. */
export const gatesOf = (b, town, grid) => choices(b, town, grid).map((f) => middle(f, grid));
/** The middle of an opening. */
export const midOf = ({ line: [p, q] }) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];

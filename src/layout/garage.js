// Pure: parking under a park. A park can be raised by some levels of it, and then steps lead up to its lawn. The main park beside
// the station is one too, as the user drew it. Such parking goes through the same rules as a deck: its spaces, what is around it
// and where the cars drive in. In ft, in the design's own axes.
import { minus, overlap, polyArea } from './clip.js';
import { fronts, gateOf } from './gate.js';

/** ft from the top level of parking up to the lawn: the roof over the cars, and the soil. With two levels a park is as high as the plaza of the main park. */
export const COVER = 2.6;
/** The solid wall around a raised park, so nobody falls: as in the user's model. */
export const PARAPET = { high: 3.2, thick: 0.9 };
/** The steps: how wide, one riser and one tread, and a landing after so many ft up. In the main park they are 25 ft wide and as steep. Looks. */
export const STEPS = { wide: 25, least: 10, rise: 0.5, run: 1, landing: 5, every: 12 };
const WALK = 0.8, // ft. The sidewalk that they start on
  BEHIND = 20, // ft of park that are left behind them, at least
  SIDE = 4, // ft from them to a corner
  TRIES = [0.5, 0.3, 0.7, 0.15, 0.85]; // where along a wall they can be, the best one first

/** The steps up to a height: { treads: [[from, to, height], …], deep }, in ft from the street. The last riser is the edge of the park. */
export function flight(top) {
  const n = Math.ceil((top - WALK) / STEPS.rise - 1e-6),
    rise = (top - WALK) / n,
    // as few flights as can be, all of them as long
    flights = Math.ceil(n / Math.floor(STEPS.every / rise + 1e-6)),
    rests = Array.from({ length: flights - 1 }, (_, i) => Math.round(((i + 1) * n) / flights)),
    treads = [];
  let at = 0;
  for (let i = 1; i < n; i++) {
    treads.push([at, (at += rests.includes(i) ? STEPS.landing : STEPS.run), WALK + i * rise]);
  }
  return { treads, deep: at };
}

const shapes = new Map();
/** The same outline again for the same park, as what is drawn in it is kept by its outline. */
function shape(foot, notch) {
  const key = JSON.stringify([foot, notch]);
  if (!shapes.has(key)) shapes.set(key, notch ? minus(foot, [notch], true) : foot);
  return shapes.get(key);
}

/** Every place for the steps, the best one first: on the widest street, in the middle of the longest wall. */
function places(b, town, deep) {
  return fronts(b, town)
    .flatMap(({ w, lo, hi, street }) => TRIES.map((k) => ({ w, lo, hi, street, k })))
    .flatMap(({ w, lo, hi, street, k }) => {
      const wide = Math.min(STEPS.wide, hi - lo - 2 * SIDE);
      if (wide < STEPS.least) return [];
      const s = Math.max(lo + SIDE + wide / 2, Math.min(hi - SIDE - wide / 2, lo + (hi - lo) * k)),
        at = (x, d) => w.at(s + x, d),
        box = (d0, d1) => [[at(-wide / 2, d0), at(wide / 2, d0), at(wide / 2, d1), at(-wide / 2, d1)]],
        all = box(0.1, deep + BEHIND);
      return overlap([all], b.foot) > polyArea(all) - 2 ? [{ at, wide, deep, street: street.name, poly: box(-1, deep) }] : [];
    });
}
/** Where they go: where the cars still get in when they can, or nothing when there is no room. */
function stepsIn(b, town, deep) {
  const list = places(b, town, deep),
    cars = list.length && gateOf(b, town);
  return (cars ? list.find((s) => gateOf({ ...b, steps: s, foot: shape(b.foot, s.poly), layers: layers(shape(b.foot, s.poly), b) }, town)) : null) ?? list[0] ?? null;
}
const layers = (foot, { floors, H }) => Array.from({ length: floors }, (_, i) => ({ y0: (i * H) / floors, y1: ((i + 1) * H) / floors, polys: foot }));

const WAY = 22; // ft. How far inside no car stands in front of the way in
/** What the main park has under it in the drawing. door: the way in for cars, which is in its back wall. way: the ground inside it that stays free. */
function drawn(c, { under }) {
  const mid = under.low,
    { line: [a, b], n } = under.door,
    into = ([x, y]) => [x - n[0] * WAY, y - n[1] * WAY];
  return { id: c.id, deck: true, covered: true, drawn: true, zone: c.zone, cells: [c.id], steps: null, slab: 1, floors: 2, H: under.h, top: under.h, foot: under.foot, door: under.door, way: [[a, b, into(b), into(a)]], layers: [[0, mid], [mid, under.h]].map(([y0, y1]) => ({ y0, y1, polys: under.foot })) };
}
/**
 * The parking under a park, in the form of a deck: { covered: true, foot, layers, floors, H: its roof, top: the lawn, steps }, or
 * nothing when there is none. steps: { poly, at: a point so far along them and so far in, wide, deep, street }, or null.
 * town: as for gateOf(). board: from readBoard(). raised: how many levels it has. steps: false leaves the steps out.
 */
export function garageOf(c, town, board) {
  if (!c?.cell || c.zone !== 'park' || c.into !== undefined) return null;
  const main = c.main && !town.parkGone && board.stays?.find((s) => s.main && s.under);
  if (main) return drawn(c, main);
  if (!(c.raised > 0)) return null;
  const H = c.raised * board.usual.level,
    top = H + COVER,
    { zone, facade, slats, slatWide, slatGap, gate } = c,
    b = { id: c.id, deck: true, covered: true, zone, cells: [c.id], floors: c.raised, H, top, ...(facade && { facade }), ...(slats && { slats }), ...(slatWide && { slatWide }), ...(slatGap && { slatGap }), ...(gate && { gate }), foot: c.foot, steps: null };
  b.layers = layers(b.foot, b);
  const steps = c.steps === false ? null : stepsIn(b, town, flight(top).deep);
  if (!steps) return b;
  const foot = shape(c.foot, steps.poly);
  return { ...b, steps, foot, layers: layers(foot, b) };
}

/** Whether there is room for steps up to a park as it is now. */
export const stepsFit = (c, town, board) => !!garageOf({ ...c, steps: undefined }, town, board)?.steps;

/** How high the step under a point is, or nothing where there is none. */
export function onSteps({ steps, top }, [x, y]) {
  if (!steps) return null;
  const [o, u, v] = [steps.at(0, 0), steps.at(1, 0), steps.at(0, 1)],
    on = (q) => (x - o[0]) * (q[0] - o[0]) + (y - o[1]) * (q[1] - o[1]),
    d = on(v);
  if (Math.abs(on(u)) > steps.wide / 2 || d < 0 || d > steps.deep) return null;
  return flight(top).treads.find(([, to]) => d <= to)?.[2] ?? top;
}

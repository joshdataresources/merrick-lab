// Pure: the ramp of a parking deck, which goes up from the ground to its open top level: straight, with one flight over the other.
// It is in the middle of the deck, or along one of its walls, where it shows from outside (the user, 2027-01-02). Its size is the one
// of the ramp in the user's own deck. It stays inside the footprint, and no count follows from it. In ft.
import { RAMP } from '../rules/zones.js';
import { wallsAround } from '../look/facade.js';
import { overlap, polyArea, ringArea } from './clip.js';
import { rampIn, shared } from './edits.js';
import { midOf } from './gate.js';
import { bounds } from './shape.js';

/** Where it can be. Nothing picked is inside, or along a wall where there is no room for that. */
export const RAMPS = { inside: { name: 'Inside' }, side: { name: 'On a side' }, none: { name: 'None' } };
/** How much room there is for cars at both ends, and beside one along a wall. Looks, as wide as an aisle between two rows at least. clear: from it to a parking space. */
export const ROOM = { end: 20, beside: 24, clear: 3 };
const STEP = 4, // ft. How closely the places along a wall are tried
  WAY = 30; // ft. How far in from the opening for cars it stays out of their way
const PLAIN = { bay: 1e4, window: { w: 3, frame: 0 } };

/** A ramp from one end to the other: a and b are the ends of its outer side, in is the way from there into the deck. */
function ramp(on, a, b, into) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
    u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
    /** The point s ft from the low end and d ft in. */
    at = (s, d) => [a[0] + u[0] * s + into[0] * d, a[1] + u[1] * s + into[1] * d],
    box = (s0, s1, d0, d1) => [at(s0, d0), at(s1, d0), at(s1, d1), at(s0, d1)],
    { end, clear } = ROOM;
  return {
    on,
    l,
    w: RAMP.w,
    line: [a, b],
    n: [-into[0], -into[1]],
    at,
    of: ([x, y]) => [(x - a[0]) * u[0] + (y - a[1]) * u[1], (x - a[0]) * into[0] + (y - a[1]) * into[1]],
    ring: box(0, l, 0, RAMP.w),
    /** What it takes out of each level. Along a wall a bit more than that, so nothing thin stays in front of it. */
    cut: box(0, l, on === 'side' ? -2 : 0, RAMP.w),
    /** Where no car is parked: it, and the ground at both ends. */
    clear: box(-end, l + end, -clear, RAMP.w + clear),
  };
}
const turned = (r) => ramp(r.on, r.line[1], r.line[0], [-r.n[0], -r.n[1]]);
const low = (r) => r.at(0, r.w / 2);
const away = ([x, y], [a, b]) => Math.hypot(x - a, y - b);
/** The same one with its low end closer to the opening for cars. */
const facingTo = (r, gate) => (gate && away(low(r), midOf(gate)) > away(low(turned(r)), midOf(gate)) ? turned(r) : r);

/** The one in the middle of a deck, or nothing. */
function inside(b, gate) {
  const r = b.ramp ?? rampIn(shared(b));
  if (!r) return null;
  const [x0, y0, x1, y1] = r;
  return facingTo(y1 - y0 >= x1 - x0 ? ramp('inside', [x0, y0], [x0, y1], [1, 0]) : ramp('inside', [x0, y0], [x1, y0], [0, 1]), gate);
}

/** An outline without the points that are in the middle of a straight wall, where two lots meet. */
const straight = (r) =>
  r.filter((p, i) => {
    const [a, b] = [r.at(i - 1), r[(i + 1) % r.length]];
    return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 0.2 * away(a, b);
  });
/** The straight walls of a deck that are long enough, each with how well it does when nobody picked one: a quiet street first, and the two main streets last. */
function wallsOf(b, fronts) {
  return shared(b).flatMap(([r]) =>
    wallsAround(straight(ringArea(r) > 0 ? r : [...r].reverse()), PLAIN)
      .filter((w) => w.l >= RAMP.l + 2)
      .map((w) => {
        const m = w.at(w.l / 2, 0),
          [a, c] = [w.at(0, 0), w.at(w.l, 0)],
          u = [(c[0] - a[0]) / w.l, (c[1] - a[1]) / w.l],
          on = fronts.find((f) => {
            const q = f.w.at((f.lo + f.hi) / 2, 0);
            return Math.abs((q[1] - a[1]) * u[0] - (q[0] - a[0]) * u[1]) < 1.5 && away(q, m) < w.l / 2 + 1;
          });
        return { w, rank: on ? (on.main ? 2 : on.street.wide / 1e3) : 1 };
      }),
  );
}
/** All places along the walls, the best one first. at: as close to this point as it goes. */
function places(b, { gate, fronts, at }) {
  const list = [];
  for (const { w, rank } of wallsOf(b, fronts)) {
    const room = w.l - RAMP.l - 2;
    for (let k = 0; k <= Math.ceil(room / STEP); k++) {
      const s = 1 + Math.min(room, k * STEP),
        [p, q, c] = [w.at(s, 0), w.at(s + RAMP.l, 0), w.at(s, 1)],
        r = facingTo(ramp('side', p, q, [c[0] - p[0], c[1] - p[1]]), gate),
        mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      list.push({ r, cost: at ? away(mid, at) : rank * 1e5 + (gate ? away(low(r), midOf(gate)) : Math.abs(s + RAMP.l / 2 - w.l / 2)) });
    }
  }
  return list.sort((x, y) => x.cost - y.cost);
}
/** Whether it fits: with room for cars at both ends and beside it, out of the way of the opening, and not under what stands on the roof. */
function fits(r, foot, gate, built) {
  const { end, beside } = ROOM,
    need = [[r.at(-end, 0.5), r.at(r.l + end, 0.5), r.at(r.l + end, r.w + beside), r.at(-end, r.w + beside)]];
  if (gate) {
    const [p, q] = gate.line,
      way = [[p, q, [q[0] - gate.n[0] * WAY, q[1] - gate.n[1] * WAY], [p[0] - gate.n[0] * WAY, p[1] - gate.n[1] * WAY]]];
    if (overlap([way], [[r.at(-end, -1), r.at(r.l + 4, -1), r.at(r.l + 4, r.w), r.at(-end, r.w)]].map((x) => [x])) > 1) return false;
  }
  return overlap([need], foot) > 0.97 * polyArea(need) && !(built.length && overlap([[r.ring]], built) > 1);
}
/**
 * The one along a wall, or nothing without room. gate: where cars drive in, from gateOf(). fronts: the walls on a street, from
 * fronts(), with main for the two main streets. built: the ground of what stands on the roof. at: as close to this point as it goes.
 */
function side(b, { gate = null, fronts = [], built = [], at = b.rampAt }) {
  const foot = shared(b),
    [x0, y0, x1, y1] = bounds(foot);
  if (Math.hypot(x1 - x0, y1 - y0) < RAMP.l) return null;
  const list = places(b, { gate, fronts, at });
  return (list.find(({ r }) => fits(r, foot, gate, built)) ?? {}).r ?? null;
}

/** Whether a deck can have one: a real one, with a level to go up to, and not the parking under a park. */
const able = (b) => !!b?.deck && !b.cell && !b.covered && !b.drawn && b.floors > 0 && b.layers?.length > 0;
/** The places that there is room for, as { inside, side }. town: as in side(). */
export const roomFor = (b, town = {}) => (able(b) ? { inside: !!inside(b, town.gate), side: !!side(b, town) } : { inside: false, side: false });
/**
 * The ramp of a deck, or nothing: { on: 'inside' or 'side', line: its outer side from the low end to the high one, l, w, at(s, d), of(point), ring,
 * cut, clear, n: the way out }. Where it was picked to be and has no room, there is none.
 */
export function rampFor(b, town = {}) {
  if (!able(b) || b.rampOn === 'none') return null;
  if (b.rampOn === 'side') return side(b, town);
  return inside(b, town.gate) ?? (b.rampOn ? null : side(b, town));
}
/** One along each wall that has room for it, in the order of the walls. */
export const sidesOf = (b, town = {}) =>
  !able(b)
    ? []
    : wallsOf(b, town.fronts ?? []).flatMap(({ w }) => {
        const r = side(b, { ...town, at: w.at(w.l / 2, 0) }),
          [p, q] = [w.at(0, 0), w.at(w.l, 0)];
        // where that wall has no room, the closest one is along another wall
        return r && r.line.every((c) => Math.abs((c[0] - p[0]) * (q[1] - p[1]) - (c[1] - p[1]) * (q[0] - p[0])) < w.l) ? [r] : [];
      });
/** The height at a point of each flight: [[low, high], …] from the ground up, one for each level. */
export const flights = (b) => {
  const tops = [...new Set(b.layers.map((l) => Math.round(l.y1 * 100) / 100))].sort((p, q) => p - q);
  return tops.map((y, i) => [i ? tops[i - 1] : 0, y]);
};

/* Pure: settings and lots in, hub massing out. The rules themselves are in src/rules. */
import { massing, wallOf } from '../rules/massing.js';
import { hash } from '../rules/random.js';
import { HUB, UPPER_DEPTH } from '../state.js';
import { clip, pairs, polyArea } from './clip.js';

/** Lot records from merrick.json in feet. u runs along the street, v back into the lot. */
export const readLots = (data) =>
  data.lots.map((l, id) => ({
    id,
    ring: l.ring,
    min: l.min,
    street: l.street,
    W: l.W,
    o: [l.o[0] / 10, l.o[1] / 10],
    U: l.U,
    V: l.V,
    w: l.w / 10,
    d: l.d / 10,
    ends: l.ends,
    poly: l.poly.map(pairs),
    steps: l.steps.map((s) => s.map((c) => c / 10)),
    sf: l.sf,
    was: l.was / 10,
    n: l.b.length,
  }));

/** Lots that use points: the share of each ring's lots closest to the station on foot. */
export function pointsLots(S, lots) {
  const out = new Set();
  for (const ring of [1, 2]) {
    const ls = lots.filter((l) => l.ring === ring).sort((a, b) => a.min - b.min);
    ls.slice(0, Math.round((S.share / 100) * ls.length)).forEach((l) => out.add(l.id));
  }
  return out;
}

/** One lot under the rules: its floors, height, and the shapes to draw, each a polygon in lot feet with a height range. */
export function buildLot(S, lot, usesPoints) {
  const r = lot.ring - 1,
    back = Math.max(0, lot.d - UPPER_DEPTH),
    cfg = {
      ...HUB,
      capN: S.cap,
      capW: S.cap,
      mN: S.wall,
      mW: S.wall,
      pts: S.pts[r],
      lotD: lot.d,
      rearR: [back, back],
    },
    b = {
      r,
      type: 'mixed',
      wide: lot.W >= 75,
      W: lot.W,
      u0: 0,
      u1: lot.w,
      endA: lot.ends[0],
      endB: lot.ends[1],
      pts: usesPoints && S.pts[r] > 0,
      frac: usesPoints ? 1 : (S.shortest + hash(1, lot.id, 0, 0, 0, 15) * (100 - S.shortest)) / 100,
    };
  // the street wall never rises past the cap, as in the Hub Massing Lab envelope, so every points floor sets back
  b.swFrac = Math.min(1, S.cap[r] / wallOf(cfg, b).swA);
  massing(cfg, b);
  const shapes = [];
  let gfa = 0;
  for (const q of b.boxes) {
    const whole = q.v0 === 0 && q.v1 >= lot.d - 0.01,
      polys = whole
        ? [lot.poly]
        : // above the ground floor the building follows the front line, stepping back where the lot does
          clip(
            lot.poly,
            lot.steps.map(([u0, u1, v]) => [
              Math.max(q.a0, u0 <= 0 ? -5 : u0),
              Math.min(q.a1, u1 >= lot.w - 0.5 ? lot.w + 5 : u1),
              v + q.v0 - (q.v0 ? 0 : 5),
              v + q.v1,
            ]),
          );
    for (const p of polys) {
      shapes.push({ p, y0: q.y0, y1: q.y1, fh: q.fh, kind: q.kind });
      gfa += polyArea(p) * Math.round((q.y1 - q.y0) / q.fh);
    }
  }
  return { lot, shapes, gfa, H: b.H, floors: b.nf, ptsFloors: b.nPts, wall: b.swBuilt, setback: b.d, cap: b.cap, usesPoints };
}

export function buildDowntown(S, lots) {
  const pts = pointsLots(S, lots);
  return lots.map((l) => buildLot(S, l, pts.has(l.id)));
}

/** Lot feet to the model's map, x east and y north. */
export const toMap = (lot, [u, v]) => [
  lot.o[0] + lot.U[0] * u + lot.V[0] * v,
  lot.o[1] + lot.U[1] * u + lot.V[1] * v,
];

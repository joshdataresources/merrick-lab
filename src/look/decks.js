// Pure: what goes around the levels of parking: brick, wood fins, plants or metal panels. All of it stays inside the outline,
// under the top and off the ground level, where the cars go in. The settings are in facade.js, and scene/decks.js draws it.
import { ringArea } from '../layout/clip.js';
import { FACADES, rimOf, STYLES, wallsAround } from './facade.js';

const { slab: SLAB, curb: GROUND } = STYLES.common.deck,
  CURB = 0.4, // ft. The stone edge under a level that has no slab of its own below it
  CORNER = 0.2; // radians. A brick post stands where the outline turns more than this

/** The outlines with the parking on their left, so every wall runs the same way round. */
const rings = (poly) => poly.map((r, h) => (ringArea(r) > 0 === (h === 0) ? r : [...r].reverse()));
/** Every straight wall, with things so many ft apart along it. lo and hi: where something so deep has room between the corners. */
function walls(poly, bay, wide, deep, pair = 1) {
  return rings(poly).map((ring) => {
    const list = wallsAround(ring, { bay, window: { w: wide, frame: 0, pair } }),
      keep = (t) => (t > 0 ? deep * Math.tan(Math.min(t, 3) / 2) : 0);
    return list.map((w, k) => ({ ...w, before: list[(k + list.length - 1) % list.length], lo: keep(w.turn), hi: w.l - keep(list[(k + 1) % list.length].turn) }));
  });
}
const block = (w, s0, s1, d0, d1) => [w.at(s0, d0), w.at(s1, d0), w.at(s1, d1), w.at(s0, d1)];

/** One post around the corner where a wall starts, d ft deep, or nothing on a wall that is too short for one. */
function cornerPost(w, wide, d) {
  const p = w.before,
    keep = Math.max(wide, w.turn > 0 ? d * Math.tan(Math.min(w.turn, 3) / 2) + CURB : 0);
  if (Math.min(w.l, p.l) < 2 * keep) return null;
  const c = w.at(0, 0),
    [m, n] = [p.at(p.l, 1), w.at(0, 1)].map((q) => [q[0] - c[0], q[1] - c[1]]),
    k = d / Math.max(0.3, 1 + m[0] * n[0] + m[1] * n[1]);
  return [p.at(p.l - keep, 0), c, w.at(keep, 0), w.at(keep, d), [c[0] + (m[0] + n[0]) * k, c[1] + (m[1] + n[1]) * k], p.at(p.l - keep, d)];
}

/** The lines where a level ends or starts, from the lowest up: { y, foot }. foot: a level starts there and nothing of the parking is under it. */
const linesOf = (floors, street) => [...(street ? [] : [{ y: floors[0].y0, foot: true }]), ...floors.map((f) => ({ y: f.y1 }))];

const MAKE = {
  brick({ poly, floors, street, coarse, top, out }) {
    const { deep, bay, pier, back, cap, rail } = FACADES.brick,
      low = floors[0].y0 + (!street ? CURB : coarse ? 0 : GROUND), // on the curb
      post = (ring) => ring && out.boxes.push({ name: 'deckbrick', ring, y0: low, y1: top - cap }),
      d = deep + 0.1; // a hair deeper than the brick between them
    for (const list of walls(poly, bay, pier, d))
      for (const w of list) {
        if (list.length > 1 && Math.abs(w.turn) > CORNER) post(cornerPost(w, pier, d));
        for (let i = 1; i < w.count; i++) post(block(w, i * w.ft - pier / 2, i * w.ft + pier / 2, 0, d));
      }
    for (const { y1 } of floors) {
      for (const ring of rimOf(poly, deep, back)) out.boxes.push({ name: 'deckbrick', ring, y0: y1 - SLAB, y1: y1 - cap });
      // the top one goes over the posts too
      for (const ring of rimOf(poly, deep, y1 === top ? 0 : 0.1)) out.boxes.push({ name: 'deckstone', ring, y0: y1 - cap, y1 });
    }
    if (coarse) return;
    const bar = rimOf(poly, 0.9 + rail.thick, 0.9);
    for (const { y0 } of street ? floors.slice(1) : floors)
      for (let k = 1; k <= rail.count; k++) for (const ring of bar) out.boxes.push({ name: 'deckrail', ring, y0: y0 + k * rail.every - rail.thick / 2, y1: y0 + k * rail.every + rail.thick / 2 });
  },

  fins({ poly, lines, coarse, top, out }) {
    const { bay, wide, out: deep, under, over, group } = FACADES.fins,
      list = walls(poly, bay, wide, deep).flat(),
      bar = rimOf(poly, deep + 0.4, deep + 0.05);
    lines.forEach(({ y, foot }, q) => {
      const [y0, y1] = [foot ? y + CURB : y - SLAB - under, Math.min(top, y + over)];
      for (const w of list) {
        const fits = (s) => s - wide / 2 >= w.lo && s + wide / 2 <= w.hi;
        for (let g = 0; g * group < w.count; g++) {
          // groups take turns: half as many, darker, a little further in, or plain. Another one is over it on the next level
          const turn = (g * 5 + q * 3) % 4,
            d = turn === 2 ? deep / 2 : 0,
            name = turn === 1 ? 'deckfin-b' : 'deckfin',
            at = Array.from({ length: Math.min(group, w.count - g * group) }, (_, i) => (g * group + i + 0.5) * w.ft).filter((s, i) => fits(s) && !(turn === 0 && i % 2));
          if (!at.length) continue;
          // where a level only shows its slab they all stand in one line
          if (coarse) out.boxes.push({ name, ring: block(w, at[0] - wide / 2, at[at.length - 1] + wide / 2, d, d + deep / 2), y0, y1 });
          else for (const s of at) out.boxes.push({ name, ring: block(w, s - wide / 2, s + wide / 2, d, d + (d ? deep / 2 : deep)), y0, y1 });
        }
      }
      for (const ring of bar) out.boxes.push({ name: 'deckrail', ring, y0: y0 + 0.3, y1: y0 + 0.7 });
    });
  },

  plants({ poly, lines, floors, coarse, top, out }) {
    const { deep, bay, box, over, skip, cables, leaves } = FACADES.plants,
      front = 0.6, // how far the planters are behind the outline
      list = walls(poly, bay, 3, deep).flat();
    lines.forEach(({ y, foot }, q) => {
      const next = floors.find((f) => f.y0 >= y - 0.01), // the level that the plants are in front of
        low = foot ? y + CURB : y - SLAB,
        high = Math.min(top, y + box);
      for (const w of list)
        for (let i = 0; i < w.count; i++) {
          const [s0, s1] = [Math.max(w.lo, i * w.ft) + 0.1, Math.min(w.hi, (i + 1) * w.ft) - 0.1];
          if (s1 - s0 < 1) continue;
          // the first one goes on to the front of the one around the corner, so there is no gap
          out.boxes.push({ name: 'deckplanter', ring: block(w, i || w.turn <= CORNER ? s0 : (w.lo * front) / deep, s1, front, deep), y0: low, y1: high });
          if (coarse) continue;
          // over the top level they only hang down
          if (!next) out.vines.push({ at: w.at, ring: block(w, s0, s1, 0.3, 0.5), s0, s1, d0: 0.3, d1: 0.5, y0: y - SLAB - 0.8, y1: high - 0.9, n: Math.round((s1 - s0) * 1.4), hang: true });
          else if ((i + q) % skip !== skip - 1) {
            const up = next.y1 - SLAB;
            for (let k = 0; k < cables; k++) {
              const s = s0 + 0.5 + (k * (s1 - s0 - 1)) / (cables - 1);
              out.boxes.push({ name: 'deckrail', ring: block(w, s - 0.05, s + 0.05, 0.8, 0.9), y0: high, y1: up });
            }
            out.vines.push({ at: w.at, ring: block(w, s0, s1, 0.35, 1.2), s0, s1, d0: 0.35, d1: 1.2, y0: low + 1.4, y1: Math.min(up, y + over), n: Math.round((s1 - s0) * leaves) });
          }
        }
    });
  },

  panels({ poly, lines, top, out }) {
    const { bay, fold, gap, under, over } = FACADES.panels,
      list = walls(poly, bay, 3, 0, 2).flat(); // two by two, so each wall starts and ends at the outline
    for (const { y, foot } of lines) {
      const [y0, y1] = [foot ? y + CURB : y - SLAB - under, Math.min(top, y + over)];
      for (const w of list) for (let i = 0; i < w.count; i++) out.panels.push({ ring: [w.at(i * w.ft + gap, i % 2 ? fold : 0), w.at((i + 1) * w.ft - gap, i % 2 ? 0 : fold)], y0, y1 });
      for (const ring of rimOf(poly, fold + 0.15, fold + 0.02)) out.boxes.push({ name: 'deckrail', ring, y0: y0 + 0.5, y1: y0 + 0.8 });
    }
  },
};

/** Levels that stand on each other with the same outline, so one facade goes up all of them: [{ poly, floors: [{ y0, y1 }, …] }, …]. */
export function runsOf(layers) {
  const out = [];
  for (const { y0, y1, polys } of [...layers].sort((a, b) => a.y0 - b.y0))
    for (const poly of polys) {
      const key = JSON.stringify(poly),
        run = out.find((r) => r.key === key && Math.abs(r.floors[r.floors.length - 1].y1 - y0) < 0.01);
      if (run) run.floors.push({ y0, y1 });
      else out.push({ key, poly, floors: [{ y0, y1 }] });
    }
  return out.map(({ poly, floors }) => ({ poly, floors }));
}

/**
 * The facade of some levels with one outline: { boxes: [{ name, ring, y0, y1 }], panels, vines }. floors: [{ y0, y1 }, …] from the
 * lowest up. street: the lowest one is on the ground, and stays open. coarse: only the big parts, for a line drawing. panels are
 * folded sheets from one point to another, and vines are the places for so many leaves. Names are the ones in palette.js.
 */
export function dressing(poly, floors, kind, { street = true, coarse = false } = {}) {
  const out = { boxes: [], panels: [], vines: [] },
    top = floors[floors.length - 1].y1;
  if (!street) for (const ring of rimOf(poly, FACADES[kind].deep)) out.boxes.push({ name: 'deckstone', ring, y0: floors[0].y0, y1: floors[0].y0 + CURB });
  MAKE[kind]({ poly, floors, lines: linesOf(floors, street), street, coarse, top, out });
  return out;
}

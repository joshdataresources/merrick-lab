// Pure: what goes around the levels of parking: brick, wood fins, plants, metal panels, or the wall of a building with slats in
// wide openings. There is one opening for cars on the ground. All of it stays inside the outline, and under the top other than
// the wall around the cars on a roof. The settings are in facade.js, and scene/decks.js draws it.
import { minus, overlap, ringArea } from '../layout/clip.js';
import { inside } from '../layout/edits.js';
import { GATE } from '../layout/gate.js';
import { BLADES, bladesIn, columnsOf, FACADES, rimOf, shopStyle, SLAT, SLAT_SIZE, SLAT_STUFF, SLATS, STYLES, wallsAround } from './facade.js';

const { slab: SLAB, base: BASE, thick: THICK, curb: GROUND } = STYLES.common.deck,
  CURB = 0.4, // ft. The stone edge under a level that has no slab of its own below it
  CORNER = 0.2, // radians. A post stands where the outline turns more than this
  DARK = { deep: 26, thick: 0.4, floor: 0.84 }; // the dark behind the opening: how far in it goes, and its floor, level with the sidewalk

/** Ft. The beam of the frame, over the opening. */
export const HEAD = 1.2;

/** The outlines with the parking on their left, so every wall runs the same way round. */
const rings = (poly) => poly.map((r, h) => (ringArea(r) > 0 === (h === 0) ? r : [...r].reverse()));
/** Every straight wall, with things so many ft apart along it. */
function walls(poly, bay, wide, pair = 1) {
  return rings(poly).flatMap((ring) => {
    const list = wallsAround(ring, { bay, window: { w: wide, frame: 0, pair } });
    list.forEach((w, k) => Object.assign(w, { before: list[(k + list.length - 1) % list.length], after: list[(k + 1) % list.length], alone: list.length < 2 }));
    return list;
  });
}
const block = (w, s0, s1, d0, d1) => [w.at(s0, d0), w.at(s1, d0), w.at(s1, d1), w.at(s0, d1)];

/** How wide a post around the corner where a wall starts is, d ft deep. 0 where there is none. */
function postAt(w, wide, d) {
  if (w.alone || Math.abs(w.turn) <= CORNER) return 0;
  const keep = Math.max(wide, w.turn > 0 ? d * Math.tan(Math.min(w.turn, 3) / 2) + CURB : 0);
  return Math.min(w.l, w.before.l) < 2 * keep ? 0 : keep;
}
/** Its outline, or nothing on a wall that is too short for one. */
function cornerPost(w, wide, d) {
  const p = w.before,
    keep = postAt(w, wide, d);
  if (!keep) return null;
  const c = w.at(0, 0),
    [m, n] = [p.at(p.l, 1), w.at(0, 1)].map((q) => [q[0] - c[0], q[1] - c[1]]),
    k = d / Math.max(0.3, 1 + m[0] * n[0] + m[1] * n[1]);
  return [p.at(p.l - keep, 0), c, w.at(keep, 0), w.at(keep, d), [c[0] + (m[0] + n[0]) * k, c[1] + (m[1] + n[1]) * k], p.at(p.l - keep, d)];
}

/** Where a point is, seen from an opening: ft along it, and ft into the parking. */
const from = ({ line: [p, q], n }) => {
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]),
    u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
  return { l, of: ([x, y]) => [(x - p[0]) * u[0] + (y - p[1]) * u[1], -(x - p[0]) * n[0] - (y - p[1]) * n[1]], at: (s, d) => [p[0] + u[0] * s - n[0] * d, p[1] + u[1] * s - n[1] * d] };
};
/** Whether something along the wall is in front of an opening, or so many ft beside it. */
function blocks(ring, gate, more) {
  if (!gate) return false;
  const { l, of } = from(gate),
    at = ring.map(of);
  return at.every(([, d]) => d > -1 && d < 5) && Math.min(...at.map((c) => c[0])) < l + more && Math.max(...at.map((c) => c[0])) > -more;
}
/** What is left of something that runs along the wall, as [outer, outer, inner, inner], beside an opening and so many ft away from it. */
export function beside(ring, gate, more) {
  if (!blocks(ring, gate, more)) return [ring];
  const { l, of } = from(gate),
    [o1, o2, i2, i1] = ring,
    // the points at u, or the end of the piece where it does not get there
    part = (lo, hi) => {
      const cut = (a, b) => {
        const [ua, ub] = [of(a)[0], of(b)[0]],
          t = [lo, hi].map((u) => Math.max(0, Math.min(1, (u - ua) / (ub - ua || 1e-9)))).sort((x, y) => x - y);
        return t.map((k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
      };
      const [a, b] = cut(o1, o2),
        [d, c] = cut(i1, i2);
      return Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - d[0], c[1] - d[1]) > 0.1 ? [[a, b, c, d]] : [];
    };
  return [...part(-1e5, -more), ...part(l + more, 1e5)];
}

/** Collects the parts. What is in the way of the opening is cut, and nothing goes up on a roof where a building stands. */
function maker(o) {
  const { gate, open, top, built, out } = o,
    free = (ring) => (built.length && built.some((b) => overlap([b], [[ring]]) > 0.01) ? minus([[ring]], built, true).map(([r]) => r) : [ring]);
  return {
    box(name, ring, y0, y1) {
      if (y1 - y0 < 0.01) return;
      if (y1 > top + 0.01) {
        for (const r of free(ring)) out.boxes.push({ name, ring: r, y0: Math.max(y0, top), y1 });
        if (y0 > top - 0.01) return;
        y1 = top;
      }
      if (y0 > open - 0.01 || !blocks(ring, gate, GATE.jamb)) return out.boxes.push({ name, ring, y0, y1 });
      if (ring.length === 4) for (const r of beside(ring, gate, GATE.jamb / 2)) out.boxes.push({ name, ring: r, y0, y1: Math.min(open, y1) });
      if (y1 > open) out.boxes.push({ name, ring, y0: Math.max(y0, ring.length === 4 ? open : open + HEAD), y1 });
    },
    /** Blades one over the other between two heights, from so far in. A line drawing has one closed band. */
    screen(name, poly, d, y0, y1) {
      if (o.coarse) return rimOf(poly, d + BLADES.deep, d).forEach((r) => this.box(name, r, y0, y1));
      const { n, every } = bladesIn(y1 - y0),
        rim = rimOf(poly, d + BLADES.deep, d).flatMap((r) => (y0 < open ? beside(r, gate, GATE.jamb / 2) : [r]));
      for (let k = 0; k < n; k++) for (const ring of rim) out.blades.push({ name, ring, y0: y0 + k * every, rise: every + BLADES.over, thick: BLADES.thick });
    },
  };
}

/** The solid wall around each level, and around the cars on the roof: y is the floor it stands on. */
const basesOf = ({ floors, top, roof }) => [...floors.map((f) => f.y0), ...(roof ? [top] : [])];

/** A part of a wall, from s0 to s1 along it and from y0 to y1, with lines across it that are turned so many degrees. lo, hi: where they start and end, in ft up from the line through the start of the wall. */
function strips(w, s0, s1, y0, y1, turn) {
  const a = (turn * Math.PI) / 180,
    m = [-Math.sin(a), Math.cos(a)], // from one slat to the next, along the wall and up
    corners = [[s0, y0], [s1, y0], [s1, y1], [s0, y1]],
    at = corners.map(([s, y]) => s * m[0] + y * m[1]),
    [p, q] = [w.at((s0 + s1) / 2, 0), w.at((s0 + s1) / 2 + 0.01, 0)],
    l = Math.hypot(q[0] - p[0], q[1] - p[1]),
    u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l],
    // the side that shows of what goes so much up across the lines, and out of the wall
    side = (up, front) => {
      const n = [m[0] * up * u[0] + front * u[1], m[0] * up * u[1] - front * u[0], m[1] * up],
        k = Math.hypot(...n);
      return n.map((v) => v / k);
    };
  return {
    lo: Math.min(...at),
    hi: Math.max(...at),
    /** The piece between two lines, c0 and c1, that is d0 deep at the one and d1 at the other, or nothing where that is outside. */
    piece(c0, d0, c1, d1, [up, front]) {
      let ring = corners;
      for (const [c, sign] of [[Math.min(c0, c1), 1], [Math.max(c0, c1), -1]]) {
        const off = ([s, y]) => (s * m[0] + y * m[1] - c) * sign;
        ring = ring.flatMap((a_, i) => {
          const b = ring[(i + 1) % ring.length],
            [e, f] = [off(a_), off(b)],
            cut = e >= 0 !== f >= 0 ? [[0, 1].map((k) => a_[k] + ((b[k] - a_[k]) * e) / (e - f))] : [];
          return e >= 0 ? [a_, ...cut] : cut;
        });
      }
      return ring.length < 3 ? [] : [{ name: 'deckslat', pts: ring.map(([s, y]) => [...w.at(s, d0 + ((d1 - d0) * (s * m[0] + y * m[1] - c0)) / (c1 - c0 || 1)), y]), n: side(up, front) }];
    },
    /** What goes straight in along one line, from d0 to d1 deep, seen from above it (up is 1) or from under it (-1). */
    edge(c, d0, d1, up) {
      const ends = corners.flatMap(([s, y], i) => {
        const [t, z] = corners[(i + 1) % 4],
          [e, f] = [s * m[0] + y * m[1] - c, t * m[0] + z * m[1] - c];
        return e >= 0 !== f >= 0 ? [[s + ((t - s) * e) / (e - f), y + ((z - y) * e) / (e - f)]] : [];
      });
      return ends.length < 2 ? [] : [{ name: 'deckslat', pts: [[0, d0], [1, d0], [1, d1], [0, d1]].map(([k, d]) => [...w.at(ends[k][0], d), ends[k][1]]), n: side(up, 0) }];
    },
  };
}
/**
 * The slats in an opening of a wall, from s0 to s1 along it and from y0 to y1, as flat pieces: [{ name, pts: [[x, y, height], …], n }].
 * Each slat goes in and across by one step to its middle, and then back again. n is the side of the piece that shows.
 */
function slatsIn(w, s0, s1, y0, y1, turn, name) {
  const { set, slat } = FACADES.match,
    { lo, hi, piece: of } = strips(w, s0, s1, y0, y1, turn),
    count = Math.max(1, Math.round((hi - lo) / slat.every)),
    step = (hi - lo) / count, // so whole ones fill it
    half = slat.deep / 2,
    out = [],
    piece = (c0, d0, c1, d1, n) => out.push(...of(c0, set + d0, c1, set + d1, n));
  for (let i = 0; i < count; i++) {
    const c = lo + i * step,
      t = slat.thick,
      far = step - t;
    piece(c, 0, c + t, 0, [0, 1]); // its edge
    piece(c + t, 0, c + step, half, [half, far]); // on top, and under it, on the way in
    piece(c, 0, c + far, half, [-half, -far]);
    piece(c, slat.deep, c + far, half, [-half, far]); // under it on the way back. Nobody sees the top of that
  }
  return name === 'deckslat' ? out : out.map((p) => ({ ...p, name }));
}

/**
 * Flat boards on a part of a wall, as wide and as far apart as they were picked, in inches, d ft in. whole: the [s0, s1, y0, y1] that
 * this is a part of, so they go on from one part to the next. Whole ones stand in the middle of it, with what is left over at both ends.
 */
function boardsIn(w, [s0, s1, y0, y1], turn, { wide, gap }, d, { whole = [s0, s1, y0, y1], name = 'deckslat' } = {}) {
  const all = strips(w, ...whole, turn),
    { lo, hi, piece, edge } = strips(w, s0, s1, y0, y1, turn),
    [a, step, thick] = [wide / 12, (wide + gap) / 12, FACADES.slats.board],
    count = Math.max(1, Math.floor((all.hi - all.lo + gap / 12) / step + 0.001)),
    first = all.lo + (all.hi - all.lo - count * step + gap / 12) / 2,
    out = [];
  for (let k = Math.max(0, Math.floor((lo - first - a) / step)); k < count && first + k * step < hi; k++) {
    const c = first + k * step;
    out.push(...piece(c, d, c + a, d, [0, 1]), ...piece(c, d + thick, c + a, d + thick, [0, -1]), ...edge(c, d, d + thick, -1), ...edge(c + a, d, d + thick, 1));
  }
  return out.map((p) => ({ ...p, name }));
}

/** The rows of slats when a part of each floor shows between them: [[from, to], …]. What shows is in the middle of each slab, and on the last one at the top when nothing goes on over it. */
function rowsOf({ floors, low, top, end, show }) {
  const out = [];
  let from = low;
  for (const { y1 } of floors) {
    const to = y1 === top && end === top ? y1 - show : y1 - (SLAB + show) / 2;
    if (to - from > 0.3) out.push([from, to]);
    from = to + show;
  }
  return end - from > 0.3 ? [...out, [from, end]] : out;
}

const MAKE = {
  slats(o) {
    const { poly, low, top, end, coarse, roof, gate, open, built, put, out, size, show } = o,
      { deep, board, band, back, post, bay } = FACADES.slats,
      { turn } = SLATS[o.slats],
      name = SLAT_STUFF[o.of ?? 'wood'].surface,
      rows = show ? rowsOf(o) : [[low, end]];
    for (const y of basesOf(o)) for (const ring of rimOf(poly, deep, back)) put.box('deckrail', ring, Math.max(low, y), y + BASE);
    if (show) for (const { y1 } of o.floors) for (const ring of rimOf(poly, deep, band)) put.box('deckstone', ring, y1 - SLAB, y1);
    if (coarse) return rows.forEach(([a, b]) => rimOf(poly, board).forEach((ring) => put.box(name, ring, a, Math.min(b, top))));
    for (const w of walls(poly, bay, bay)) {
      const corner = cornerPost(w, post, back),
        [lo, hi] = [postAt(w, post, back), w.l - postAt(w.after, post, back)],
        // each row has whole slats of its own
        fill = (s0, s1, y0, y1) => {
          for (const [a, b] of rows) {
            const [p, q] = [Math.max(a, y0), Math.min(b, y1)];
            if (s1 - s0 > 0.05 && q - p > 0.05) out.slats.push(...boardsIn(w, [s0, s1, p, q], turn, size, 0, { whole: [lo, hi, a, b], name }));
          }
        };
      if (corner) put.box('deckrail', corner, low, end);
      for (let i = 1; i < w.count; i++) put.box('deckrail', block(w, i * w.ft - 0.15, i * w.ft + 0.15, board, back), low, end);
      if (hi - lo < 0.05) continue;
      // in front of the opening there are none, up to its beam
      const over = open + HEAD;
      if (blocks(block(w, lo, hi, 0, back), gate, GATE.jamb)) {
        for (const [p, q] of spans(w, lo, hi, gate)) fill(p, q, low, over);
        fill(lo, hi, over, top);
      } else fill(lo, hi, low, top);
      // and on the roof none where a building stands
      if (roof) for (const [p, q] of clear(w, lo, hi, back, built)) fill(p, q, top, end);
    }
  },

  match(o) {
    const { poly, floors, low, top, end, roof, coarse, street, gate, open, put, out, style, size } = o,
      { deep, post, head, back, set } = FACADES.match,
      { turn } = SLATS[o.slats],
      name = SLAT_STUFF[o.of]?.surface ?? 'deckslat',
      sill = STYLES[style].window.sills && !coarse ? FACADES.match.sill : 0,
      list = walls(poly, columnsOf(style).bay, 3.5 * post),
      // the columns go from the ground, or from the wall under them, up to the beam that the floor over them stands on
      [foot, neck] = [street ? low : low + BASE, top - head],
      round = (name, d, y0, y1) => rimOf(poly, deep, d).forEach((ring) => put.box(name, ring, y0, y1));
    floors.forEach(({ y0 }, i) => {
      // under the openings, from the top of the ones below. Over another wall it is in line with it
      const flush = !i && !street;
      round('wall', flush ? 0 : back, i ? y0 - head : low, y0 + BASE - sill);
      if (sill) round('deckstone', flush ? 0 : back - 0.12, y0 + BASE - sill, y0 + BASE);
    });
    round('wall', 0, neck, roof ? end : top);
    for (const w of list) {
      const corner = cornerPost(w, post, deep);
      // around a corner in two parts, so each one goes on with the bricks of its own wall
      if (corner) for (const k of [[0, 1, 4, 5], [1, 2, 3, 4]]) put.box('wall', k.map((i) => corner[i]), foot, neck);
      if (!w.count) put.box('wall', block(w, 0, w.l, 0, deep), foot, neck);
      for (let i = 1; i < w.count; i++) put.box('wall', block(w, i * w.ft - post / 2, i * w.ft + post / 2, 0, deep), foot, neck);
    }
    for (const { y0, y1 } of floors) {
      const [a, b] = [y0 + BASE, y1 - head];
      if (coarse) round(name, set, a, b);
      else
        for (const w of list) for (let i = 0; i < w.count; i++) {
          // up to the columns, and into a corner that goes in, where the slats of both walls meet
          const [lo, hi] = [postAt(w, post, deep), postAt(w.after, post, deep)],
            into = (t) => (t < 0 ? deep * Math.tan(Math.min(-t, 2) / 2) : 0),
            s0 = i ? i * w.ft + post / 2 : lo || -into(w.turn),
            s1 = i < w.count - 1 ? (i + 1) * w.ft - post / 2 : w.l - (hi || -into(w.after.turn)),
            inWay = a < open && blocks(block(w, s0, s1, 0, deep), gate, GATE.jamb);
          for (const [p, q] of inWay ? spans(w, s0, s1, gate) : [[s0, s1]]) if (q - p > 0.05) out.slats.push(...(size ? boardsIn(w, [p, q, a, b], turn, size, set, { whole: [s0, s1, a, b], name }) : slatsIn(w, p, q, a, b, turn, name)));
          if (!inWay) continue;
          // the wall goes on over the way in
          const [[, p], [q]] = spans(w, s0, s1, gate);
          if (q > p) out.boxes.push({ name: 'wall', ring: block(w, p, q, back, deep), y0: open, y1: b });
        }
    }
  },

  brick(o) {
    const { poly, floors, low, top, end, roof, put } = o,
      { deep, bay, pier, back, cap, screen } = FACADES.brick,
      post = (ring) => ring && put.box('deckbrick', ring, low, end - cap),
      d = deep + 0.1; // a hair deeper than the brick between them
    for (const w of walls(poly, bay, pier)) {
      post(cornerPost(w, pier, d));
      for (let i = 1; i < w.count; i++) post(block(w, i * w.ft - pier / 2, i * w.ft + pier / 2, 0, d));
    }
    const band = (y0, y1, over) => {
      for (const ring of rimOf(poly, deep, back)) put.box('deckbrick', ring, y0, y1 - cap);
      // the top one goes over the posts too
      for (const ring of rimOf(poly, deep, over ? 0 : 0.1)) put.box('deckstone', ring, y1 - cap, y1);
    };
    for (const y of basesOf(o)) band(Math.max(low, y), y + BASE, y === top);
    for (const { y0, y1 } of floors) {
      band(y1 - SLAB, y1, y1 === top && !roof);
      put.screen('deckrail', poly, screen, y0 + BASE, y1 - SLAB);
    }
  },

  fins(o) {
    const { poly, floors, low, top, end, coarse, roof, put } = o,
      { deep, bay, thick, post, joint, group } = FACADES.fins,
      list = walls(poly, bay, bay);
    for (const w of list) {
      const ring = cornerPost(w, post, deep);
      if (ring) put.box('deckfin-b', ring, low, end);
    }
    for (const y of basesOf(o)) for (const ring of rimOf(poly, deep + THICK, deep)) put.box('deckbase', ring, Math.max(low, y), y + BASE);
    [...floors, ...(roof ? [{ y0: top, y1: top + BASE + joint }] : [])].forEach(({ y0, y1 }, q) => {
      const [a, b] = [q ? y0 + joint : low, Math.min(end, y1 - (end === y1 ? 0 : joint))];
      for (const w of list) {
        const [lo, hi] = [postAt(w, post, deep), w.l - postAt(w.after, post, deep)];
        for (let g = 0; g * group < w.count; g++) {
          // groups take turns with two shades, and another one is over it on the next level
          const name = (g + q) % 2 ? 'deckfin-b' : 'deckfin',
            at = Array.from({ length: Math.min(group, w.count - g * group) }, (_, i) => (g * group + i) * w.ft).filter((s) => s + w.ft > lo + 0.01 && s < hi - 0.01);
          if (!at.length) continue;
          if (coarse) put.box(name, block(w, Math.max(lo, at[0]), Math.min(hi, at[at.length - 1] + w.ft), 0, deep / 2), a, b);
          else
            for (const s of at) {
              const t = s + w.ft;
              put.box(name, [w.at(s, 0), w.at(s + thick, 0), w.at(t, deep / 2), w.at(s + thick, deep), w.at(s, deep), w.at(t - thick, deep / 2)], a, b);
            }
        }
      }
    });
  },

  plants(o) {
    const { poly, floors, low, top, coarse, roof, gate, open, put, out } = o,
      { deep, bay, box, front, screen, climb, leaves } = FACADES.plants,
      list = walls(poly, bay, 3);
    // as far out as the blades on it, or one could look in under the lowest one
    for (const y of basesOf(o)) for (const ring of rimOf(poly, deep + THICK, screen)) put.box('deckbase', ring, Math.max(low, y), y + BASE);
    for (const { y0, y1 } of floors) put.screen('deckrail', poly, screen, y0 + BASE, y1 - SLAB);
    // planters along every floor, on the ground and on the roof
    const lines = [...basesOf(o), ...(roof ? [] : [top])];
    lines.forEach((y, q) => {
      const next = floors.find((f) => f.y0 >= y - 0.01), // the level that the plants are in front of
        [a, b] = [q ? y - SLAB : low, q || low > y + GROUND ? Math.min(y + box, roof ? top + BASE : top) : low + box + 1];
      for (const ring of rimOf(poly, deep, front)) put.box('deckplanter', ring, a, b);
      if (coarse) return;
      for (const w of list)
        for (let i = 0; i < w.count; i++) {
          const [s0, s1] = [i * w.ft + 0.1, (i + 1) * w.ft - 0.1],
            ring = block(w, s0, s1, 0.1, 0.85),
            grow = (from_, to, more) => {
              if (to - from_ < 0.3) return;
              // in front of the opening nothing grows
              const parts = from_ < open + HEAD && blocks(ring, gate, GATE.jamb) ? spans(w, s0, s1, gate) : [[s0, s1]];
              for (const [p, r] of parts) if (r - p > 1.5) out.vines.push({ at: w.at, ring: block(w, p, r, 0.1, 0.85), s0: p, s1: r, d0: 0.1, d1: 0.85, y0: from_, y1: to, n: Math.round((r - p) * (to - from_) * leaves * (more.hang ? 0.5 : 1)), ...more });
            };
          if (next || y === top) {
            const up = next ? climb[(i + q) % climb.length] * (next.y1 - SLAB - y - BASE) : 0;
            if (next || roof) grow(b - 0.2, y + BASE + up, {});
          }
          if (q) grow(y - SLAB, b - 0.1, { hang: true });
        }
    });
  },

  panels(o) {
    const { poly, floors, low, top, coarse, roof, end, gate, open, put, out } = o,
      { deep, bay, fold, gap, back, slot, turn: moved } = FACADES.panels,
      sheet = (ring, y0, y1, turn, back) => {
        if (y1 > top + 0.01 && o.built.some((b) => overlap([b], [[[...ring, [ring[0][0] + 0.01, ring[0][1] + 0.01]]]]) > 0 || holds(b, ring))) return;
        out.panels.push({ ring, y0, y1, turn, back });
      };
    for (const y of basesOf(o)) for (const ring of rimOf(poly, deep + THICK, deep)) put.box('deckbase', ring, Math.max(low, y), y + BASE);
    [...floors, ...(roof ? [{ y0: top, y1: top + BASE }] : [])].forEach(({ y0, y1 }, q) => {
      const [a, b] = [q ? y0 + gap : low, Math.min(end, y1 - gap)];
      for (const w of walls(poly, bay, 3, 2)) {
        // two by two, so each wall starts and ends at the outline. A side that is too short for them is closed
        if (!w.count) put.box('deckrail', block(w, 0, w.l, 0.02, 0.2), a, b);
        for (let i = 0; i < w.count; i++)
          for (const [d, turn] of coarse ? [[0, 0]] : [[0, 0], [back, moved[Math.min(q + !o.street, 1)]]]) {
            const joint = d ? 0 : gap, // the sheet behind has no joints
              ring = [w.at(i * w.ft + joint, d + (i % 2 ? fold : 0)), w.at((i + 1) * w.ft - joint, d + (i % 2 ? 0 : fold))];
            if (q || !blocks(ring, gate, GATE.jamb)) sheet(ring, a, b, turn, d > 0);
            else {
              for (const [p, r] of beside([...ring, ring[1], ring[0]], gate, GATE.jamb / 2)) sheet([p, r], a, open + HEAD, turn, d > 0);
              // the slots go on over the frame
              sheet(ring, open + HEAD, b, turn + (open + HEAD - a) / slot.every, d > 0);
            }
          }
      }
    });
  },
};
const holds = (poly, ring) => overlap([poly], [[[[-0.1, -0.1], [0.1, -0.1], [0.1, 0.1], [-0.1, 0.1]].map(([x, y]) => [(ring[0][0] + ring[1][0]) / 2 + x, (ring[0][1] + ring[1][1]) / 2 + y])]]) > 0.001;
/** The parts of a wall from s0 to s1 where nothing stands behind it, in ft along it. */
function clear(w, s0, s1, d, built) {
  const ring = block(w, s0, s1, 0, d);
  if (!built.length || !built.some((b) => overlap([b], [[ring]]) > 0.01)) return [[s0, s1]];
  const [x, y] = ring[0],
    l = Math.hypot(ring[1][0] - x, ring[1][1] - y),
    at = ([p, q]) => s0 + (((p - x) * (ring[1][0] - x) + (q - y) * (ring[1][1] - y)) / l) * ((s1 - s0) / l);
  return minus([[ring]], built, true).map(([r]) => [Math.min(...r.map(at)), Math.max(...r.map(at))]);
}
/** The parts of a bay beside the opening, in ft along its wall. */
function spans(w, s0, s1, gate) {
  const { l, of } = from(gate),
    [a, b] = [of(w.at(s0, 0))[0], of(w.at(s1, 0))[0]],
    to = (u) => s0 + ((u - a) / (b - a)) * (s1 - s0),
    [p, q] = [to(-GATE.jamb), to(l + GATE.jamb)].sort((x, y) => x - y);
  return [[s0, Math.min(s1, p)], [Math.max(s0, q), s1]];
}

/** Whether an opening is in a wall of this outline. */
export const gateIn = (poly, { line: [p, q], n }) => inside(poly, [0, 1].map((k) => (p[k] + q[k]) / 2 - n[k]));
/** Whether a point is in the opening or in the dark behind it, so no post goes there. */
export function inGate([x, y], gate, more = 3) {
  const { l, of } = from(gate),
    [s, d] = of([x, y]);
  return s > -more && s < l + more && d > -more && d < DARK.deep + more;
}
const across = (at) => (s0, s1, d0, d1) => [at(s0, d0), at(s1, d0), at(s1, d1), at(s0, d1)];
/** How far in the dark behind an opening goes: as far as it can and still be inside. */
function depthOf(poly, gate) {
  const { l, at } = from(gate),
    ring = across(at),
    within = (k) => [-DARK.thick, l / 2, l + DARK.thick].every((s) => overlap([poly], [[ring(s - 0.05, s + 0.05, k - 0.1, k)]]) > 0.005);
  let far = DARK.deep;
  while (far > 4 && !within(far)) far -= 2;
  return far;
}
/** The ground of the opening and the dark behind it. It is lower than the rest of the ground level, so nothing else is drawn there. */
export function wayIn(poly, gate) {
  const { l, at } = from(gate);
  return [across(at)(-0.01, l + 0.01, -0.1, depthOf(poly, gate))];
}
/**
 * The frame around the opening, and the dark behind it: [{ name, ring, y0, y1 }]. open: how high the opening is. deep: how far
 * in the wall goes. set: how far the frame stands back in it, or out from it when it is
 * less than 0. lintel: how high the stone beam over it is, or 0 for a beam of the same material.
 */
export function frameOf(poly, gate, open, { name, deep, set = 0, lintel = 0 }) {
  const { l, at } = from(gate),
    J = GATE.jamb,
    ring = across(at),
    d = deep + 0.4,
    far = depthOf(poly, gate);
  return [
    // one that stands out from a wall goes over its edge by a hair
    ...[[set ? -J - 0.04 : -J, 0], [l, set ? l + J + 0.04 : l + J]].map(([a, b]) => ({ name, ring: ring(a, b, set, d), y0: 0, y1: open })),
    lintel ? { name: 'deckstone', ring: ring(-J - 0.2, l + J + 0.2, set - 0.15, deep), y0: open, y1: open + lintel } : { name, ring: ring(-J - (set ? 0.04 : 0), l + J + (set ? 0.04 : 0), set, deep), y0: open, y1: open + HEAD + (set ? 0.04 : 0) },
    ...[[-DARK.thick, -0.02], [l + 0.02, l + DARK.thick]].map(([a, b]) => ({ name: 'inside', ring: ring(a, b, d, far), y0: 0, y1: open })),
    { name: 'inside', ring: ring(-DARK.thick, l + DARK.thick, far - DARK.thick, far), y0: 0, y1: open },
    { name: 'inside', ring: ring(0, l, 0.02, far), y0: 0, y1: DARK.floor },
    { name: 'inside', ring: ring(0, l, deep, far), y0: open - 0.1, y1: open - 0.02 },
  ];
}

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
 * The facade of some levels with one outline: { boxes: [{ name, ring, y0, y1 }], blades, slats, panels, vines }. floors: [{ y0, y1 }, …]
 * from the lowest up. street: the lowest one is on the ground. gate: the opening there, from gateOf. roof: cars park on the top,
 * so a wall goes around them, other than where something stands (built). coarse: only the big parts, for a line drawing. Blades
 * are [outer, outer, inner, inner] and go up by rise from the outer edge to the inner one, slats are flat pieces, panels are
 * folded sheets from one point to another, and vines are the places for so many leaves. Names are the ones in palette.js, and
 * 'wall' for the wall of the building that it matches. style, slats: of matching parking. size: of its slats, or of a facade of slats.
 * of: what they are made of. show: how many ft of each floor show between the slats of a facade.
 */
export function dressing(poly, floors, kind, { street = true, coarse = false, roof = false, gate = null, built = [], style = 'common', slats = SLAT, size = kind === 'slats' ? SLAT_SIZE : undefined, of, show = 0 } = {}) {
  const out = { boxes: [], blades: [], slats: [], panels: [], vines: [] },
    top = floors[floors.length - 1].y1,
    // no height in a drawing goes over the one on the card
    over = roof && !coarse,
    door = street && gate && gateIn(poly, gate) ? gate : null,
    // a wall goes down to the ground, and everything else stands on a curb
    wall = kind === 'match',
    o = { poly, floors, coarse, street, gate: door, top, built, out, style, slats, size, of, show, roof: over, end: top + (over ? BASE : 0), low: floors[0].y0 + (wall ? 0 : !street ? CURB : coarse ? 0 : GROUND), open: door ? floors[0].y1 - SLAB : -1 };
  o.put = maker(o);
  if (!street && !wall) for (const ring of rimOf(poly, FACADES[kind].deep)) out.boxes.push({ name: 'deckstone', ring, y0: floors[0].y0, y1: floors[0].y0 + CURB });
  MAKE[kind](o);
  // a building has the frame of its shops there
  if (door) out.boxes.push(...frameOf(poly, door, o.open, wall ? { name: 'wall', deep: FACADES.match.deep, set: -FACADES.match.out, lintel: shopStyle(style).shop.lintel } : { name: FACADES[kind].frame, deep: FACADES[kind].deep }));
  return out;
}

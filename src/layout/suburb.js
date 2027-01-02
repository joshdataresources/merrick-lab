/* Pure: the suburb that goes on past the edge of the board. It is a picture, not a map. Every street that gets to the edge goes
   on straight, side streets fill in between them, and houses and trees of the board's own sizes stand along them. Nothing here
   stands for a real street or a real house, and nothing of it counts. */
import { dice } from '../scene/dice.js';
import { pairs } from './clip.js';

/**
 * How it fades, in ft past the edge of the board. share: how much of it is left right at the edge. It fades from one distance
 * to the other, where it is gone. On the street one stands in it, so there it only goes further out. reach: how far it is made.
 * A look, not a measurement.
 */
export const FADE = {
  map: { share: 0.62, from: 200, over: 2200 },
  above: { share: 0.7, from: 200, over: 2200 }, // the Render look
  street: { share: 1, from: 900, over: 2400 },
  reach: 2400,
};

const SEED = 4711,
  ROUNDS = 4, // times that side streets are added to the streets before
  BLOCK = { short: 262, long: [560, 720] }, // ft from one side street to the next, along and across
  STREET = { wide: 26, side: 20, long: 1900, least: 190 }, // a side street, and how far from its middle the sidewalk goes
  APART = 236, // ft between streets that run the same way
  LOT = 61, // ft along the street for each house
  LARGEST = 62, // ft. Bigger ones on the board are not single houses
  OFF = { board: 34, street: 12, house: 58 }; // ft that a house keeps from each

const dot = (a, b) => a[0] * b[0] + a[1] * b[1],
  ends = (list) => [Math.min(...list), Math.max(...list)],
  /** A point so many ft along a line, and so many to its left. */
  along = ({ a, d }, s, t = 0) => [a[0] + d[0] * s - d[1] * t, a[1] + d[1] * s + d[0] * t];

/** How much of something is gone at a point, 0 to 1: nothing on the board, all of it far out. The shaders do the same, see look/edge.js. */
export function gone([x, y], [x0, y0, x1, y1], { share, from, over } = FADE.map) {
  const off = Math.hypot(Math.max(x0 - x, x - x1, 0), Math.max(y0 - y, y - y1, 0));
  if (off === 0) return 0;
  const k = Math.max(0, Math.min(1, (off - from) / (over - from)));
  return 1 - share * (1 - k * k * (3 - 2 * k));
}

/** How far a point is from the middle of a street. */
function away(p, { a, d, l }) {
  const e = [p[0] - a[0], p[1] - a[1]],
    t = Math.max(0, Math.min(l, dot(e, d))),
    [x, y] = [e[0] - d[0] * t, e[1] - d[1] * t];
  return Math.sqrt(x * x + y * y); // it runs millions of times, and hypot is slow
}
/** How far along a street from a to a side it meets another one, or nothing. */
function meets({ a, d, l }, m) {
  const det = d[1] * m.d[0] - d[0] * m.d[1];
  if (Math.abs(det) < 0.2) return null;
  const e = [m.a[0] - a[0], m.a[1] - a[1]],
    t = (e[1] * m.d[0] - e[0] * m.d[1]) / det,
    s = (d[0] * e[1] - d[1] * e[0]) / det;
  return t > 1 && t < l && s > -1 && s < m.l + 1 ? t : null;
}

/**
 * The parts of a line beside a street that no other street covers, as [from, to] along it in ft. t: how far the line is from the
 * middle. wide(m): how far a street m covers to each side.
 */
export function openParts(s, t, streets, wide) {
  let open = [[0, s.l]];
  for (const m of streets) {
    if (m === s) continue;
    // where the line is between the two ends of the other one, and between its two sides
    const e = along(s, 0, t).map((v, k) => v - m.a[k]);
    let [lo, hi] = [-Infinity, Infinity];
    for (const [at, go, low, high] of [[dot(e, m.d), dot(s.d, m.d), 0, m.l], [m.d[0] * e[1] - m.d[1] * e[0], m.d[0] * s.d[1] - m.d[1] * s.d[0], -wide(m), wide(m)]]) {
      if (Math.abs(go) < 1e-6) {
        if (at <= low + 0.01 || at >= high - 0.01) hi = -Infinity;
        continue;
      }
      const [p, q] = ends([(low - at) / go, (high - at) / go]);
      lo = Math.max(lo, p);
      hi = Math.min(hi, q);
    }
    if (hi > lo) open = open.flatMap(([p, q]) => [[p, Math.min(q, lo)], [Math.max(p, hi), q]]).filter(([p, q]) => q - p > 0.5);
  }
  return open;
}

/**
 * design: what is in design.json. Gives, in the design's axes and in ft:
 * streets, tracks: { a: where it starts, d: the way it goes, l: how long, w: how wide, side: how far from its middle it takes ground }
 * A track also has decks: [[from, to, low, high]], where each lies beside the line and how high its underside and its top are.
 * homes: { p: its middle, d: the way its street goes, h: [wide, deep, eave, top] }
 * trees: [x, y, the ground under it, crown radius, height]
 */
export function suburb({ base, ways, houses, trees, rail }) {
  const [x0, y0, x1, y1] = base.map((v) => v / 10),
    { reach } = FADE,
    r = dice(SEED),
    onBoard = ([x, y], m = 0) => x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m,
    within = (p) => onBoard(p, reach),
    /** Ends a street where it would come back to the board, or get out of what is drawn. */
    clip = (m, off = 24) => {
      let t = 0;
      while (t < m.l && (t < 60 || !onBoard(along(m, t), off)) && within(along(m, t))) t += 20;
      m.l = t;
      return m;
    },
    streets = [],
    tracks = [];

  // the streets that get to the edge go on
  for (const [w, flat, walks] of ways) {
    const p = pairs(flat);
    for (const [a, b] of [[p[0], p[1]], [p[p.length - 1], p[p.length - 2]]]) {
      if (Math.min(Math.abs(a[0] - x0), Math.abs(a[0] - x1), Math.abs(a[1] - y0), Math.abs(a[1] - y1)) > 6) continue;
      const d = [a[0] - b[0], a[1] - b[1]],
        l = Math.hypot(...d);
      streets.push(clip({ a, d: [d[0] / l, d[1] / l], l: reach * 1.5, w, side: Math.max(...walks.filter(Boolean).map((s) => s[1])), gen: 0 }, -4));
    }
  }
  // and so do the tracks, from where the ones in the model end
  const faces = rail.map(([, f]) => [0, 1, 2].map((k) => ends(f.filter((_, i) => i % 3 === k).map((v) => v / 10)))),
    [west, east] = ends(faces.flatMap(([x]) => x));
  for (const [x, way] of [[west, -1], [east, 1]]) {
    const decks = [];
    for (const [, y, z] of faces.filter(([b]) => b.includes(x)).sort((p, q) => p[1][0] - q[1][0])) {
      const d = decks[decks.length - 1];
      if (!d || y[0] > d[1] + 1) decks.push([...y, ...z]);
      else ((d[1] = Math.max(d[1], y[1])), (d[2] = Math.min(d[2], z[0])), (d[3] = Math.max(d[3], z[1])));
    }
    const [south, north] = [decks[0][0], decks[decks.length - 1][1]],
      mid = (south + north) / 2;
    tracks.push(clip({ a: [x, mid], d: [way, 0], l: reach * 1.5, w: north - south, side: (north - south) / 2 + 20, decks: decks.map(([p, q, lo, hi]) => [p - mid, q - mid, lo, hi]) }, -4));
  }

  // side streets, one way and then the other
  for (let gen = 1; gen <= ROUNDS; gen++)
    for (const m of streets.filter((s) => s.gen === gen - 1))
      for (let s = gen === 1 ? 110 + 120 * r() : 270; s < m.l; s += gen % 2 ? BLOCK.long[0] + (BLOCK.long[1] - BLOCK.long[0]) * r() : BLOCK.short) {
        const a = along(m, s);
        if (onBoard(a, 60) || !within(a)) continue;
        for (const side of [1, -1]) {
          const d = [-m.d[1] * side, m.d[0] * side],
            others = streets.filter((n) => n !== m),
            beside = others.filter((n) => Math.abs(dot(n.d, d)) > 0.8 && away(a, n) < 2600),
            on = clip({ a, d, l: STREET.long, w: STREET.wide, side: STREET.side, gen });
          // it ends before it gets close to one that goes the same way
          for (let t = 60; t < on.l; t += 50) if (beside.some((n) => away(along(on, t), n) < APART)) on.l = t;
          const met = [...others, ...tracks].map((n) => [meets(on, n), n]).filter(([t]) => t !== null).sort((p, q) => p[0] - q[0]),
            // at the tracks, at a highway, or at the third street it comes to
            stop = met.find(([, n]) => tracks.includes(n) || n.w > 60) || met[2];
          if (stop) on.l = stop[0];
          else if (on.l < STREET.long - 20 && met.length && met[met.length - 1][0] > 200) on.l = met[met.length - 1][0];
          if (on.l > STREET.least) streets.push(on);
        }
      }

  const sizes = [],
    crowns = [];
  for (let i = 0; i < houses.length; i += 15) {
    const h = houses.slice(i, i + 15).map((v) => v / 10),
      [w, l] = [h[2] - h[0], h[3] - h[1]];
    if (w < LARGEST && l < LARGEST) sizes.push([w, l, h[4], h[14]]);
  }
  for (let i = 0; i < trees.length; i += 5) crowns.push([trees[i + 3] / 10, trees[i + 4] / 10]);

  // houses along both sides, with a tree at the street in front of some and one in the yard behind most
  const homes = [],
    grown = [],
    any = (list) => list[Math.floor(r() * list.length)],
    CELL = 80,
    cells = new Map(),
    cell = ([x, y], i = 0, j = 0) => `${Math.floor(x / CELL) + i} ${Math.floor(y / CELL) + j}`,
    alone = (p) => [-1, 0, 1].every((i) => [-1, 0, 1].every((j) => (cells.get(cell(p, i, j)) || []).every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > OFF.house))),
    lines = [...streets, ...tracks],
    free = (p, ft, but) => lines.every((n) => n === but || away(p, n) > n.side + ft);
  for (const m of streets)
    for (const side of [1, -1])
      for (let s = 40; s < m.l - 30; s += LOT) {
        const h = any(sizes),
          out = m.side + 20 + h[1] / 2 + 6 * r(),
          p = along(m, s, side * out);
        if (onBoard(p, OFF.board) || !within(p) || !alone(p) || !free(p, OFF.street + h[1] / 2, m)) continue;
        cells.set(cell(p), [...(cells.get(cell(p)) || []), p]);
        homes.push({ p, d: m.d, h });
        const front = [...along(m, s + 28, side * (m.side + 5)), 0.3, ...any(crowns)],
          yard = [...along(m, s + (r() - 0.5) * 40, side * (out + h[1] / 2 + 18)), 0.3, ...any(crowns)];
        if (r() < 0.6 && free(front, 3, m)) grown.push(front);
        if (r() < 0.8 && free(yard, 14)) grown.push(yard);
      }
  return { streets, tracks, homes, trees: grown.filter((t) => !onBoard(t, 2 + t[3])) };
}

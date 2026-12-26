/* Pure: where the streets are worn. Tires leave tracks down the lanes and oil between them, more of it where cars wait. There
   are patches where the asphalt was opened, cracks sealed with tar, covers over the drains, dirt along the curb, and the curb
   itself. ground.js draws it. In ft, in the design's own axes. All of it is a look. None of it is measured on the real streets. */
import { dice } from '../scene/dice.js';
import { along } from '../life/roads.js';

export const CURB = 0.55, // ft wide
  DIRT = 2.6; // ft from the curb that the dirt reaches

/** Every so many ft of lane, from and to. */
const EVERY = { patch: [60, 250], crack: [24, 100], cover: [120, 340] };

/** A mark along a line of places [x, y, dx, dy], half ft wide to each side. */
const ribbon = (at, half) => {
  let s = 0;
  return at.map(([x, y, dx, dy], i) => {
    if (i) s += Math.hypot(x - at[i - 1][0], y - at[i - 1][1]);
    return [x + dy * half, y - dx * half, x - dy * half, y + dx * half, s];
  });
};
/** The places along a track that a ribbon needs: more of them in a turn. */
function places(t) {
  const n = t.pts.length < 3 ? 1 : Math.max(1, Math.ceil(t.len / 6));
  return Array.from({ length: n + 1 }, (_, i) => along(t, (t.len * i) / n));
}

/**
 * roads: from roadsFrom. outlines: the asphalt, as polygons with holes. road(p), walk(p): whether a point is on the asphalt, or
 * on a sidewalk or a bike path. frame: the edge of the board, as [x0, y0, x1, y1].
 * Gives [{ kind, seed, wait, strip }]. strip: cross sections [x, y, x, y, s], from its right side to its left, s ft along it.
 * For a curb and its dirt the first side is the edge of the asphalt.
 */
export function wear(roads, outlines, { road, walk, frame }) {
  const out = [],
    add = (kind, strip, seed, more) => out.push({ kind, strip, seed, ...more }),
    onIt = (strip) => strip.every(([a, b, c, d]) => road([a, b]) && road([c, d]) && road([(a + c) / 2, (b + d) / 2]));

  roads.lanes.forEach((l) => {
    const r = dice(1000 + l.id * 7);
    add('track', ribbon(places(l), 4.6), r(), { wait: l.to.light || l.stop ? 1 : 0 });
    for (const t of l.turns) add('track', ribbon(places(t.path), 4.6), r(), { wait: 0, faint: 1 });

    /** A place off to one side of the lane, with a box around it that runs along it, or across it. */
    const box = (s, off, long, wide) => {
      const [x, y, dx, dy] = along(l, s),
        [u, v] = [x + dy * off, y - dx * off];
      return ribbon([[u - (dx * long) / 2, v - (dy * long) / 2, dx, dy], [u + (dx * long) / 2, v + (dy * long) / 2, dx, dy]], wide / 2);
    };
    const each = ([from, to], f) => {
      for (let s = r() * to; s < l.len - 12; s += from + r() * (to - from)) if (s > 12) f(s);
    };
    each(EVERY.patch, (s) => {
      // most of them are small. Some are a trench from one side of the lane to the other
      const trench = r() < 0.3,
        strip = trench ? box(s, 0, 2.6 + 1.2 * r(), 11) : box(s, (r() - 0.5) * 5, 5 + 13 * r(), 3.4 + 4 * r());
      if (onIt(strip)) add('patch', strip, r());
    });
    each(EVERY.crack, (s) => {
      // along the seam between two lanes, or across one
      const [x, y, dx, dy] = along(l, s),
        long = 14 + 40 * r(),
        strip = r() < 0.55 ? box(Math.min(l.len - long / 2, Math.max(long / 2, s)), r() < 0.7 ? -5.4 : 4.4, long, 2.4) : ribbon([[x + dy * 5.4, y - dx * 5.4, -dy, dx], [x - dy * 5.4, y + dx * 5.4, -dy, dx]], 1.2);
      if (onIt(strip)) add('crack', strip, r());
    });
    if (l.i === 0) each(EVERY.cover, (s) => {
      const strip = box(s, (r() - 0.5) * 2.4, 2.6, 2.6);
      if (onIt(strip)) add('cover', strip, r());
    });
  });

  // ---- The curb, and the dirt that gathers at it
  const inFrame = ([x, y]) => x > frame[0] + 1 && y > frame[1] + 1 && x < frame[2] - 1 && y < frame[3] - 1;
  outlines.forEach((rings, p) =>
    rings.forEach((ring, q) => {
      const pts = ring.filter(([x, y], i) => Math.hypot(x - ring[(i + 1) % ring.length][0], y - ring[(i + 1) % ring.length][1]) > 0.05),
        n = pts.length;
      if (n < 3) return;
      const next = (i) => pts[(i + 1) % n],
        norm = pts.map((a, i) => {
          const b = next(i),
            l = Math.hypot(b[0] - a[0], b[1] - a[1]);
          return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, l];
        }),
        // which side of the outline the asphalt is on, seen from its longest side
        k = norm.reduce((m, v, i) => (v[2] > norm[m][2] ? i : m), 0),
        mid = (i, o) => [0, 1].map((c) => (pts[i][c] + next(i)[c]) / 2 + norm[i][c] * o),
        side = road(mid(k, 0.3)) ? 1 : -1,
        // at a corner both sides meet halfway, and a sharp one does not run far out
        corner = (i) => {
          const [a, b] = [norm[(i + n - 1) % n], norm[i]],
            [x, y] = [a[0] + b[0], a[1] + b[1]],
            l2 = x * x + y * y;
          return l2 < 0.6 ? [b[0], b[1]] : [(2 * x) / l2, (2 * y) / l2];
        },
        at = (i, o) => {
          const j = i % n,
            c = corner(j);
          return [pts[j][0], pts[j][1], pts[j][0] + c[0] * o, pts[j][1] + c[1] * o];
        };
      let s = 0;
      for (let i = 0; i < n; i++) {
        const l = norm[i][2],
          strip = (o) => [[...at(i, o), s], [...at(i + 1, o), s + l]],
          seed = ((p * 7 + q * 3) % 10) / 10;
        if (inFrame(mid(i, 0))) {
          if (road(mid(i, side * 0.3))) add('gutter', strip(side * DIRT), seed);
          if (walk(mid(i, -side * 0.3)) && !road(mid(i, -side * 0.3))) add('curb', strip(-side * CURB), seed);
        }
        s += l;
      }
    }),
  );
  return out;
}

const PIT = [0.3, 2.7], // ft from a tree in a sidewalk to each side of its soil, the least and the most
  ACROSS = 2, // ft it is wide at least
  EDGE = 0.15, // ft of sidewalk that stay beside it
  MULCH = 0.17; // on grass, for each ft of its crown

/**
 * What is around the foot of a tree: soil in a sidewalk, as much as there is room for, along the streets, or a ring of mulch on
 * grass. trees: [[x, y, height of the ground, crown radius], …]. paved(p): whether a point is on a sidewalk or a plaza.
 * street(p): on asphalt, where there is neither. Gives marks as in wear(), with the height of the ground.
 */
export function feet(trees, { paved, street }) {
  const out = [];
  for (const [x, y, h, r] of trees) {
    const seed = dice(1 + (Math.abs(Math.round(x * 31.7 + y * 57.3)) % 2000000))(),
      add = (kind, x0, y0, x1, y1) => out.push({ kind, seed, h, strip: [[x1, y0, x0, y0, 0], [x1, y1, x0, y1, y1 - y0]] });
    if (!paved([x, y])) {
      if (street([x, y])) continue;
      const a = Math.min(4.2, Math.max(1.9, r * MULCH));
      add('mulch', x - a, y - a, x + a, y + a);
      continue;
    }
    const room = (dx, dy) => {
      let o = 0;
      while (o < PIT[1] + EDGE && paved([x + dx * (o + 0.1), y + dy * (o + 0.1)])) o += 0.1;
      return o - EDGE;
    };
    let [e, w, n, s] = [room(1, 0), room(-1, 0), room(0, 1), room(0, -1)];
    // a curb that runs at an angle can still cut a corner off
    const fits = () => [[e, n], [-w, n], [-w, -s], [e, -s]].every(([a, b]) => paved([x + a, y + b]));
    for (let i = 0; i < 4 && !fits(); i++) [e, w, n, s] = [e, w, n, s].map((v) => v * 0.85);
    if (Math.min(e, w, n, s) >= PIT[0] && Math.min(e + w, n + s) >= ACROSS && fits()) add('pit', x - w, y - s, x + e, y + n);
  }
  return out;
}

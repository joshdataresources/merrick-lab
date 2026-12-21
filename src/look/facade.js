// The faces of the blocks in the Render look: every setting of the windows, the shops and the edges of parking, and where
// they go on a wall. Colors are in palette.js, the windows are drawn in skins.js, and the shops are built in scene/shops.js.

/**
 * All in ft. A look, not a measurement. One entry for each style, and every building has the common one for now.
 * Windows never change a shape: they are painted on the walls, floor by floor, so they follow whatever a floor's outline is.
 * Shops are real shapes, cut into the ground floor. They never go past its outline.
 */
export const STYLES = {
  common: {
    bay: 11, // from the middle of one window to the next. A wall stretches it a little, so its windows come out even
    window: {
      w: 5.5,
      sill: 2.7, // from the floor up to the window
      h: 6, // of the window. It stays below the next floor
      set: 0.9, // how far the glass is behind the wall
      frame: 0.28,
      panes: 2, // side by side
      blinds: 0.3, // the share of windows with a blind partly down
    },
    shop: {
      every: 3, // windows of the floor above. One shop for each so many, with one door
      pier: 2.2, // the wall between two openings, at least
      seat: 1.5, // the top of the ledge under a window, above the sidewalk. High enough to sit on
      deep: 1.5, // how deep the ledge is, and how far the glass and the doors are behind the wall
      cap: 0.3, // how thick the stone of the ledge is
      lip: 0.15, // how far the wall under it stands back
      head: 2.8, // the wall left above the openings
      lintel: 0.7, // the stone beam at the bottom of that wall
      door: 6, // the width of a door with two leaves
      tall: 7.6, // the height of a door. A bar runs through the windows at the same height
      frame: 0.22,
    },
    deck: {
      slab: 3,
      post: 3.5,
      grid: 36, // between posts
      wall: 3.5, // the low wall around a level that cars drive up to
      thick: 0.7,
    },
  },
};
/** The name of the style of a building or parking deck. */
export const styleOf = () => 'common';

const TURN = 0.04; // how much a wall can turn and still be one wall, in radians. Lots have points along straight sides

/**
 * The straight walls of an outline. Each has the numbers of its sides, their lengths, its own length l, how many windows fit
 * along it, the ft from one to the next, and how far the outline turns at its start: more than 0 where the corner sticks out.
 */
function wallsOf(ring, { bay, window: { w, frame } }) {
  const n = ring.length,
    sides = ring.map(([x, y], i) => [ring[(i + 1) % n][0] - x, ring[(i + 1) % n][1] - y]),
    turn = sides.map(([x, y], i) => {
      const [a, b] = sides[(i + n - 1) % n];
      return Math.atan2(a * y - b * x, a * x + b * y);
    }),
    corner = turn.map((t) => Math.abs(t) > TURN),
    first = Math.max(0, corner.indexOf(true)),
    out = [];
  for (let k = 0; k < n; ) {
    const wall = [];
    do wall.push((first + k++) % n);
    while (k < n && !corner[(first + k) % n]);
    const long = wall.map((i) => Math.hypot(...sides[i])),
      l = long.reduce((a, v) => a + v, 0),
      count = l < w + 4 * frame ? 0 : Math.max(1, Math.round(l / bay));
    out.push({ sides: wall, long, l, count, ft: count ? l / count : 0, turn: turn[wall[0]] });
  }
  return out;
}

/**
 * The windows along each side of an outline, as [from, to, ft]: where the side starts and ends, counted in windows, and the
 * ft from one to the next. A window stands in the middle of each whole number. A side too short for one has [0, 0, 0].
 */
export function baysOf(ring, style) {
  const out = [];
  for (const { sides, long, count, ft } of wallsOf(ring, style)) {
    let at = 0;
    sides.forEach((i, k) => (out[i] = [at, (at += count ? long[k] / ft : 0), ft]));
    // no rounding left over at the far end
    out[sides[sides.length - 1]][1] = count;
  }
  return out;
}

const LEAST = 3; // ft. Nothing narrower is worth a window
/** Whether the way from p to q crosses a side of an outline. */
const blocked = (ring, [px, py], [qx, qy]) =>
  ring.some(([x0, y0], i) => {
    const [x1, y1] = ring[(i + 1) % ring.length],
      off = (x, y, ax, ay, bx, by) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    return off(px, py, x0, y0, x1, y1) > 0 !== off(qx, qy, x0, y0, x1, y1) > 0 && off(x0, y0, px, py, qx, qy) > 0 !== off(x1, y1, px, py, qx, qy) > 0;
  });
/**
 * The shops along each wall of an outline that has the building on the left of its sides. openings: from and to in ft along
 * the wall, and whether it is a door. at(s, d): the point s ft along the wall and d ft into the building. Where a building is
 * too thin for a ledge, its wall stays closed.
 */
export function shopsOf(ring, style) {
  const n = ring.length,
    { every, pier, deep, door } = style.shop,
    walls = wallsOf(ring, style),
    // two openings at a corner would meet inside the building if they came closer to it than this
    keep = (turn) => Math.max(pier, turn > 0 ? deep * Math.tan(Math.min(turn, 3) / 2) + 0.4 : 0);
  return walls.map(({ sides, long, l, count, ft, turn }, k) => {
    const lo = keep(turn),
      hi = l - keep(walls[(k + 1) % walls.length].turn),
      shops = count < 2 ? 0 : Math.max(1, Math.round(count / every)),
      doors = new Set(Array.from({ length: shops }, (_, j) => Math.floor(((j + 0.5) * count) / shops))),
      openings = [];
    for (let i = 0; i < count; i++) {
      const mid = (i + 0.5) * ft,
        from = Math.max(lo, i * ft + pier / 2),
        to = Math.min(hi, (i + 1) * ft - pier / 2);
      if (doors.has(i) && mid - door / 2 >= from && mid + door / 2 <= to) openings.push({ from: mid - door / 2, to: mid + door / 2, door: true });
      else if (to - from > LEAST) openings.push({ from, to, door: false });
    }
    const at = (s, d) => {
      let i = 0;
      while (i < sides.length - 1 && s > long[i]) s -= long[i++];
      const [x, y] = ring[sides[i]],
        [u, v] = ring[(sides[i] + 1) % n].map((c, j) => (c - ring[sides[i]][j]) / long[i]);
      return [x + u * s - v * d, y + v * s + u * d];
    };
    return { l, ft, at, openings: openings.filter(({ from, to }) => ![from, (from + to) / 2, to].some((s) => blocked(ring, at(s, 0.01), at(s, deep + 0.3)))) };
  });
}

/** The low walls along the edges of a level: one outline for each side, thick ft deep, inside the level's own outline. */
export function rimOf(poly, thick) {
  return poly.flatMap((ring, h) => {
    const n = ring.length,
      turn = ring.reduce((a, [x, y], i) => a + x * ring[(i + 1) % n][1] - ring[(i + 1) % n][0] * y, 0),
      // which side of an edge the parking is on
      s = turn > 0 === (h === 0) ? 1 : -1,
      into = ring.map(([x, y], i) => {
        const [a, b] = ring[(i + 1) % n],
          l = Math.hypot(a - x, b - y) || 1;
        return [(-(b - y) / l) * s, ((a - x) / l) * s];
      }),
      // the corner of the inner edge, where the two sides at a point meet
      inner = ring.map(([x, y], i) => {
        const [a, b] = into[(i + n - 1) % n],
          [c, d] = into[i],
          k = thick / Math.max(0.3, 1 + a * c + b * d);
        return [x + (a + c) * k, y + (b + d) * k];
      });
    return ring.map((p, i) => [p, ring[(i + 1) % n], inner[(i + 1) % n], inner[i]]);
  });
}

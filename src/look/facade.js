// The faces of the blocks in the Render look: every setting of the windows and of the edges of parking, and where they go
// on a wall. Colors are in palette.js, and the windows are drawn in skins.js.

/**
 * All in ft. A look, not a measurement. One entry for each style, and every building has the common one for now.
 * Windows never change a shape: they are painted on the walls, floor by floor, so they follow whatever a floor's outline is.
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
 * The windows along each side of an outline, as [from, to, ft]: where the side starts and ends, counted in windows, and the
 * ft from one to the next. A window stands in the middle of each whole number. A side too short for one has [0, 0, 0].
 */
export function baysOf(ring, { bay, window: { w, frame } }) {
  const n = ring.length,
    sides = ring.map(([x, y], i) => [ring[(i + 1) % n][0] - x, ring[(i + 1) % n][1] - y]),
    long = sides.map(([x, y]) => Math.hypot(x, y)),
    // a corner is where side i turns away from the one before it
    corner = sides.map(([x, y], i) => {
      const [a, b] = sides[(i + n - 1) % n];
      return Math.abs(Math.atan2(a * y - b * x, a * x + b * y)) > TURN;
    }),
    first = Math.max(0, corner.indexOf(true)),
    out = [];
  for (let k = 0; k < n; ) {
    const wall = [];
    do wall.push((first + k++) % n);
    while (k < n && !corner[(first + k) % n]);
    const l = wall.reduce((a, i) => a + long[i], 0),
      count = l < w + 4 * frame ? 0 : Math.max(1, Math.round(l / bay)),
      ft = count ? l / count : 0;
    let at = 0;
    for (const i of wall) out[i] = [at, (at += count ? long[i] / ft : 0), ft];
    // no rounding left over at the far end
    out[wall[wall.length - 1]][1] = count;
  }
  return out;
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

/* Pure: the buildings of the town that stay: the school, the two churches, the clinic, the library and the firehouse, shaped
   and colored after the user's pictures of the real ones. Each is a list of flat parts { m, p, thin } in ft, in the design's
   axes: m names the surface, p goes around the part counterclockwise as seen from outside, and thin is a part that lies on a
   wall, such as a window, which plain massing and line drawings leave out. The outlines on the ground are the ones in the
   Blender design. How wide a window is or where a chimney stands is read off a picture, not measured. */
import { facing } from '../scene/facing.js';

/** Collects the parts of one building. */
function maker() {
  const out = [];
  let n = 0;
  const put = (m, p, thin) => void out.push(thin ? { m, p, thin: true } : { m, p }),
    /** How a window looks at night: some are lit, in a mix that is always the same. */
    pane = () => ((n = (n * 5 + 7) % 16), n < 5 ? 'civic-lit' : 'civic-pane');

  /** A wall from a to b with its outside on the right. Gives a place on it: s ft along, z ft up, and o ft out from it. */
  const wall = (a, b) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const at = (s, z, o = 0) => [a[0] + u[0] * s + u[1] * o, a[1] + u[1] * s - u[0] * o, z];
    return { l, at };
  };
  /** A flat piece on a wall, from s0 to s1 and z0 to z1, o ft in front of it. */
  const on = (w, m, s0, s1, z0, z1, o = 0.15, thin = true) => put(m, [w.at(s0, z0, o), w.at(s1, z0, o), w.at(s1, z1, o), w.at(s0, z1, o)], thin);
  /** The sides of an outline that goes counterclockwise, from z0 to z1, and its top when it has one. The top is one flat part, so the outline is convex. */
  const prism = (m, ring, z0, z1, { top = m, bottom, thin = false } = {}) => {
    ring.forEach((a, i) => {
      const w = wall(a, ring[(i + 1) % ring.length]);
      on(w, m, 0, w.l, z0, z1, 0, thin);
    });
    if (top) put(top, ring.map(([x, y]) => [x, y, z1]), thin);
    if (bottom) put(bottom, [...ring].reverse().map(([x, y]) => [x, y, z0]), thin);
  };
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]],
    box = (m, x0, y0, x1, y1, z0, z1, o) => prism(m, rect(x0, y0, x1, y1), z0, z1, o),
    round = (x, y, r, k = 8, turn = 0.5) => Array.from({ length: k }, (_, i) => { const a = ((i + turn) / k) * 2 * Math.PI; return [x + r * Math.cos(a), y + r * Math.sin(a)]; }), // prettier-ignore
    post = (m, x, y, r, z0, z1) => prism(m, round(x, y, r), z0, z1, { top: false });
  /** A box that stands out from a wall by d. */
  const block = (w, m, s0, s1, z0, z1, d, o) => prism(m, [w.at(s0, 0, d), w.at(s1, 0, d), w.at(s1, 0, 0), w.at(s0, 0, 0)].map((p) => p.slice(0, 2)), z0, z1, o);
  /** Sides that lean in to a point, or to a smaller outline of as many corners. */
  const lean = (m, ring, z0, to, z1) => {
    const k = ring.length;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % k];
      if (typeof to[0] === 'number') return put(m, [[...a, z0], [...b, z0], [...to, z1]]);
      put(m, [[...a, z0], [...b, z0], [...to[(i + 1) % k], z1], [...to[i], z1]]);
    });
  };

  /**
   * A window: a frame, the glass in it and the bars between its panes. s: its middle on the wall. z: its sill.
   * cols and rows of panes. sill: a ledge of that surface under it.
   */
  const window = (w, s, z, wide, high, { cols = 2, rows = 2, frame = 'civic-trim', edge = 0.45, sill, glass } = {}) => {
    const [a, b] = [s - wide / 2, s + wide / 2],
      bar = 0.22;
    on(w, frame, a - edge, b + edge, z - edge, z + high + edge, 0.15);
    // wide windows are lit part by part, as they are in different rooms
    on(w, glass || pane(), a, b, z, z + high, 0.3);
    for (let i = 1; i < cols; i++) on(w, frame, a + (wide * i) / cols - bar / 2, a + (wide * i) / cols + bar / 2, z, z + high, 0.45);
    for (let i = 1; i < rows; i++) on(w, frame, a, b, z + (high * i) / rows - bar / 2, z + (high * i) / rows + bar / 2, 0.45);
    if (sill) on(w, sill, a - 0.9, b + 0.9, z - edge - 0.6, z - edge, 0.5);
  };
  /** Doors under a row of glass. s: the middle. m: the color of the leaves, which have panes of their own when glassy. */
  const door = (w, s, z, wide, high, { m = 'civic-trim', leaves = 2, light = 0.24, frame = 'civic-trim', glassy } = {}) => {
    const a = s - wide / 2,
      top = z + high * (1 - light),
      each = wide / leaves;
    on(w, frame, a - 0.5, a + wide + 0.5, z, z + high + 0.5, 0.15);
    if (light) on(w, pane(), a, a + wide, top + 0.25, z + high, 0.3);
    for (let i = 0; i < leaves; i++) {
      on(w, m, a + i * each + 0.12, a + (i + 1) * each - 0.12, z, top - 0.1, 0.3);
      on(w, 'civic-pane', a + i * each + each * 0.24, a + (i + 1) * each - each * 0.24, z + (glassy ? 0.8 : (top - z) * 0.5), top - 0.8, 0.45);
    }
  };

  /** An outline of straight corners, d ft further in. */
  const inset = (ring, d) => {
    const k = ring.length;
    return ring.map((p, i) => {
      const [a, b] = [ring[(i + k - 1) % k], ring[(i + 1) % k]],
        n = ([x0, y0], [x1, y1]) => { const l = Math.hypot(x1 - x0, y1 - y0); return [-(y1 - y0) / l, (x1 - x0) / l]; }, // prettier-ignore
        [e, f] = [n(a, p), n(p, b)],
        c = 1 + e[0] * f[0] + e[1] * f[1];
      return [p[0] + (d * (e[0] + f[0])) / c, p[1] + (d * (e[1] + f[1])) / c];
    });
  };
  /** The low wall around a flat roof: its inside down to the roof, and a cap on it. The outside is the wall under it. */
  const parapet = (ring, roof, top, m, cap, thick = 1) => {
    const in_ = inset(ring, thick),
      out_ = inset(ring, -0.35),
      k = ring.length;
    ring.forEach((_, i) => {
      const j = (i + 1) % k,
        side = wall(in_[j], in_[i]);
      on(side, m, 0, side.l, roof, top, 0, false);
      // the cap is a hand wider than the wall
      const face = wall(out_[i], out_[j]);
      on(face, cap, 0, face.l, top - 0.7, top + 0.15, 0, false);
      put(cap, [[...out_[i], top + 0.15], [...out_[j], top + 0.15], [...in_[j], top + 0.15], [...in_[i], top + 0.15]]);
    });
  };
  /** A roof with a ridge along x or y and a wall that goes up to it at both ends. over: ft that it reaches past the walls. */
  const gable = (m, ends, [x0, y0, x1, y1], eave, top, along, over = 1.2, open = {}) => {
    const flip = along === 'y',
      q = (a, b, z) => (flip ? [b, a, z] : [a, b, z]),
      [a0, a1, b0, b1] = flip ? [y0, y1, x0, x1] : [x0, x1, y0, y1],
      mid = (b0 + b1) / 2,
      slope = (top - eave) / (mid - b0),
      low = eave - slope * over,
      [s0, s1] = [open.from ? a0 : a0 - over, open.to ? a1 : a1 + over],
      turn = (p) => (flip ? [...p].reverse() : p);
    put(m, turn([q(s0, b0 - over, low), q(s1, b0 - over, low), q(s1, mid, top), q(s0, mid, top)]));
    put(m, turn([q(s1, b1 + over, low), q(s0, b1 + over, low), q(s0, mid, top), q(s1, mid, top)]));
    if (!open.to) put(ends, turn([q(a1, b0, eave), q(a1, b1, eave), q(a1, mid, top - 0.05)]));
    if (!open.from) put(ends, turn([q(a0, b1, eave), q(a0, b0, eave), q(a0, mid, top - 0.05)]));
    // a board along the edges of the roof
    const edge = 'civic-trim';
    for (const [s, dir] of [[s0, -1], [s1, 1]]) {
      if ((s === s0 && open.from) || (s === s1 && open.to)) continue;
      for (const [b, far] of [[b0 - over, 1], [b1 + over, -1]]) {
        const p = [q(s, b, low - 0.7), q(s, mid, top - 0.7), q(s, mid, top + 0.05), q(s, b, low + 0.05)];
        put(edge, turn(dir * far > 0 ? p : [...p].reverse()));
      }
    }
    for (const b of [b0 - over, b1 + over]) {
      const p = [q(s0, b, low - 0.7), q(s1, b, low - 0.7), q(s1, b, low + 0.05), q(s0, b, low + 0.05)];
      put(edge, turn(b < mid ? p : [...p].reverse()));
    }
  };
  /** A roof that leans in on all four sides, to a ridge along its longer side. */
  const hip = (m, [x0, y0, x1, y1], eave, top, over = 1.4, less = 0) => {
    const o = rect(x0 - over, y0 - over, x1 + over, y1 + over),
      [w, d] = [x1 - x0, y1 - y0],
      half = Math.min(w, d) / 2 - less,
      [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2],
      r = w >= d ? [[x0 + half, cy], [x1 - half, cy]] : [[cx, y0 + half], [cx, y1 - half]],
      [a, b, c, e] = o.map((p) => [...p, eave]),
      [p, q] = r.map((v) => [...v, top]);
    for (const f of w >= d ? [[a, b, q, p], [b, c, q], [c, e, p, q], [e, a, p]] : [[a, b, p], [b, c, q, p], [c, e, q], [e, a, p, q]]) put(m, f);
    box('civic-trim', x0 - over, y0 - over, x1 + over, y1 + over, eave - 0.8, eave, { top: false, bottom: 'civic-trim' });
  };
  return { out, put, wall, on, prism, rect, box, round, post, block, lean, window, door, inset, parapet, gable, hip, pane };
}

/** The machines on a flat roof: [x, y, wide, deep, high]. */
const units = (k, list, z, m = 'civic-unit') => { for (const [x, y, w, d, h] of list) k.box(m, x - w / 2, y - d / 2, x + w / 2, y + d / 2, z, z + h); }; // prettier-ignore

/** Brown brick on two floors, bands of pale stone, wide groups of windows with a narrow one between them, and white flat roofs behind a stepped parapet. */
function school() {
  const k = maker(),
    [B, S] = ['civic-brown', 'civic-stone'],
    [ROOF, TOP] = [32.7, 35.4],
    // around all of it: the wing along Smith St, the long one along Merrick Ave with the hall behind it, and the other end
    ring = [[82.9, 859.6], [224.1, 859.6], [224.1, 916.6], [152.7, 916.6], [152.7, 1037.2], [247.4, 1037.2], [247.4, 1094.2], [152.7, 1094.2], [152.7, 1230], [211, 1230], [211, 1299.6], [69.7, 1299.6], [69.7, 1230], [96.8, 1230], [96.8, 916.6], [82.9, 916.6]],
    walls = ring.map((a, i) => k.wall(a, ring[(i + 1) % ring.length])),
    front = 13;
  /** One floor's row of a bay: a wide group of windows. */
  const group = (w, s, wide) => { for (const z of [4.6, 18.4]) k.window(w, s, z, wide, 8.6, { cols: Math.max(2, Math.round(wide / 3.6)), rows: 3, sill: S }); }, // prettier-ignore
    slim = (w, s) => { for (const z of [5.4, 19.2]) k.window(w, s, z, 2.4, 6.8, { cols: 1, rows: 2, sill: S }); }, // prettier-ignore
    /** Fills a stretch of wall with bays. */
    bays = (w, s0, s1, first = true) => {
      const n = Math.max(1, Math.round((s1 - s0) / 27)),
        d = (s1 - s0) / n;
      for (let i = 0; i < n; i++) {
        group(w, s0 + d * (i + 0.5), Math.min(17.5, d - 8));
        if (d > 23 && (i || first)) slim(w, s0 + d * i + 0.2 * (i ? 0 : 14));
        // the parapet steps up over the walls between the bays
        if (i) {
          const a = s0 + d * i;
          k.prism(B, [w.at(a - 4.5, 0, 0.3), w.at(a + 4.5, 0, 0.3), w.at(a + 4.5, 0, -1), w.at(a - 4.5, 0, -1)].map((p) => p.slice(0, 2)), TOP - 0.7, TOP + 1.5, { top: S });
          k.on(w, S, a - 4.6, a + 4.6, TOP + 1, TOP + 1.6, 0.45);
        }
      }
    };
  walls.forEach((w, i) => {
    k.on(w, B, 0, w.l, 0.4, TOP, 0, false);
    for (const [a, b] of [[0.4, 2.4], [15, 16.2], [29.6, 30.8]]) k.on(w, S, 0, w.l, a, b, 0.2);
  });
  // the front, with the entrance in the middle of it
  const f = walls[front],
    c = f.l / 2;
  bays(f, 0, c - 15, false);
  bays(f, c + 15, f.l, false);
  slim(f, c - 18.5);
  slim(f, c + 18.5);
  k.block(f, B, c - 14, c + 14, 0.4, 41, 1.9, { top: S });
  const e = k.wall(f.at(c - 14, 0, 1.9).slice(0, 2), f.at(c + 14, 0, 1.9).slice(0, 2));
  k.on(e, S, 0, e.l, 40, 41.2, 0.25);
  k.on(e, S, 0, e.l, 31, 32.2, 0.2);
  k.on(e, S, 0, 2.2, 0.4, 31, 0.2);
  k.on(e, S, e.l - 2.2, e.l, 0.4, 31, 0.2);
  // a stone arch around the doors
  const arch = (r, high, z, m, o) => k.put(m, [e.at(14 - r, z, o), e.at(14 + r, z, o), ...Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; return e.at(14 + r * Math.cos(a), high + r * 0.62 * Math.sin(a), o); })], true); // prettier-ignore
  arch(8.4, 9.6, 0.4, S, 0.2);
  arch(6.4, 9.2, 0.4, 'civic-dark', 0.35);
  k.door(e, 14, 0.4, 9.6, 9.4, { m: 'civic-trim', leaves: 4, light: 0.26, glassy: true });
  // the bay window over it
  k.block(e, S, 5.5, 22.5, 16.6, 19.6, 0.9);
  k.window(e, 14, 20, 15, 9.4, { cols: 5, rows: 3, edge: 0.9 });
  k.on(e, S, 9, 19, 33.6, 38.6, 0.25);
  // the ends, the sides and the back
  for (const i of [1, 2, 3, 7, 8, 9, 10, 11, 14, 15]) if (walls[i].l > 20) bays(walls[i], 2, walls[i].l - 2);
  group(walls[12], 13.5, 11);
  // the doors on Smith St
  const s = walls[0],
    d = 70.2;
  bays(s, 2, d - 11);
  bays(s, d + 11, s.l - 2);
  k.on(s, S, d - 7.4, d + 7.4, 0.4, 14.7, 0.25);
  k.door(s, d, 0.4, 10, 12, { m: 'civic-trim', leaves: 2, glassy: true });
  k.window(s, d, 18.4, 9, 8.6, { cols: 3, rows: 3, sill: S });
  k.box(S, 82.9 + d - 9, 858, 82.9 + d + 9, 859.6, 0.4, 1.2);
  // the hall
  k.window(walls[5], walls[5].l / 2, 10, 15, 16, { cols: 4, rows: 4, sill: S });
  for (const x of [17, 47.3, 77.6]) {
    k.window(walls[4], x, 8.7, 14.4, 18, { cols: 4, rows: 5, sill: S });
    k.window(walls[6], walls[6].l - x, 8.7, 14.4, 18, { cols: 4, rows: 5, sill: S });
  }
  k.door(walls[5], 6, 0.4, 5, 7.6, { m: 'civic-brown', leaves: 1, light: 0 });
  // the roofs
  for (const r of [[82.9, 859.6, 224.1, 916.6], [96.8, 916.6, 152.7, 1230], [152.7, 1037.2, 247.4, 1094.2], [69.7, 1230, 211, 1299.6]]) k.put('civic-whiteroof', k.rect(...r).map((p) => [...p, ROOF]));
  k.parapet(ring, ROOF, TOP, B, S);
  units(k, [...Array.from({ length: 13 }, (_, i) => [i % 3 === 1 ? 135 : 112, 934 + i * 22.5, i % 4 === 2 ? 7 : 3.4, i % 4 === 2 ? 5 : 3.4, i % 4 === 2 ? 4 : 2.6]), [118, 888, 12, 8, 6], [176, 880, 3.5, 3.5, 3], [200, 898, 6, 6, 4], [190, 1062, 14, 8, 6], [226, 1078, 4, 4, 3], [110, 1262, 13, 8, 6], [160, 1276, 4, 4, 3], [186, 1250, 7, 5, 4]], ROOF);
  // the wall that divides the long roof
  for (const y of [1006, 1140]) k.box('civic-whiteroof', 97.8, y - 0.5, 151.7, y + 0.5, ROOF, ROOF + 1.4);
  return k.out;
}

/** Gray panels, a curved end with white bands and dark glass between them, and a tall dark glass wall on Sunrise Hwy. */
function clinic() {
  const k = maker(),
    [P, T, G, D] = ['civic-panel', 'civic-trim', 'civic-smoke', 'civic-dark'],
    TOP = 57,
    ROOF = 53,
    curve = Array.from({ length: 11 }, (_, i) => { const t = i / 10; return [-159.9 + 1.9 * t + 6.2 * Math.sin(Math.PI * t) - 0.5 * t, -601.6 - 47.7 * t]; }), // prettier-ignore
    // counterclockwise, from the corner at the back
    back = [[-240.6, -646.6], [-183.1, -645.7], [-172.5, -662.8], [-158.6, -651.5]],
    bow = [...curve].reverse(),
    ring = [...back, ...bow, [-176, -611], [-177, -610], [-176.4, -599.6], [-241.8, -599.7]],
    sides = ring.map((a, i) => k.wall(a, ring[(i + 1) % ring.length])),
    from = back.length,
    to = from + bow.length - 1;
  sides.forEach((w, i) => {
    const bowed = i >= from && i < to,
      recess = i >= to && i < to + 2;
    k.on(w, bowed ? G : recess ? D : P, 0, w.l, 0, TOP, 0, false);
    if (bowed) {
      for (const [a, b] of [[0, 2.6], [12, 16.4], [25, 29.4], [38, 42.4], [50.5, TOP]]) k.prism(T, [w.at(-0.12, 0, 1.3), w.at(w.l + 0.12, 0, 1.3), w.at(w.l, 0, 0), w.at(0, 0, 0)].map((p) => p.slice(0, 2)), a, b, { bottom: T });
      k.on(w, D, w.l - 0.18, w.l + 0.05, 2.6, 50.5, 0.12);
    }
  });
  /** The seams between panels. */
  const seams = (w, s0, s1, z0, z1, every) => {
    for (let s = s0; s < s1 + 0.1; s += every) k.on(w, 'civic-seam', Math.max(0, s - 0.1), Math.min(w.l, s + 0.1), z0, z1, 0.12);
    for (let z = z0; z <= z1 + 0.1; z += (z1 - z0) / 6) k.on(w, 'civic-seam', s0, s1, z - 0.1, z + 0.1, 0.12);
  };
  // Sunrise Hwy: from the corner by the curve, a glass wall, then plain panels over a strip of glass
  const sun = sides[ring.length - 2],
    glass = (w, s0, s1, z0, z1, cols, rows, frame = T) => {
      k.on(w, frame, s0 - 0.3, s1 + 0.3, z0 - 0.3, z1 + 0.3, 0.14);
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++) {
          const [a, b] = [(s1 - s0) / cols, (z1 - z0) / rows];
          k.on(w, (i * 7 + j * 5) % 11 < 3 ? 'civic-smokelit' : G, s0 + a * i + 0.14, s0 + a * (i + 1) - 0.14, z0 + b * j + 0.14, z0 + b * (j + 1) - 0.14, 0.28);
        }
    };
  seams(sun, 0, sun.l, 0, TOP - 3, sun.l / 12);
  glass(sun, sun.l / 12, (sun.l * 7) / 12, 2, 40.5, 6, 6);
  glass(sun, (sun.l * 7) / 12 + 1.2, sun.l - 2, 2, 10.5, 5, 1, 'civic-dark');
  // the end by York Pl, and the back
  const west = sides[ring.length - 1],
    north = sides[0];
  seams(west, 0, west.l, 0, TOP - 3, west.l / 8);
  seams(north, 0, north.l, 0, TOP - 3, north.l / 10);
  for (const z of [5, 18, 31, 44]) {
    glass(west, 6, west.l - 6, z, z + 5.4, 6, 1, 'civic-dark');
    glass(north, 6, north.l - 6, z, z + 5.4, 8, 1, 'civic-dark');
  }
  // the roof, a step down behind its parapet
  k.put('civic-flat', [[-240.6, -646.6], [-183.1, -645.7], [-176.7, -610], [-176.4, -599.6], [-241.8, -599.7]].map((p) => [...p, ROOF]));
  k.put('civic-flat', [...back.slice(1), ...bow, [-176, -611]].map((p) => [...p, ROOF]));
  k.parapet(ring, ROOF, TOP, 'civic-flat', T, 0.9);
  k.box('civic-stone', -239, -609, -180, -601.2, ROOF, ROOF + 0.5);
  units(k, [[-196, -622, 9, 9, 4], [-210, -624, 9, 7, 4], [-184, -631, 5, 5, 3.4], [-224, -634, 14, 8, 3.6], [-229, -618, 6, 5, 3], [-170, -634, 5, 5, 3]], ROOF);
  return k.out;
}

/** White boards, a nave with a tall pale panel in its front, a taller part across the back, and a tower with a green copper cap. */
function chapel() {
  const k = maker(),
    [W, R, T] = ['civic-boards', 'civic-shingle', 'civic-trim'],
    nave = [-431, 802, -392.4, 862],
    wing = [-451, 862.4, -383.2, 917.6],
    [N, V] = [22, 28.5];
  k.box(W, ...nave, 0.3, N, { top: false });
  k.gable(R, W, nave, N, 37, 'y', 1.3, { to: true });
  // the roof of the nave runs into the part behind it
  k.box(W, ...wing, 0.3, V, { top: false });
  k.hip(R, wing, V, 40, 1.4, 5);
  const f = k.wall([-431, 802], [-392.4, 802]),
    [e, w] = [k.wall([-392.4, 802], [-392.4, 862]), k.wall([-431, 862], [-431, 802])];
  // the front: a tall panel up into the gable, with one window in it
  k.on(f, T, f.l / 2 - 5.4, f.l / 2 + 5.4, 2, 31.4, 0.15);
  k.on(f, 'civic-pale', f.l / 2 - 4.8, f.l / 2 + 4.8, 2.6, 30.8, 0.3);
  k.window(f, f.l / 2, 11, 6.4, 3.8, { cols: 3, rows: 1 });
  k.door(f, 5.6, 0.3, 3.6, 7.6, { leaves: 1, light: 0 });
  for (const s of [10, 22, 34]) k.window(e, s, 6.5, 3.4, 5.6);
  for (const s of [14, 26, 38, 50]) k.window(w, s, 6.5, 3.4, 5.6);
  // three windows side by side on both floors of the part behind
  const [b, l, r] = [k.wall([-383.2, 917.6], [-451, 917.6]), k.wall([-451, 917.6], [-451, 862.4]), k.wall([-383.2, 862.4], [-383.2, 917.6])];
  for (const [q, at] of [[b, [11, 28, 45, 60]], [l, [12, 28, 44]], [r, [14, 30, 45]]]) for (const s of at) for (const z of [4.6, 16.6]) k.window(q, s, z, 8.4, 6.8, { cols: 3, rows: 2 });
  k.window(k.wall([-451, 862.4], [-431, 862.4]), 10, 16.6, 8.4, 6.8, { cols: 3, rows: 2 });
  // the tower stands where the two meet
  const [x, y] = [-398, 856];
  k.box(W, x - 6, y - 6, x + 6, y + 6, 0.3, 44);
  k.box(T, x - 6.7, y - 6.7, x + 6.7, y + 6.7, 43.2, 44.6);
  k.prism(T, k.round(x, y, 4.4), 44.6, 53);
  k.round(x, y, 4.4).forEach((a, i, all) => { const q = k.wall(a, all[(i + 1) % 8]); k.on(q, 'civic-dark', q.l * 0.22, q.l * 0.78, 46, 51.4, 0.12); }); // prettier-ignore
  k.prism(T, k.round(x, y, 5), 53, 53.8);
  k.lean('civic-copper', k.round(x, y, 4.8), 53.8, k.round(x, y, 3.4), 57.6);
  k.lean('civic-copper', k.round(x, y, 3.4), 57.6, k.round(x, y, 0.6), 60.6);
  k.lean('civic-copper', k.round(x, y, 0.6), 60.6, [x, y], 65);
  const t = k.wall([x + 6, y - 6], [x + 6, y + 6]);
  k.window(t, 6, 24, 3, 5.6);
  k.window(k.wall([x - 6, y - 6], [x + 6, y - 6]), 6, 34, 3, 5);
  // a brick chimney
  k.box('civic-red', -446, 896, -441.6, 900.4, 28, 46, { top: 'civic-dark' });
  return k.out;
}

/** Red brick with a gray roof, a white porch on four columns, and a white steeple over the front of the nave. */
function church() {
  const k = maker(),
    [B, R, T] = ['civic-red', 'civic-shingle', 'civic-trim'],
    cx = -495,
    front = [-530, 849.6, -460, 876],
    nave = [-520, 876, -470, 918],
    rear = [-530.6, 918, -460, 956.4],
    [F, N, E] = [20, 22, 24];
  k.box(B, ...front, 0.3, F, { top: false });
  k.hip(R, front, F, 34, 1.4, -1);
  k.box(B, ...nave, 0.3, N, { top: false });
  k.gable(R, B, [nave[0], 860, nave[2], 938], N, 41, 'y', 1.4, { from: true, to: true });
  k.box(B, ...rear, 0.3, E, { top: false });
  k.hip(R, rear, E, 42, 1.4);
  // the porch: a white gable on four columns, with steps in front of it
  const P = [cx - 13.5, 835.6, cx + 13.5, 863],
    f = k.wall([front[0], front[1]], [front[2], front[1]]),
    at = cx - front[0];
  k.box('civic-paver', P[0] - 1, 834, P[2] + 1, front[1], 0.3, 1.5);
  k.gable(R, T, P, 18.4, 27, 'y', 1.1, { to: true });
  k.box(T, P[0], P[1], P[2], front[1], 16.2, 18.4, { bottom: T });
  for (const i of [0, 1, 2, 3]) {
    const x = P[0] + 1.4 + i * 8.07;
    k.post(T, x, P[1] + 1.4, 0.85, 1.5, 16.2);
    k.box(T, x - 1.2, P[1] + 0.2, x + 1.2, P[1] + 2.6, 1.5, 2.2);
    k.box(T, x - 1.2, P[1] + 0.2, x + 1.2, P[1] + 2.6, 15.5, 16.2);
  }
  k.on(k.wall([P[0], P[1]], [P[2], P[1]]), 'civic-pale', 9, 18, 20, 22.6, 0.2);
  k.door(f, at, 1.5, 8, 11.4, { leaves: 2 });
  for (const s of [at - 9.4, at + 9.4]) k.window(f, s, 4.4, 3.4, 8, { cols: 2, rows: 4 });
  for (const s of [6, f.l - 6]) k.door(f, s, 0.3, 5, 9, { leaves: 2, light: 0.2 });
  // tall windows of white bars along the nave, and on two floors behind it
  const tall = (w, list, z = 4.6, h = 11) => { for (const s of list) k.window(w, s, z, 4.6, h, { cols: 3, rows: 5, sill: 'civic-stone' }); }; // prettier-ignore
  tall(k.wall([nave[2], nave[1]], [nave[2], nave[3]]), [7, 20, 33]);
  tall(k.wall([nave[0], nave[3]], [nave[0], nave[1]]), [9, 22, 35]);
  tall(k.wall([front[2], front[1]], [front[2], front[3]]), [13]);
  tall(k.wall([front[0], front[3]], [front[0], front[1]]), [13]);
  const pairs = (w, n) => { for (let i = 0; i < n; i++) for (const z of [4.4, 14.6]) k.window(w, (w.l * (i + 0.5)) / n, z, 4, 6, { cols: 2, rows: 4, sill: 'civic-stone' }); }; // prettier-ignore
  pairs(k.wall([rear[2], rear[3]], [rear[0], rear[3]]), 6);
  pairs(k.wall([rear[2], rear[1]], [rear[2], rear[3]]), 3);
  pairs(k.wall([rear[0], rear[3]], [rear[0], rear[1]]), 3);
  // the steeple, in steps, up to the height of the one in the design
  const y = 869;
  k.box(T, cx - 7.5, y - 7.5, cx + 7.5, y + 7.5, 28, 44);
  k.box(T, cx - 8.2, y - 8.2, cx + 8.2, y + 8.2, 43.2, 44.6);
  k.box(T, cx - 5.6, y - 5.6, cx + 5.6, y + 5.6, 44.6, 53.4);
  for (const [a, b] of [[[cx - 5.6, y - 5.6], [cx + 5.6, y - 5.6]], [[cx + 5.6, y - 5.6], [cx + 5.6, y + 5.6]], [[cx + 5.6, y + 5.6], [cx - 5.6, y + 5.6]], [[cx - 5.6, y + 5.6], [cx - 5.6, y - 5.6]]]) k.on(k.wall(a, b), 'civic-pale', 3.6, 7.6, 46, 51.4, 0.15);
  k.box(T, cx - 6.3, y - 6.3, cx + 6.3, y + 6.3, 52.8, 54);
  k.lean(T, k.round(cx, y, 5), 54, k.round(cx, y, 3.1), 58.5);
  k.lean(T, k.round(cx, y, 3.1), 58.5, [cx, y], 88.7);
  k.box(B, -467, 950.6, -462.4, 955.2, 24, 50, { top: 'civic-dark' });
  return k.out;
}

const flat = (p) => Array.from({ length: p.length / 3 }, (_, i) => p.slice(i * 3, i * 3 + 3).map((v) => v / 10)),
  /** The sloped faces of the roofs as they are in the design, seen from above. */
  slopes = (faces) => faces.map(([, f]) => flat(f)).map((p) => [p, facing(p)[2]]).filter(([, z]) => Math.abs(z) > 0.25 && Math.abs(z) < 0.985).map(([p, z]) => (z > 0 ? p : [...p].reverse())); // prettier-ignore

/** Orange brown brick under pale metal roofs, a glass corner on Merrick Ave with a thin canopy, and a porch toward Narwood Ave. */
function library(faces) {
  const k = maker(),
    [B, M, T, D] = ['civic-orange', 'civic-metal', 'civic-trim', 'civic-dark'],
    // the six parts, each up to its own roof
    parts = [[55, -1004, 105, -938, 32], [70, -995, 129, -931, 29], [79, -1070, 124, -1004, 23.9], [82, -933, 130, -890, 24], [49, -938, 86, -883, 22.9], [124, -982, 167, -940, 23.5]];
  for (const p of slopes(faces)) k.put(M, p);
  for (const [x0, y0, x1, y1, z] of parts) {
    k.box(B, x0, y0, x1, y1, 0.5, z, { top: false });
    // the boards under the edge of the roof
    k.box(T, x0 - 1.3, y0 - 1.3, x1 + 1.3, y1 + 1.3, z - 0.6, z + 0.2, { top: false, bottom: T });
  }
  const south = (i) => { const [x0, y0, x1] = parts[i]; return k.wall([x0, y0], [x1, y0]); }, // prettier-ignore
    east = (i) => { const [, y0, x1, y1] = parts[i]; return k.wall([x1, y0], [x1, y1]); }, // prettier-ignore
    north = (i) => { const [x0, , x1, y1] = parts[i]; return k.wall([x1, y1], [x0, y1]); }, // prettier-ignore
    west = (i) => { const [x0, y0, , y1] = parts[i]; return k.wall([x0, y1], [x0, y0]); }, // prettier-ignore
    row = (w, at, wide = 8, z = 3.4, high = 13, cols = 3) => { for (const s of at) k.window(w, s, z, wide, high, { cols, rows: 3, frame: D, edge: 0.3, sill: 'civic-stone' }); }, // prettier-ignore
    /** A wall of dark glass between thin bars. */
    glass = (w, s0, s1, z0, z1, cols, rows) => {
      k.on(w, 'civic-seam', s0, s1, z0, z1, 0.15);
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++) {
          const [a, b] = [(s1 - s0) / cols, (z1 - z0) / rows];
          k.on(w, (i * 3 + j * 7) % 10 < 4 ? 'civic-smokelit' : 'civic-smoke', s0 + a * i + 0.16, s0 + a * (i + 1) - 0.16, z0 + b * j + 0.16, z0 + b * (j + 1) - 0.16, 0.3);
        }
    };
  // the glass corner on Merrick Ave, with a thin canopy around it on slender posts
  const w = west(0);
  glass(w, 8, 58, 0.8, 27.5, 10, 5);
  glass(south(0), 1.5, 14.5, 0.8, 27.5, 3, 5);
  k.box(T, 49.6, -1004.4, 55, -947, 11.4, 12.2, { bottom: T });
  k.box(T, 50.4, -1009, 69, -1004, 11.4, 12.2, { bottom: T });
  for (const y of [-1008, -996, -984, -972, -960, -948.4]) k.post(T, 50.6, y, 0.3, 0.6, 11.4);
  k.post(T, 67.6, -1008, 0.3, 0.6, 11.4);
  // the long wing beside it, and the reading room behind
  row(west(2), [10, 25, 40, 55]);
  row(south(2), [11.5, 33.5], 9);
  row(east(2), [12, 31, 50], 9);
  row(east(1), [8, 20], 7);
  row(south(5), [8, 27], 9);
  row(east(5), [11, 31], 9);
  row(north(5), [9.5, 27], 9);
  row(east(3), [11, 29], 9);
  // the side on Narwood Ave: a glass entrance under a gabled porch, and the glass of the room beside it
  const n = north(4);
  row(west(4), [10, 24, 40], 7);
  glass(n, 5, 32, 0.8, 15, 8, 3);
  glass(north(3), 25, 43, 0.8, 14, 6, 3);
  row(north(3), [9, 18], 6);
  k.door(n, 18.5, 0.8, 8, 9, { m: D, frame: D, leaves: 2, light: 0.2, glassy: true });
  const P = [60.5, -884, 74.5, -868.5];
  k.gable(M, T, P, 13.6, 20.4, 'y', 1.4, { from: true });
  k.box(T, P[0], P[1] + 1, P[2], P[3], 12.4, 13.6, { bottom: T });
  for (const x of [P[0] + 0.8, P[2] - 0.8]) for (const y of [P[3] - 0.8, P[3] - 7]) k.post(T, x, y, 0.55, 0.9, 12.4);
  k.box('civic-paver', P[0] - 1.5, P[1] + 1, P[2] + 1.5, P[3] + 1.5, 0.3, 0.95);
  return k.out;
}

/** Tan brick under a brown roof, with two red doors for the engines. There is no picture of this one. */
function firehouse(faces) {
  const k = maker(),
    [B, T, S] = ['civic-tan', 'civic-trim', 'civic-stone'],
    r = [-449.1, 434.2, -389.9, 529.9],
    EAVE = 28.4;
  for (const p of slopes(faces)) k.put('civic-brownroof', p);
  k.box(B, ...r, 0.4, EAVE, { top: false });
  k.box(T, r[0] - 1.5, r[1] - 1.5, r[2] + 1.5, r[3] + 1.5, EAVE - 1.4, EAVE, { top: false, bottom: T });
  const [f, e, b, w] = [[0, 1], [1, 2], [2, 3], [3, 0]].map(([i, j]) => { const q = k.rect(...r); return k.wall(q[i], q[j]); }); // prettier-ignore
  for (const q of [f, e, b, w]) for (const [z0, z1] of [[0.4, 2.2], [15.4, 16.4]]) k.on(q, S, 0, q.l, z0, z1, 0.12);
  // two doors for the engines: red panels with a row of glass
  for (const x of [-418.2, -402.4]) {
    const s = x - r[0];
    k.on(f, T, s - 6.7, s + 6.7, 0.5, 15.3, 0.2);
    k.on(f, 'civic-reddoor', s - 6, s + 6, 0.6, 14.6, 0.35);
    for (const z of [3.4, 6.2, 11.8]) k.on(f, 'civic-seam', s - 6, s + 6, z - 0.08, z + 0.08, 0.45);
    for (let i = 0; i < 4; i++) k.on(f, k.pane(), s - 5.4 + i * 2.75, s - 5.4 + i * 2.75 + 2.4, 9.2, 11.2, 0.5);
  }
  k.on(f, S, 23.9, 54, 15.5, 17.5, 0.3);
  for (const x of [-421.6, -414.1, -405.7, -398.2]) k.window(f, x - r[0], 18.7, 5, 4.8, { cols: 2, rows: 2 });
  k.window(f, -436.5 - r[0], 17.9, 3.8, 6.6, { sill: S });
  k.door(f, -436.5 - r[0], 1, 8, 11, { m: 'civic-reddoor' });
  // the porch over the door
  for (const x of [-441.6, -431.6]) k.box(T, x - 1, 427.6, x + 1, 434.2, 0.4, 13.5, { top: false });
  k.gable('civic-brownroof', T, [-443, 427.4, -430.2, 434.4], 13.9, 18.6, 'y', 0.6, { to: true });
  k.box(T, -443, 427.4, -430.2, 434.2, 13, 13.9, { bottom: T });
  k.box('civic-paver', -443.6, 426.6, -429.6, 434.2, 0.4, 1);
  for (let i = 0; i < 8; i++) for (const z of [4.7, 17.9]) for (const q of [e, w]) k.window(q, 10.9 + i * 10.67 + (q === w ? -0.2 : 0), z, 3.8, 6.6, { sill: S });
  for (const s of [14, 29, 44]) k.window(b, s, 17.9, 3.8, 6.6, { sill: S });
  for (const s of [14, 44]) k.window(b, s, 4.7, 3.8, 6.6, { sill: S });
  k.door(b, 29, 1, 7.4, 11, { m: 'civic-reddoor' });
  k.box(B, -424.1, 512.6, -420.1, 517.2, 33.7, 47, { top: 'civic-dark' });
  return k.out;
}

/** The plain building next to the churches: as it is in the design, with windows. It is not in any picture, and it can be replaced. */
function plain(faces) {
  const k = maker(),
    W = 'civic-plaster';
  for (const [, f] of faces) {
    const p = flat(f),
      z = facing(p)[2];
    if (Math.abs(z) > 0.9) {
      if (Math.min(...p.map((q) => q[2])) > 5) k.put('civic-flat', z > 0 ? p : [...p].reverse());
    } else k.put(W, p);
  }
  const r = [[-378.6, 801.4], [-212.8, 801.4], [-212.8, 909.8], [-312.4, 909.8]];
  r.forEach((a, i) => {
    const w = k.wall(a, r[(i + 1) % 4]),
      n = Math.floor((w.l - 8) / 10.5);
    for (let j = 0; j < n; j++) for (const z of [4, 15, 26]) k.window(w, (w.l * (j + 0.5)) / n, z, 4.4, 6, { cols: 2, rows: 1 });
    for (const z of [12.6, 23.6, 34.6]) k.on(w, 'civic-stone', 0, w.l, z, z + 0.8, 0.12);
    k.on(w, 'civic-stone', 0, w.l, 39.2, 40.3, 0.2);
  });
  return k.out;
}

const BUILD = { school, clinic, chapel, church, library, firehouse, plain };
/** The parts of a building by its name in the data. faces: how the design has it, as [tag, x, y, z of each corner in tenths of a foot]. */
export const landmark = (is, faces) => BUILD[is](faces);

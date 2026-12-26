/* Pure: the bodies of the people, as triangles. Each is a few smooth shells, round and tapered: a coat, a dress, legs, a head
   with hair, a bag. They have no faces and no fingers, on purpose. In ft, for someone 5.6 ft tall who stands straight and looks
   along x, with y up. gait.js moves the joints, and folk.js draws them. All of it is a look, set by eye. */
import { BODY } from './gait.js';

/** What a part is made of. The first four have a color for each person, the others are the same for all. */
export const TONE = { top: 0, bottom: 1, skin: 2, hair: 3, shoe: 4, bag: 5, shirt: 6, dark: 7 };
/** What a part hangs on. The ones with two sides are below 0 on the left. */
export const ON = { body: 0, leg: 1, foot: 2, arm: 3, cloth: 4, hand: 5 };

/** How round a body is: for the map from above, for far away on the street, and for up close. */
export const LEVELS = { map: 0, far: 1, near: 2 };
/** Collects the shells of one body. */
function maker(level) {
  const out = { position: [], normal: [], part: [], index: [] },
    fine = level === LEVELS.near,
    /** Fewer rows are enough from far away, but for the first and the last. */
    thin = (rows) => (fine || rows.length < (level ? 5 : 4) ? rows : rows.filter((_, i) => i === 0 || i === rows.length - 1 || (level ? i % 2 === 1 : i === Math.floor(rows.length / 2) || (rows.length > 8 && i % 4 === 2))));
  /**
   * A closed shell around rows of [along, x, z, rx, rz], from one end to the other. sides: how round it is, for each level. square: above 2 its
   * corners are fuller. tone and dark: a value, or a function of the row and the way it faces, 0 at the front and 1 at the back.
   * skip: leaves faces out. flat: goes along x and not up, for a shoe.
   */
  function shell(rows_, { sides, tone, on = 0, square = 2, dark = 0, skip, flat = false, open = false }) {
    const rows = thin(rows_),
      n = sides[level],
      p = [],
      N = [],
      of = (v, ...a) => (typeof v === 'function' ? v(...a) : v),
      put = (a, [x, y, z]) => a.push([x, y, z]);
    for (const [v, x, z, rx, rz] of rows)
      for (let k = 0; k < n; k++) {
        const t = ((k + 0.5) / n) * 2 * Math.PI,
          [c, s] = [Math.cos(t), Math.sin(t)],
          e = 2 / square,
          a = x + rx * Math.sign(c) * Math.abs(c) ** e,
          b = z + rz * Math.sign(s) * Math.abs(s) ** e;
        put(p, flat ? [v, a, b] : [a, v, b]);
      }
    // the ends come together in one point each
    const first = p.length,
      cap = (r, way) => {
        const [v, x, z, rx] = r,
          bulge = open ? 0 : way * Math.min(0.06, rx * 0.25);
        put(p, flat ? [v + bulge, x, z] : [x, v + bulge, z]);
      };
    cap(rows[0], Math.sign(rows[0][0] - rows[1][0]));
    cap(rows[rows.length - 1], Math.sign(rows[rows.length - 1][0] - rows[rows.length - 2][0]));
    const faces = [],
      m = rows.length;
    for (let i = 0; i < m - 1; i++)
      for (let k = 0; k < n; k++) {
        const l = (k + 1) % n,
          back = 1 - Math.abs((2 * (k + 1)) / n - 1), // of the middle of the face: 0 at the front, 1 at the back
          mid = (rows[i][0] + rows[i + 1][0]) / 2,
          right = Math.sin(((k + 1) / n) * 2 * Math.PI) > 0;
        if (skip?.(mid, back, right)) continue;
        const t = of(tone, mid, back, right);
        faces.push([i * n + k, (i + 1) * n + k, i * n + l, t], [i * n + l, (i + 1) * n + k, (i + 1) * n + l, t]);
      }
    if (!open)
      for (let k = 0; k < n; k++) {
        const l = (k + 1) % n;
        faces.push([first, k, l, of(tone, rows[0][0], 0.5, true)], [first + 1, (m - 1) * n + l, (m - 1) * n + k, of(tone, rows[m - 1][0], 0.5, true)]);
      }
    for (let i = 0; i < p.length; i++) N.push([0, 0, 0]);
    // whether the faces look out of the shell or into it depends on which way the rows go
    const turn = (rows[rows.length - 1][0] > rows[0][0]) !== flat ? 1 : -1;
    for (const f of faces) {
      if (turn < 0) [f[1], f[2]] = [f[2], f[1]];
      const [a, b, c] = f.slice(0, 3).map((i) => p[i]),
        u = b.map((v, i) => v - a[i]),
        w = c.map((v, i) => v - a[i]),
        x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      for (const i of f.slice(0, 3)) x.forEach((v, j) => (N[i][j] += v));
    }
    const seen = new Map();
    for (const [a, b, c, t] of faces)
      for (const i of [a, b, c]) {
        const key = `${i} ${t}`;
        if (!seen.has(key)) {
          seen.set(key, out.position.length / 3);
          const l = Math.hypot(...N[i]) || 1,
            r = i < first ? rows[Math.floor(i / n)][0] : i === first ? rows[0][0] : rows[m - 1][0];
          out.position.push(...p[i]);
          out.normal.push(...N[i].map((v) => v / l));
          out.part.push(t, of(on, p[i]), of(dark, r));
        }
        out.index.push(seen.get(key));
      }
  }
  /** A thin band through rows of four corners. */
  function band(rows_, tone) {
    if (!level) return;
    const rows = thin(rows_);
    const face = (...q) => {
      const u = q[1].map((v, i) => v - q[0][i]),
        w = q[2].map((v, i) => v - q[0][i]),
        x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
        l = Math.hypot(...x) || 1,
        k = out.position.length / 3;
      for (const v of q) (out.position.push(...v), out.normal.push(...x.map((n) => n / l)), out.part.push(tone, 0, 0));
      out.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < 4; k++) face(rows[i][k], rows[i][(k + 1) % 4], rows[i + 1][(k + 1) % 4], rows[i + 1][k]);
  }
  return { out, shell, band, fine };
}
const BODY_SIDES = [5, 6, 16],
  LIMB = [3, 4, 10],
  HEAD = [5, 6, 14];

/** Parts they have in common. */
function head(m, { hair = 'short', neck = 0.145 }) {
  m.shell([[4.62, -0.03, 0, neck + 0.03, neck + 0.05], [4.8, 0, 0, neck, neck], [4.98, 0.03, 0, neck, neck]], { sides: LIMB, tone: TONE.skin, dark: 0.35, open: true });
  m.shell(
    [[4.86, 0.12, 0, 0.1, 0.09], [4.92, 0.09, 0, 0.19, 0.16], [5.02, 0.055, 0, 0.265, 0.215], [5.15, 0.03, 0, 0.315, 0.25], [5.3, 0.01, 0, 0.335, 0.265], [5.44, -0.01, 0, 0.3, 0.24], [5.54, -0.03, 0, 0.2, 0.16]],
    { sides: HEAD, tone: TONE.skin, dark: (y) => (y < 4.95 ? 0.3 : 0) },
  );
  const line = (y, back) => (y > 5.42 ? 0 : y > 5.3 ? 0.3 : 0.42), // how far back the hair starts
    cap = [[5.62, -0.03, 0, 0.12, 0.1], [5.585, -0.04, 0, 0.22, 0.18], [5.5, -0.04, 0, 0.32, 0.255], [5.36, -0.03, 0, 0.365, 0.293], [5.2, -0.035, 0, 0.355, 0.288], [5.04, -0.05, 0, 0.3, 0.245], [4.93, -0.08, 0, 0.21, 0.19]];
  if (hair === 'short' || hair === 'bun') m.shell(cap, { sides: HEAD, tone: TONE.hair, skip: (y, back) => back < line(y) });
  if (hair === 'bun') m.shell([[5.68, -0.3, 0, 0.07, 0.07], [5.62, -0.31, 0, 0.14, 0.14], [5.5, -0.32, 0, 0.17, 0.165], [5.38, -0.32, 0, 0.12, 0.12]], { sides: LIMB, tone: TONE.hair });
  if (hair === 'long' || hair === 'bob') {
    const low = hair === 'long' ? 4.3 : 4.76;
    m.shell([...cap.slice(0, 4), [5.18, -0.05, 0, 0.375, 0.32], [4.98, -0.09, 0, 0.34, 0.325], [(4.98 + low) / 2, -0.15, 0, 0.26, 0.31], [low, -0.2, 0, 0.16, 0.24]], { sides: HEAD, tone: TONE.hair, dark: (y) => (y < 5 ? 0.12 : 0), skip: (y, back) => back < (y > 5.42 ? 0 : y > 5.25 ? 0.3 : 0.36) });
  }
  if (hair === 'beanie') {
    m.shell([[5.76, -0.06, 0, 0.1, 0.09], [5.71, -0.06, 0, 0.23, 0.19], [5.58, -0.05, 0, 0.335, 0.27], [5.42, -0.03, 0, 0.375, 0.302], [5.32, -0.02, 0, 0.375, 0.302]], { sides: HEAD, tone: TONE.top, open: true });
    m.shell([[5.42, -0.02, 0, 0.4, 0.325], [5.36, -0.02, 0, 0.41, 0.335], [5.27, -0.02, 0, 0.395, 0.32]], { sides: HEAD, tone: TONE.top, dark: 0.18, open: true });
    m.shell([[5.36, -0.05, 0, 0.35, 0.28], [5.16, -0.06, 0, 0.33, 0.265], [4.98, -0.08, 0, 0.26, 0.21], [4.9, -0.09, 0, 0.18, 0.15]], { sides: HEAD, tone: TONE.hair, skip: (y, back) => back < 0.56 });
  }
  if (hair === 'cap') {
    m.shell([[5.66, -0.04, 0, 0.12, 0.1], [5.62, -0.04, 0, 0.24, 0.2], [5.5, -0.03, 0, 0.345, 0.275], [5.36, -0.02, 0, 0.37, 0.298]], { sides: HEAD, tone: TONE.dark, open: true });
    m.shell([[5.39, 0.38, 0, 0.27, 0.23], [5.35, 0.38, 0, 0.28, 0.24]], { sides: HEAD, tone: TONE.dark, dark: 0.15 });
    m.shell(cap.slice(3), { sides: HEAD, tone: TONE.hair, skip: (y, back) => back < 0.45, open: true });
  }
}
/** Two legs in trousers, in shorts or bare. hem: how wide the trousers are at the shoe. */
function legs(m, { apart = 0.235, thigh = 1, knee = 1, hem = 1, cut = 0 }) {
  for (const s of [-1, 1]) {
    const z = s * apart,
      k = z * 0.9,
      row = (y, x, zz, r, w) => [y, x, zz, r * w, r * 0.92 * w];
    if (cut < 2) {
      const cloth = [row(3.0, -0.02, z, 0.29, thigh), row(2.7, 0, z, 0.285, thigh), row(2.3, 0.02, z * 0.97, 0.235, thigh), row(1.95, 0.025, k, 0.2, (thigh + knee) / 2), row(1.62, 0.02, k, 0.175, knee), row(1.3, -0.005, k, 0.17, (knee + hem) / 2), row(0.9, -0.025, k, 0.155, hem), row(0.5, -0.02, k, 0.145, hem), row(0.26, 0, k, 0.15, hem)];
      m.shell(cut ? [...cloth.slice(0, 3), row(1.8, 0.025, k, 0.235, 1)] : cloth, { sides: LIMB, tone: TONE.bottom, on: s * ON.leg, dark: (y) => (y > 2.4 ? 0.22 : 0) });
    }
    if (cut)
      m.shell([row(2.5, 0.02, z * 0.97, 0.215, 0.95), row(1.95, 0.025, k, 0.165, 1), row(1.62, 0.03, k, 0.142, 1), row(1.4, -0.01, k, 0.14, 1), row(1.12, -0.045, k, 0.15, 1), row(0.75, -0.03, k, 0.112, 1), row(0.42, -0.02, k, 0.082, 1), row(0.2, -0.01, k, 0.085, 1)], { sides: LIMB, tone: TONE.skin, on: s * ON.leg, dark: (y) => (y > 1.7 ? 0.25 : 0) });
    // a shoe, longer than wide, with the toe a little out
    const h = cut === 2 ? 0.8 : 1,
      f = (x, high, wide) => [x, (high * h) / 2 + 0.005, k + s * (0.02 + 0.1 * Math.max(0, x)), (high * h) / 2, wide];
    m.shell([f(-0.235, 0.17, 0.07), f(-0.19, 0.27, 0.115), f(0.0, 0.3, 0.125), f(0.2, 0.22, 0.14), f(0.4, 0.16, 0.14), f(0.52, 0.12, 0.1), f(0.56, 0.08, 0.05)], { sides: LIMB, tone: TONE.shoe, on: s * ON.foot, square: 2.6, flat: true });
  }
}
/** Two arms. out: how far from the middle. sleeve: down to where, in ft over the ground. */
function arms(m, { out = 0.6, wide = 1, sleeve = 2.78 }) {
  for (const s of [-1, 1]) {
    const row = (y, x, z, r, w = 1) => [y, x, s * z, r * 1.08 * w, r * w],
      all = [row(4.63, -0.02, out - 0.15, 0.08, wide), row(4.56, -0.02, out - 0.07, 0.14, wide), row(4.4, -0.02, out - 0.01, 0.165, wide), row(4.1, -0.03, out + 0.04, 0.155, wide), row(3.75, -0.035, out + 0.085, 0.148, wide), row(3.48, -0.03, out + 0.1, 0.14, wide), row(3.15, -0.01, out + 0.11, 0.128, wide), row(2.78, 0.01, out + 0.11, 0.108, wide)];
    m.shell(sleeve > 2.8 ? [...all.slice(0, 3), row(sleeve, -0.03, out + 0.045, 0.17, wide)] : all, { sides: LIMB, tone: TONE.top, on: s * ON.arm });
    if (sleeve > 2.8) m.shell([row(sleeve + 0.12, -0.03, out + 0.045, 0.125), row(3.75, -0.035, out + 0.08, 0.11), row(3.48, -0.03, out + 0.095, 0.103), row(3.2, -0.01, out + 0.105, 0.1), row(2.72, 0.01, out + 0.11, 0.07)], { sides: LIMB, tone: TONE.skin, on: s * ON.arm });
    // a hand like a mitten
    m.shell([[2.82, 0.015, s * (out + 0.11), 0.065, 0.055], [2.7, 0.03, s * (out + 0.11), 0.09, 0.055], [2.55, 0.045, s * (out + 0.105), 0.1, 0.06], [2.42, 0.05, s * (out + 0.095), 0.08, 0.05], [2.35, 0.05, s * (out + 0.09), 0.045, 0.03]], { sides: LIMB, tone: TONE.skin, on: s * ON.arm });
  }
}
/** Below the hips a coat or a dress goes along with the legs. */
const hanging = ([, y]) => (y < BODY.hip - 0.02 ? ON.cloth : ON.body);
const box = (m, [x0, x1], [y0, y1], [z0, z1], tone, on = 0) => {
  const [x, z, rx, rz] = [(x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2],
    e = Math.min(0.1, (y1 - y0) / 4);
  m.shell([[y1, x, z, rx * 0.82, rz * 0.82], [y1 - e, x, z, rx, rz], [y0 + e, x, z, rx, rz], [y0, x, z, rx * 0.86, rz * 0.86]], { sides: [4, 4, 12], tone, on, square: 4 });
};
/** A strap over a shoulder: a thin band along [x, y, z], from the front to the back. */
function strap(m, line, tone = TONE.bag) {
  const wide = 0.055,
    thick = 0.02,
    way = (i) => {
      const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; // away from the body
    };
  m.band(line.map(([x, y, z], i) => {
    const [u, v] = way(i);
    return [[1, -1], [1, 1], [-1, 1], [-1, -1]].map(([o, k]) => [x - u * thick * o, y - v * thick * o, z + k * wide]);
  }), tone);
}
/** Over the shoulder at z of a body that is deep ft from front to back there, down to low. */
const over = (z, low, deep = 0.37, to = z) => [[deep * 0.92, low, to], [deep * 1.04, (low + 4.3) / 2, (z + to) / 2], [deep * 1.02, 4.3, z], [deep * 0.72, 4.6, z], [0, 4.71, z], [-deep * 0.8, 4.6, z], [-deep * 1.08, 4.3, z], [-deep * 1.08, (low + 4.3) / 2, (z + to) / 2], [-deep * 0.96, low, to]];

/** The bodies. share: how many of a hundred. */
export const FIGURES = [
  {
    name: 'coat', // a long coat, open at the neck
    share: 15,
    make(m) {
      head(m, { hair: 'short' });
      m.shell([[4.84, -0.03, 0, 0.19, 0.22], [4.74, -0.03, 0, 0.24, 0.36], [4.62, -0.03, 0, 0.3, 0.55], [4.42, -0.02, 0, 0.37, 0.64], [4.05, 0, 0, 0.4, 0.6], [3.55, 0, 0, 0.36, 0.53], [3.1, 0, 0, 0.4, 0.56], [2.5, 0, 0, 0.45, 0.6], [1.95, 0, 0, 0.49, 0.63], [1.42, 0, 0, 0.52, 0.65]],
        { sides: BODY_SIDES, tone: (y, back) => (back < 0.1 && y > 4.1 ? TONE.shirt : TONE.top), on: hanging, square: 2.35, dark: (y) => (y < 1.6 ? 0.1 : 0) });
      arms(m, { out: 0.62, wide: 1.12 });
      legs(m, {});
    },
  },
  {
    name: 'jacket', // a short jacket and a case in one hand
    share: 14,
    make(m) {
      head(m, { hair: 'short' });
      m.shell([[4.86, -0.03, 0, 0.17, 0.19], [4.75, -0.03, 0, 0.23, 0.33], [4.63, -0.03, 0, 0.29, 0.54], [4.42, -0.02, 0, 0.36, 0.63], [4.05, 0.01, 0, 0.385, 0.585], [3.55, 0.01, 0, 0.335, 0.5], [3.15, 0, 0, 0.37, 0.53], [2.62, 0, 0, 0.4, 0.56]],
        { sides: BODY_SIDES, tone: (y, back) => (back < 0.1 && y > 3.7 ? TONE.shirt : TONE.top), on: hanging, square: 2.35 });
      arms(m, { out: 0.61, wide: 1.04 });
      legs(m, {});
      box(m, [-0.5, 0.58], [1.72, 2.4], [0.64, 0.86], TONE.bag, ON.hand);
    },
  },
  {
    name: 'dress', // a dress to the knee, long hair and a small bag on a strap
    share: 13,
    make(m) {
      head(m, { hair: 'long', neck: 0.125 });
      m.shell([[4.74, -0.03, 0, 0.17, 0.3], [4.62, -0.03, 0, 0.24, 0.46], [4.42, -0.01, 0, 0.31, 0.53], [4.08, 0.03, 0, 0.345, 0.5], [3.62, 0.01, 0, 0.27, 0.41], [3.3, 0, 0, 0.32, 0.47], [2.85, 0, 0, 0.42, 0.57], [2.3, 0, 0, 0.52, 0.66], [1.55, 0, 0, 0.62, 0.76]],
        { sides: BODY_SIDES, tone: TONE.top, on: hanging, dark: (y) => (y > 3.5 && y < 3.7 ? 0.2 : 0) });
      arms(m, { out: 0.5, wide: 0.86, sleeve: 4.05 });
      legs(m, { apart: 0.2, cut: 2 });
      strap(m, over(-0.3, 3.1, 0.33, 0.5));
      box(m, [-0.42, 0.2], [2.72, 3.2], [0.5, 0.68], TONE.bag);
    },
  },
  {
    name: 'skirt', // a sweater, a skirt and a bun, with a tote
    share: 12,
    make(m) {
      head(m, { hair: 'bun', neck: 0.125 });
      m.shell([[3.35, 0, 0, 0.33, 0.47], [2.95, 0, 0, 0.4, 0.55], [2.4, 0, 0, 0.47, 0.6], [1.9, 0, 0, 0.52, 0.65], [1.42, 0, 0, 0.55, 0.68]], { sides: BODY_SIDES, tone: TONE.bottom, on: hanging });
      m.shell([[4.86, -0.02, 0, 0.17, 0.18], [4.76, -0.03, 0, 0.21, 0.3], [4.62, -0.03, 0, 0.26, 0.48], [4.42, -0.01, 0, 0.33, 0.56], [4.05, 0.03, 0, 0.37, 0.54], [3.55, 0.01, 0, 0.34, 0.48], [3.2, 0, 0, 0.38, 0.52], [3.05, 0, 0, 0.36, 0.5]], { sides: BODY_SIDES, tone: TONE.top });
      arms(m, { out: 0.53, wide: 1.02 });
      legs(m, { apart: 0.2, cut: 2 });
      strap(m, [[0.12, 3.3, 0.66], [0.3, 4.0, 0.52], [0.24, 4.5, 0.43], [0, 4.7, 0.4], [-0.3, 4.5, 0.43], [-0.46, 4.0, 0.55], [-0.6, 3.3, 0.67]]);
      box(m, [-0.72, 0.1], [2.35, 3.35], [0.56, 0.78], TONE.bag);
    },
  },
  {
    name: 'hoodie', // a loose top with the hood down, a cap and a backpack
    share: 13,
    make(m) {
      head(m, { hair: 'cap' });
      m.shell([[4.84, -0.05, 0, 0.21, 0.23], [4.74, -0.04, 0, 0.27, 0.36], [4.6, -0.03, 0, 0.32, 0.55], [4.38, -0.01, 0, 0.38, 0.62], [4.0, 0.01, 0, 0.41, 0.6], [3.5, 0.01, 0, 0.41, 0.58], [3.05, 0, 0, 0.42, 0.59], [2.86, 0, 0, 0.37, 0.53], [2.76, 0, 0, 0.36, 0.52]], { sides: BODY_SIDES, tone: TONE.top, square: 2.3, dark: (y) => (y < 2.95 ? 0.2 : 0) });
      m.shell([[4.98, -0.24, 0, 0.1, 0.22], [4.9, -0.24, 0, 0.18, 0.31], [4.74, -0.26, 0, 0.21, 0.33], [4.58, -0.27, 0, 0.15, 0.24]], { sides: LIMB, tone: TONE.top, dark: 0.12 });
      arms(m, { out: 0.61, wide: 1.16 });
      legs(m, { hem: 0.92, knee: 0.96 });
      for (const z of [-0.34, 0.34]) strap(m, over(z, 3.55, 0.41), TONE.dark);
      box(m, [-0.86, -0.36], [3.25, 4.6], [-0.4, 0.4], TONE.bag);
    },
  },
  {
    name: 'puffer', // a padded jacket, a knit hat and wide trousers
    share: 11,
    make(m) {
      head(m, { hair: 'beanie' });
      const quilt = [4.5, 4.12, 3.74, 3.36, 2.98].flatMap((y, i) => {
        const w = [0.66, 0.68, 0.66, 0.65, 0.64][i],
          d = [0.42, 0.47, 0.46, 0.45, 0.44][i];
        return [[y + 0.19, 0, 0, d * 0.86, w * 0.9], [y + 0.06, 0, 0, d, w], [y - 0.09, 0, 0, d, w]];
      });
      m.shell([[4.92, -0.02, 0, 0.23, 0.25], [4.78, -0.02, 0, 0.28, 0.35], ...(m.fine ? quilt : quilt.filter((_, i) => i % 3 === 1)), [2.74, 0, 0, 0.36, 0.55]], { sides: BODY_SIDES, tone: TONE.top, square: 2.3, dark: (y) => (quilt.findIndex((q) => q[0] === y) % 3 === 0 ? 0.28 : 0) });
      arms(m, { out: 0.66, wide: 1.32 });
      legs(m, { thigh: 1.02, knee: 1.2, hem: 1.42 });
    },
  },
  {
    name: 'trench', // a coat with a belt, wide below it, and hair to the chin
    share: 11,
    make(m) {
      head(m, { hair: 'bob', neck: 0.13 });
      m.shell([[4.88, -0.03, 0, 0.21, 0.23], [4.76, -0.03, 0, 0.24, 0.33], [4.62, -0.03, 0, 0.28, 0.5], [4.42, -0.01, 0, 0.34, 0.58], [4.05, 0.02, 0, 0.37, 0.55], [3.66, 0.01, 0, 0.3, 0.44], [3.5, 0.01, 0, 0.3, 0.44], [3.1, 0, 0, 0.41, 0.56], [2.5, 0, 0, 0.5, 0.65], [1.85, 0, 0, 0.57, 0.72], [1.5, 0, 0, 0.6, 0.75]],
        { sides: BODY_SIDES, tone: (y, back) => (y > 3.5 && y < 3.66 ? TONE.dark : back < 0.1 && y > 4.3 ? TONE.shirt : TONE.top), on: hanging });
      arms(m, { out: 0.55, wide: 1.06 });
      legs(m, { apart: 0.2, thigh: 0.9, knee: 0.86, hem: 0.8 });
      box(m, [-0.32, 0.42], [1.9, 2.42], [0.52, 0.76], TONE.bag, ON.hand);
    },
  },
  {
    name: 'tee', // short sleeves and shorts
    share: 11,
    make(m) {
      head(m, { hair: 'short' });
      m.shell([[4.8, -0.03, 0, 0.17, 0.22], [4.72, -0.03, 0, 0.23, 0.37], [4.61, -0.03, 0, 0.28, 0.53], [4.4, -0.02, 0, 0.35, 0.6], [4.02, 0.01, 0, 0.375, 0.56], [3.55, 0.01, 0, 0.335, 0.49], [3.1, 0, 0, 0.36, 0.515], [2.78, 0, 0, 0.375, 0.53]], { sides: BODY_SIDES, tone: TONE.top, square: 2.3 });
      arms(m, { out: 0.58, wide: 1, sleeve: 3.88 });
      legs(m, { cut: 1 });
    },
  },
];
const built = {};
/** One body as flat lists: position, normal, part (what it is made of, what it hangs on and how dark it is) and index. */
export function bodyOf(k, level) {
  const key = `${k} ${level}`;
  if (!built[key]) {
    const m = maker(level);
    FIGURES[k].make(m);
    built[key] = m.out;
  }
  return built[key];
}

/** What they wear: mostly gray, navy, tan and olive, and a few warm ones. */
export const CLOTHES = {
  top: ['#3a4558', '#8d9092', '#b8a584', '#5d6048', '#4a4d52', '#cfc8ba', '#2e3848', '#6c7079', '#96835f', '#74775c', '#33353a', '#a9adb0', '#5a6a7e', '#8a4f3d', '#d9d3c7', '#a97c4e', '#454b3b', '#7f5a5c'],
  bottom: ['#2f3745', '#46484d', '#7d725d', '#4a5768', '#2b2c30', '#9a8f78', '#5b5e63', '#4c4e3c'],
  hair: ['#211a16', '#8b8782', '#18161a', '#2e231c', '#4a3527', '#33261d', '#6b4e36', '#927650'], // from the dark ones to the light ones
  shoe: ['#2a2623', '#3d2f26', '#d6d2c8', '#1f2024', '#6b5d4c'],
  bag: ['#5b4433', '#2d3036', '#867354', '#5f6350', '#74483a', '#3b4658'],
  shirt: ['#e4e0d6', '#c7ced4', '#b7ac97', '#4b4f56', '#dcd2bf'],
};
const SKIN = ['#5c3a28', '#8d5a3c', '#a8714f', '#c68e6a', '#e0b494', '#ecc9ac'];
const DARK = '#27282b';
/** Who person n is: which body, and the color of each of its parts. */
export function outfit(n) {
  const roll = (a, b) => (n * a + b) % 1,
    pick = (list, a, b) => list[Math.floor(roll(a, b) * list.length)];
  let left = roll(0.6180339, 0.31) * 100,
    figure = 0;
  while ((left -= FIGURES[figure].share) >= 0 && figure < FIGURES.length - 1) figure++;
  const colors = [];
  colors[TONE.top] = pick(CLOTHES.top, 0.7548776, 0.12);
  colors[TONE.bottom] = pick(CLOTHES.bottom, 0.5698402, 0.41);
  const skin = Math.floor(roll(0.4142135, 0.07) * SKIN.length);
  colors[TONE.skin] = SKIN[skin];
  colors[TONE.hair] = pick(CLOTHES.hair.slice(0, 3 + skin), 0.7320508, 0.53);
  colors[TONE.shoe] = pick(CLOTHES.shoe, 0.2360679, 0.19);
  colors[TONE.bag] = pick(CLOTHES.bag, 0.6457513, 0.71);
  colors[TONE.shirt] = pick(CLOTHES.shirt, 0.3166247, 0.37);
  colors[TONE.dark] = DARK;
  return { figure, colors };
}

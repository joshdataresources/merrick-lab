// Pure: the bodies of the cars on the street and in the Render look. In ft: x to the nose, y up, z to the right side.
// A body is one skin that is drawn over the car from its sill on one side to the sill on the other, at many places along it.
// It follows the line of the top seen from the side, a plan with round corners, and arches over the wheels. The windows, the
// lamps and the gaps of the doors are painted on that skin in fleet.js, so they stay sharp however few faces it has.
// None of it is a real make. The map from above keeps its simple cars, see models.js.

/** How round a body is: parked and seen from afar, on the street far away, and up close. */
export const LEVEL = { parked: 0, far: 1, near: 2 };
/** What a face is made of. */
export const PART = { skin: 0, dark: 1, tire: 2, rim: 3, mirror: 4 };

/**
 * long, wide: how big it is. axles: where its wheels are, from the back. r: how big those are, and arch the cut around them.
 * sill: how low the body comes. top: the line over it, from the tail to the nose. belt: where the windows start.
 * nose, tail: how far a corner is round along the car and across it, and the same for the edge of the hood and the trunk. lean: how much the windows lean in, for each ft up.
 * square: how sharp the edge of the roof is. glass: from the top to the bottom of the windshield and of the rear window.
 * side: the windows along the side, from and to, with the pillars between them. doors: their gaps, from the front.
 * front, back: the lamps: from and to in height, how far from the middle they start, and how far they go around the corner.
 * grille: the opening between the front lamps. type: 0 a car, 1 a van, 2 a bus, 3 a pickup. clad: dark plastic around the arches.
 */
export const BODIES = {
  sedan: {
    long: 15.5, wide: 5.95, axles: [-4.5, 4.75], r: 1.08, arch: 1.32, sill: 0.72, lean: 0.105, square: 4.2, nose: [1.9, 1.7, 0.55, 0.5], tail: [1.2, 1.1, 0.4, 0.42],
    top: [[-7.75, 2.95], [-7.3, 3.26], [-6.3, 3.4], [-5.55, 3.5], [-4.4, 4.0], [-3.1, 4.5], [-1.6, 4.74], [-0.3, 4.76], [1, 4.6], [1.7, 4.35], [2.9, 3.72], [4, 3.2], [5.2, 2.98], [6.6, 2.7], [7.4, 2.45], [7.75, 2.25]],
    belt: [[-7.75, 2.9], [-5, 3.04], [0, 2.94], [4, 2.82], [7.75, 2.2]],
    glass: { front: [1.25, 4.05], back: [-3.05, -5.5] }, side: [-5.1, 3.7], pillars: [-0.55, -3.7], doors: [3.05, -0.55, -3.55],
    front: [1.94, 2.26, 1.3, 1.5], back: [2.36, 2.76, 1.25, 1.25], grille: [1.72, 2.02], type: 0,
  },
  hatch: {
    long: 14, wide: 5.8, axles: [-4.1, 4.25], r: 1.06, arch: 1.3, sill: 0.74, lean: 0.1, square: 4, nose: [1.8, 1.65, 0.55, 0.46], tail: [1.2, 1.1, 0.3, 0.25],
    top: [[-7, 3.2], [-6.75, 3.95], [-6.2, 4.56], [-5.4, 4.86], [-3, 5], [-0.8, 5], [0.7, 4.84], [1.5, 4.54], [2.8, 3.82], [3.8, 3.32], [4.9, 3.08], [6.1, 2.76], [6.7, 2.48], [7, 2.25]],
    belt: [[-7, 3.2], [-4, 3.24], [0, 3.06], [4, 2.9], [7, 2.2]],
    glass: { front: [1, 3.85], back: [-6.05, -6.92] }, side: [-5.9, 3.5], pillars: [-0.8, -3.75], doors: [2.9, -0.8, -3.6],
    front: [1.98, 2.34, 1.35, 1.6], back: [2.5, 3.2, 1.75, 0.95], grille: [1.7, 1.95], type: 0,
  },
  suv: {
    long: 15.7, wide: 6.15, axles: [-4.4, 4.75], r: 1.24, arch: 1.52, sill: 1, lean: 0.085, square: 5, nose: [1.5, 1.55, 0.5, 0.42], tail: [1, 1, 0.3, 0.3],
    top: [[-7.85, 3.9], [-7.72, 4.7], [-7.35, 5.36], [-6.6, 5.62], [-3, 5.78], [-0.4, 5.76], [0.8, 5.58], [1.5, 5.24], [2.6, 4.42], [3.4, 3.98], [4.4, 3.86], [6.2, 3.66], [7.3, 3.42], [7.85, 3.15]],
    belt: [[-7.85, 3.7], [-4, 3.72], [0, 3.56], [3.4, 3.5], [7.85, 2.95]],
    glass: { front: [1.15, 3.35], back: [-7.12, -7.8] }, side: [-6.75, 3], pillars: [-0.7, -3.95], doors: [2.75, -0.7, -3.75],
    front: [2.66, 2.98, 1.45, 1.4], back: [2.75, 3.75, 1.95, 0.9], grille: [1.95, 2.9], type: 0, clad: 1,
  },
  pickup: {
    long: 19, wide: 6.6, axles: [-5.9, 6.05], r: 1.36, arch: 1.66, sill: 1.4, lean: 0.08, square: 4.8, nose: [1.2, 1.2, 0.4, 0.4], tail: [0.4, 0.25, 0.12, 0.1],
    top: [[-9.5, 4], [-9.2, 4.12], [-3, 4.16], [-2.75, 4.2], [-2.55, 5.8], [-2.2, 6.14], [-0.5, 6.28], [1, 6.18], [1.9, 5.84], [3.3, 4.94], [4.2, 4.42], [5.5, 4.3], [8.2, 4.12], [9.1, 3.86], [9.5, 3.5]],
    belt: [[-9.5, 3.9], [-2.5, 4.02], [4, 3.98], [9.5, 3.4]],
    glass: { front: [1.45, 4.25], back: [-2.52, -2.72] }, side: [-2.3, 3.9], pillars: [0.4, -99], doors: [3.85, 0.4, -2.35],
    front: [2.75, 3.45, 2.05, 0.8], back: [2.75, 3.85, 2.75, 0.45], grille: [2.2, 3.4], type: 3,
  },
  van: {
    long: 19, wide: 6.6, axles: [-5.6, 6.2], r: 1.16, arch: 1.42, sill: 1.05, lean: 0.045, square: 6, nose: [1.5, 1.6, 0.5, 0.45], tail: [0.4, 0.28, 0.3, 0.25],
    top: [[-9.5, 8], [-9.1, 8.3], [-4, 8.42], [2.5, 8.3], [4.2, 8], [5, 7.52], [6.6, 5.86], [7.6, 4.84], [8.4, 4.36], [9.1, 3.95], [9.5, 3.5]],
    belt: [[-9.5, 4.1], [5, 4.1], [8, 3.9], [9.5, 3.4]],
    glass: { front: [4.75, 7.75], back: [-99, -99] }, side: [3, 7.3], pillars: [-99, -99], doors: [6.9, 2.9, -2.2],
    front: [2.6, 3.4, 1.85, 1.1], back: [2.6, 4.6, 2.5, 0.36], grille: [2.05, 2.75], type: 1,
  },
  bus: {
    long: 38, wide: 8.4, axles: [-10.6, 11.8], r: 1.58, arch: 1.9, sill: 1.15, lean: 0.012, square: 8, nose: [1.1, 0.65, 0.5, 0.4], tail: [0.6, 0.4, 0.4, 0.3],
    top: [[-19, 9.75], [-18.5, 10.12], [0, 10.25], [18.2, 10.12], [19, 9.6]],
    belt: [[-19, 3.7], [19, 3.7]],
    glass: { front: [-99, -99], back: [-99, -99] }, side: [-17.6, 17.9], pillars: [-99, -99], doors: [17.7, 14.6, -1.5],
    front: [2.1, 2.75, 2.4, 0.5], back: [2.3, 3.5, 3.2, 0.4], grille: [-9, -9], type: 2,
  },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }; // prettier-ignore

/** A smooth line through points, that never goes higher or lower than the two it is between. */
function curve(pts) {
  const n = pts.length,
    d = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (p[0] - pts[i][0])),
    m = pts.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 1;
    while (pts[i][0] < x) i++;
    const [[a, p], [b, q]] = [pts[i - 1], pts[i]],
      h = b - a,
      t = (x - a) / h,
      [t2, t3] = [t * t, t * t * t];
    return (2 * t3 - 3 * t2 + 1) * p + (t3 - 2 * t2 + t) * h * m[i - 1] + (3 * t2 - 2 * t3) * q + (t3 - t2) * h * m[i];
  };
}
/** How far a side comes in from its widest, from the sill at 0 to the belt at 1. The light catches on the crease at 0.7. */
const FLANK = curve([[0, 0.92], [0.14, 0.965], [0.42, 0.982], [0.7, 1], [0.79, 0.985], [1, 0.962]]);
/** 0 where a round corner starts, 1 at its end. d: ft to the end. over: how long the corner is. */
const corner = (d, over) => (d >= over ? 0 : 1 - Math.sqrt(Math.max(0, 1 - (1 - d / over) ** 2)));

/** The skin of a body: at(x, run) is a point on its right side. run: 0 the sill, 1 the belt, 2 the edge of the roof, 3 its middle. */
function skinOf(b) {
  const F = b.long / 2,
    line = curve(b.top),
    belts = curve(b.belt),
    out = (x) => (x > 0 ? [F - x, b.nose] : [F + x, b.tail]),
    half = (x) => {
      const [d, [over, deep]] = out(x);
      return b.wide / 2 - 0.05 * (x / F) ** 2 - deep * corner(d, over);
    },
    top = (x) => {
      const [d, [, , over, drop]] = out(x);
      return line(x) - drop * corner(d, over);
    },
    low = (x) => b.sill + 0.22 * corner(out(x)[0], 0.9) + 0.12 * smooth(1.6, 0, out(x)[0]);
  function at(x, run) {
    const w = half(x),
      t = top(x),
      s = Math.min(belts(x), t - 0.26),
      l = low(x);
    if (run <= 1) return [x, l + (s - l) * run, w * FLANK(run)];
    const c = t - s,
      cabin = smooth(0.3, 0.95, c), // 0 over a hood, 1 where the windows are
      sharp = 2 / (2.3 + (b.square - 2.3) * cabin),
      a = ((run - 1) * Math.PI) / 4,
      y = c * Math.pow(Math.max(0, Math.sin(a)), sharp),
      z = (w * FLANK(1) - 0.13 * cabin) * Math.pow(Math.max(0, Math.cos(a)), sharp);
    return [x, s + y, z * (1 - b.lean * y * cabin)];
  }
  /** The way the skin faces there. */
  function facing(x, run) {
    const h = 0.004,
      [x0, x1] = [Math.max(-F, x - h), Math.min(F, x + h)],
      [r0, r1] = run <= 1 ? [Math.max(0, run - h), Math.min(1, run + h)] : [Math.max(1.0001, run - h), Math.min(3, run + h)],
      [p, q, u, v] = [at(x0, run), at(x1, run), at(x, r0), at(x, r1)],
      [ax, ay, az] = [0, 1, 2].map((k) => q[k] - p[k]),
      [bx, by, bz] = [0, 1, 2].map((k) => v[k] - u[k]),
      n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx],
      len = Math.hypot(...n) || 1;
    return n.map((k) => k / len);
  }
  return { F, at, facing, top, low, half };
}

/** The places along a body where its skin has corners: [x, how high it is cut out there]. */
function places(b, level, F) {
  const steps = [2, 4, 10][level], // around half a wheel
    ends = [[0, 45, 90], [0, 30, 60, 90], [0, 12, 26, 42, 58, 74, 90]][level],
    apart = [6, 4, 1.5][level],
    list = [];
  for (const [s, [over]] of [[1, b.nose], [-1, b.tail]]) for (const a of ends) list.push(s * (F - over * (1 - Math.cos((a * Math.PI) / 180))));
  if (level) for (const s of [1, -1]) list.push(s * (F - 0.09), s * (F - 0.3));
  const { front, back } = b.glass;
  for (const x of [...front, ...back]) if (x > -90) list.push(x);
  if (level === LEVEL.near) for (const [x] of b.top) list.push(x);
  else for (const [x] of b.top) if (level === LEVEL.far || b.type === 3) list.push(x);
  const wheel = (x) => b.axles.some((a) => Math.abs(x - a) < b.arch + 0.06),
    free = [...new Set(list.map((x) => +x.toFixed(3)))].filter((x) => !wheel(x)).sort((p, q) => p - q),
    out = [];
  let last = -Infinity;
  const near = [0.5, 0.25, 0.035][level];
  for (const x of free) if (x - last > near || Math.abs(Math.abs(x) - F) < 0.001) (out.push([x, 0]), (last = x));
  // the cut follows a circle around the wheel, and below its middle it goes straight down
  for (const a of b.axles) {
    out.push([a - b.arch, 0], [a + b.arch, 0]);
    for (let i = 0; i <= steps * 2; i++) {
      const t = (i / (steps * 2)) * Math.PI;
      // it starts a hair further in, so the skin beside it shares all its corners and no gap shows
      out.push([a - (b.arch - (i % (steps * 2) ? 0 : 0.03)) * Math.cos(t), b.r + b.arch * Math.sin(t)]);
    }
  }
  out.sort((p, q) => p[0] - q[0]);
  const full = [];
  out.forEach((p, i) => {
    const q = out[i - 1];
    if (q && !p[1] && !q[1]) {
      const n = Math.floor((p[0] - q[0]) / apart);
      for (let k = 1; k <= n; k++) full.push([q[0] + ((p[0] - q[0]) * k) / (n + 1), 0]);
    }
    full.push(p);
  });
  return full;
}
/** Where the skin has corners across the car. */
const RUNS = [
  { side: [0, 1], up: [1.12, 2, 3] },
  { side: [0, 0.7, 1], up: [1.06, 1.9, 3] },
  { side: [0, 0.12, 0.3, 0.56, 0.7, 0.79, 1], up: [1.0001, 1.012, 1.08, 1.32, 1.66, 1.9, 2.12, 2.42, 2.72, 3] },
];

/** Collects the parts of one body. */
function maker() {
  const o = { position: [], normal: [], part: [], mark: [], index: [] },
    put = (p, n, part, mark) => (o.position.push(...p), o.normal.push(...n), o.part.push(part), o.mark.push(...mark), o.part.length - 1),
    /** Two faces between four corners, turned so they face the way their corners do. */
    face = (a, b, c, d) => {
      for (const t of [[a, b, c], [a, c, d]]) {
        const [p, q, r] = t.map((i) => o.position.slice(i * 3, i * 3 + 3)),
          u = q.map((v, k) => v - p[k]),
          v = r.map((w, k) => w - p[k]),
          f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        if (Math.hypot(...f) < 1e-7) continue;
        const n = [0, 1, 2].map((k) => t.reduce((s, i) => s + o.normal[i * 3 + k], 0));
        o.index.push(...(f[0] * n[0] + f[1] * n[1] + f[2] * n[2] < 0 ? [t[0], t[2], t[1]] : t));
      }
    };
  return { o, put, face };
}

/** The skin, with the dark tunnel over each axle and the floor. */
function shell({ put, face }, b, level) {
  const skin = skinOf(b),
    { F } = skin,
    list = places(b, level, F),
    { side, up } = RUNS[level];
  const rows = list.map(([x, cut]) => {
    // the side starts at the edge of the cut, and keeps the shape it has without it
    let from = 0;
    if (cut > skin.at(x, 0)[1]) {
      let [a, z] = [0, 1];
      for (let i = 0; i < 24; i++) skin.at(x, (a + z) / 2)[1] < cut ? (a = (a + z) / 2) : (z = (a + z) / 2);
      from = a;
    }
    const runs = [...side.map((s) => Math.max(from, s)), ...up], // so the crease stays where it is over a wheel
      [mid, edge] = [skin.at(x, 3), skin.at(x, 2)],
      row = [1, -1].map((s) =>
        runs.map((run) => {
          const [, y, z] = skin.at(x, run),
            n = skin.facing(x, run);
          return put([x, y, z * s], [n[0], n[1], n[2] * s], PART.skin, [run, mid[1], edge[2]]);
        }),
      ),
      [, y, z] = skin.at(x, from);
    return { x, y, z, runs, row };
  });
  rows.forEach((q, i) => {
    const p = rows[i - 1];
    if (!p) return;
    if (q.x - p.x > 1e-4) for (const s of [0, 1]) for (let k = 1; k < q.runs.length; k++) face(p.row[s][k - 1], q.row[s][k - 1], q.row[s][k], p.row[s][k]);
    // from edge to edge under the car: its floor, and the tunnels its wheels are in
    const l = Math.hypot(p.y - q.y, q.x - p.x);
    if (l < 1e-4) return;
    const down = [(q.y - p.y) / l, -(q.x - p.x) / l, 0],
      c = [[p, 1], [q, 1], [q, -1], [p, -1]].map(([o, s]) => put([o.x, o.y, o.z * s], down, PART.dark, [0, 0, 0]));
    face(...c);
  });
  // the flat middle of both ends
  for (const [q, s] of [[rows[0], -1], [rows[rows.length - 1], 1]]) {
    const ring = q.runs.map((run) => [1, -1].map((m) => {
      const [x, y, z] = skin.at(q.x, run);
      return put([x, y, z * m], [s, 0, 0], PART.skin, [run, skin.at(q.x, 3)[1], skin.at(q.x, 2)[2]]);
    }));
    for (let k = 1; k < ring.length; k++) face(ring[k - 1][0], ring[k][0], ring[k][1], ring[k - 1][1]);
  }
  if (level)
    // so one does not look through from one wheel to the other
    for (const x of b.axles)
      for (const s of [1, -1]) {
        const z = s * (b.wide / 2 - 1.05),
          top = b.r + b.arch * 0.98;
        face(...[[-1, b.sill], [1, b.sill], [1, top], [-1, top]].map(([k, y]) => put([x + k * b.arch, y, z], [0, 0, s], PART.dark, [0, 0, 0])));
      }
  return skin;
}

/** A wheel, turned around its axle. rows: [how far from the middle of the wheel, how far out, the part], from the inside out. */
function turned({ put, face }, x, r, s, z, rows, sides, from = -Math.PI / 2) {
  const ring = rows.map(([k, w, part], i) => {
    // the way it faces, between the rows before and after it of the same part
    const same = (j) => rows[j] && rows[j][2] === part && !rows[j][3] ? rows[j] : rows[i],
      [a, c] = [same(i - 1), same(i + 1)],
      [dr, dw] = [c[0] - a[0], c[1] - a[1]],
      l = Math.hypot(dr * r, dw) || 1,
      flat = rows[i][3],
      n = flat || [dw / l, (-dr * r) / l];
    return Array.from({ length: sides + 1 }, (_, j) => {
      const a = from + (j / sides) * 2 * Math.PI,
        [c, d] = [Math.cos(a), Math.sin(a)];
      return put([x + c * k * r, r + d * k * r, s * (z + w)], [n[0] * c, n[0] * d, s * n[1]], part, [c * k, d * k, s]);
    });
  });
  for (let i = 1; i < ring.length; i++) if (rows[i][2] === rows[i - 1][2]) for (let j = 0; j < sides; j++) face(ring[i - 1][j], ring[i][j], ring[i][j + 1], ring[i - 1][j + 1]);
}
const { tire, rim } = PART;
/** Rows of a wheel, with how far out against its outer side. */
const WHEEL = [
  null,
  [[0, -0.72, tire, [0, -1]], [1, -0.72, tire, [0, -1]], [1, -0.72, tire, [1, 0]], [1, -0.02, tire, [1, 0]], [1, -0.02, tire, [0, 1]], [0.72, 0, tire, [0, 1]], [0.72, 0, rim, [0, 1]], [0, -0.05, rim, [0, 1]]],
  [[0, -0.74, tire, [0, -1]], [0.94, -0.74, tire, [0, -1]], [0.94, -0.74, tire], [1, -0.66, tire], [1, -0.12, tire], [0.965, -0.03, tire], [0.88, 0, tire], [0.74, -0.015, tire], [0.72, -0.03, tire], [0.72, -0.02, rim], [0.68, -0.05, rim], [0.63, -0.16, rim], [0.2, -0.13, rim], [0, -0.12, rim]],
];
function wheels(m, b, level) {
  const z = b.wide / 2 - 0.13;
  for (const x of b.axles)
    if (level === LEVEL.parked) {
      // one low roller from side to side, as there are hundreds of them
      for (const s of [1, -1]) turned(m, x, b.r, s, z, [[1, -z, tire, [1, 0]], [1, 0, tire, [1, 0]], [1, 0, rim, [0, 1]], [0, 0, rim, [0, 1]]], 8);
    } else for (const s of [1, -1]) turned(m, x, b.r, s, z, WHEEL[level], [0, 12, 22][level]);
}
/** A mirror at the front of each front door. */
function mirrors({ put, face }, b, skin) {
  if (b.type === 2) return;
  const x = b.doors[0] - 0.35,
    [, y, z] = skin.at(x, 1),
    [n, m] = [8, 5];
  for (const s of [1, -1]) {
    const at = Array.from({ length: m + 1 }, (_, j) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const [a, c] = [(i / n) * 2 * Math.PI, (j / m) * Math.PI],
          d = [Math.cos(a) * Math.sin(c), Math.cos(c), Math.sin(a) * Math.sin(c)],
          big = [0.2, 0.2 + 0.12 * (b.type > 0), 0.34],
          p = d.map((v, k) => Math.sign(v) * Math.pow(Math.abs(v), 0.7) * big[k]),
          l = Math.hypot(...d.map((v, k) => v / big[k]));
        return put([x + p[0] - 0.12 * p[2], y + 0.24 + p[1], s * (z + 0.24 + p[2])], [d[0] / big[0] / l, d[1] / big[1] / l, (s * d[2]) / big[2] / l], PART.mirror, [0, 0, 0]);
      }),
    );
    for (let j = 1; j <= m; j++) for (let i = 1; i <= n; i++) face(at[j - 1][i - 1], at[j - 1][i], at[j][i], at[j][i - 1]);
  }
}

const built = {};
/** One body as flat lists: position, normal, part, mark (see fleet.js) and index. */
export function carBody(name, level) {
  const key = `${name} ${level}`;
  if (!built[key]) {
    const m = maker(),
      b = BODIES[name],
      skin = shell(m, b, level);
    wheels(m, b, level);
    if (level === LEVEL.near) mirrors(m, b, skin);
    built[key] = m.o;
  }
  return built[key];
}

/** How many of a hundred cars have a paint. */
export const PAINTS = {
  white: { color: '#e9eae8', share: 26 },
  silver: { color: '#b4b8bb', share: 18 },
  gray: { color: '#5d6267', share: 22 },
  black: { color: '#15171a', share: 21 },
  blue: { color: '#1f3350', share: 10 },
  red: { color: '#5e1519', share: 3 },
};
/** c: a number of the car, 0 to 1. */
export function paintFor(c) {
  let k = c * 100;
  return (Object.values(PAINTS).find((p) => (k -= p.share) < 0) || PAINTS.white).color;
}
/** The bodies there are for each kind of the traffic, with how many of a hundred. */
const KINDS = [[['sedan', 66], ['hatch', 34]], [['suv', 100]], [['pickup', 55], ['van', 45]], [['bus', 100]]];
export function bodyFor(kind, c) {
  let k = ((c * 7.13) % 1) * 100;
  return (KINDS[kind].find((p) => (k -= p[1]) < 0) || KINDS[kind][0])[0];
}

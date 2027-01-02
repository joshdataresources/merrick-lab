// The kinds of trees on the map: round ones, birches, firs and umbrella pines, each one shape with its trunk, its limbs and its
// leaves, in its own colors. Across, 1 is the radius of the crown. Up, 1 is the height of the tree, so one shape fits every size.
// All of it is made here. What a tree is comes from where it stands, so it stays what it is when the board changes.
import THREE from '../three-global.js';
import { dice } from './dice.js';
import { shared } from './shared.js';

/** How many of a hundred are which, away from the streets. Along a street and on a plaza all of them are round. A look. */
export const SHARE = { maple: 30, oak: 26, birch: 16, fir: 16, pine: 12 };
const ROUND = ['maple', 'oak'],
  BARK = { maple: '#6f4a33', oak: '#6a4a38', birch: '#e9ebe6', fir: '#5b3d2e', pine: '#96583a' },
  LEAF = { birch: ['#8cc63f', '#5cae4e'], fir: ['#2c6b4b', '#1c4a39'], pine: ['#6aa53a', '#3f7a34'] },
  SQUAT = 0.44; // about how wide a crown is to one side, against its height, so a ball is round

/** Two numbers of its own for each tree, from 0 to 1, by where it stands. */
export function own([x, y]) {
  const at = (a, b) => { const v = Math.sin(Math.round(x) * a + Math.round(y) * b) * 43758.5453; return v - Math.floor(v); }; // prettier-ignore
  return [at(12.9898, 78.233), at(39.346, 11.135)];
}
/** What kind a tree is. round: it stands where only round ones do. */
export function kindOf(tree, round) {
  const [a] = own(tree);
  if (round) return ROUND[a < 0.5 ? 0 : 1];
  let left = a * 100;
  for (const k in SHARE) if ((left -= SHARE[k]) < 0) return k;
  return ROUND[0];
}

/** Collects triangles with a color at each corner. */
function maker() {
  const p = [],
    n = [],
    col = [],
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    tone = {},
    of = (hex) => (tone[hex] = tone[hex] || new THREE.Color(hex)),
    put = (at, normal, [hex, k]) => {
      const c = of(hex);
      p.push(...at);
      n.push(...normal);
      col.push(c.r * k, c.g * k, c.b * k);
    };
  return {
    /** One flat triangle. paint: [a color, how bright] for each corner. */
    tri(A, B, C, paint) {
      a.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
      b.set(C[0] - A[0], C[1] - A[1], C[2] - A[2]);
      const q = a.cross(b).normalize().toArray();
      [A, B, C].forEach((v, i) => put(v, q, paint[i]));
    },
    /** A round thing around a point, as wide and as high as it says. */
    ball([x, y, z], wide, high, fine, hex) {
      const at = new THREE.IcosahedronGeometry(1, fine).attributes.position;
      for (let i = 0; i < at.count; i++) {
        const [u, v, w] = [at.getX(i), at.getY(i), at.getZ(i)],
          // wider above than below, like an egg on its tip
          r = wide * (1 + 0.16 * v);
        a.set(u / r, v / high, w / r).normalize();
        put([x + u * r, y + v * high, z + w * r], a.toArray(), [hex, 0.82 + 0.3 * (v * 0.5 + 0.5)]);
      }
    },
    /** A limb or a trunk from one point to another, r wide at each. */
    limb(A, B, r0, r1, hex, sides = 4) {
      const ring = (P, r) => Array.from({ length: sides }, (_, i) => { const t = (i / sides) * 6.2832; return [P[0] + Math.cos(t) * r, P[1], P[2] + Math.sin(t) * r]; }), // prettier-ignore
        [lo, hi] = [ring(A, r0), ring(B, r1)],
        c = [hex, 1];
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.tri(lo[i], hi[i], lo[j], [c, c, c]);
        this.tri(lo[j], hi[i], hi[j], [c, c, c]);
      }
    },
    /** Adds what is in a shape already, moved and painted. */
    add(g, move, hex) {
      const { position: q, normal: m, color } = g.attributes,
        ix = g.index ? g.index.array : Array.from({ length: q.count }, (_, i) => i);
      for (const i of ix) {
        a.fromBufferAttribute(m, i);
        a.set(a.x / move.r, a.y / move.h, a.z / move.r).normalize();
        put([q.getX(i) * move.r, move.y + q.getY(i) * move.h, q.getZ(i) * move.r], a.toArray(), [hex, color ? color.getX(i) : 1]);
      }
    },
    done: () => shared({ position: [3, p], normal: [3, n], color: [3, col] }),
  };
}

/** A trunk that goes wider into the ground. */
function trunk(m, top, w, hex, fine) {
  const sides = fine ? 7 : 4;
  m.limb([0, 0, 0], [0, 0.07, 0], w * 1.8, w * 1.05, hex, sides);
  m.limb([0, 0.07, 0], [0, top, 0], w * 1.05, w * 0.7, hex, sides);
}

/** A round crown on a short trunk. crown: its shape, from -1 to 1 each way. It fills 0.38 to 1.02 of the height, as in the Rhino model. */
export function round(kind, crown, hex, fine) {
  const m = maker();
  trunk(m, 0.52, 0.078, BARK[kind], fine);
  m.add(crown, { r: 0.975, y: 0.7, h: 0.32 }, hex);
  return m.done();
}

/** A birch: a thin white trunk, and a few small crowns shaped like eggs at the ends of its limbs. */
function birch(fine) {
  const m = maker(),
    r = dice(23),
    turn = (i) => i * 2.4 + 0.5 * r();
  trunk(m, 0.86, 0.045, BARK.birch, fine);
  const eggs = [[0, 0.98, 0, 0.33], ...Array.from({ length: fine ? 6 : 4 }, (_, i) => { const t = turn(i), far = 0.5 - 0.035 * i; return [Math.cos(t) * far, 0.52 + 0.062 * i * (fine ? 1 : 1.5), Math.sin(t) * far, 0.34 - 0.012 * i]; })]; // prettier-ignore
  eggs.forEach(([x, y, z, big], i) => {
    if (i) m.limb([0, y - 0.15, 0], [x * 0.92, y - 0.02, z * 0.92], 0.024, 0.018, BARK.birch, 3);
    m.ball([x, y, z], big, big * SQUAT * 1.32, fine ? 2 : 0, LEAF.birch[i % 2]);
  });
  return m.done();
}

/** A fir: one skirt of branches over the other, each with points that hang down, up to a thin tip. */
function fir(fine) {
  const m = maker(),
    r = dice(7),
    rows = fine ? 7 : 4,
    points = fine ? 9 : 6,
    [light, dark] = LEAF.fir;
  trunk(m, 0.3, 0.075, BARK.fir, fine);
  m.limb([0, 0.95, 0], [0, 1.2, 0], 0.03, 0.004, light, 3);
  for (let k = 0; k < rows; k++) {
    const s = k / (rows - 1),
      low = 0.13 + 0.83 * s ** 0.93,
      high = Math.min(1.16, low + 0.3 - 0.1 * s),
      wide = 0.84 * (1 - s) ** 0.85 + 0.13,
      turn = k * 0.9,
      rim = Array.from({ length: points * 2 }, (_, i) => {
        const tip = i % 2 === 0,
          t = (i / (points * 2)) * 6.2832 + turn,
          far = wide * (tip ? 0.92 + 0.16 * r() : 0.56);
        return [Math.cos(t) * far, low + (tip ? -0.014 - 0.03 * r() : 0.045), Math.sin(t) * far];
      });
    rim.forEach((A, i) => {
      const B = rim[(i + 1) % rim.length],
        [p, q] = i % 2 === 0 ? [1.18, 0.72] : [0.72, 1.18];
      m.tri([0, high, 0], B, A, [[light, 0.8], [light, q], [light, p]]);
      m.tri([0, low + 0.09, 0], A, B, [[dark, 0.55], [dark, 0.9], [dark, 0.9]]);
    });
  }
  return m.done();
}

/** An umbrella pine: a tall brown trunk, and flat pads of needles at the ends of its limbs, the largest on top. */
function pine(fine) {
  const m = maker(),
    r = dice(31),
    [light, dark] = LEAF.pine,
    edge = fine ? 11 : 6;
  trunk(m, 0.93, 0.07, BARK.pine, fine);
  const pads = [[0, 0.98, 0, 0.62], [0.42, 0.83, 0.16, 0.42], [-0.38, 0.77, 0.26, 0.42], [-0.06, 0.68, -0.48, 0.38], [0.44, 0.57, -0.14, 0.3]].slice(0, fine ? 5 : 4); // prettier-ignore
  pads.forEach(([x, y, z, big], i) => {
    if (i) m.limb([0, y - 0.11, 0], [x, y - 0.01, z], 0.034, 0.022, BARK.pine, 3);
    const thick = big * SQUAT * 0.62,
      ring = (share, up, rough) => Array.from({ length: edge }, (_, j) => { const t = (j / edge) * 6.2832 + i, far = big * share * (1 + rough * (r() - 0.5)); return [x + Math.cos(t) * far, y + up * thick + rough * 0.05 * (r() - 0.5), z + Math.sin(t) * far]; }), // prettier-ignore
      [out, mid] = [ring(1, -0.5, 0.34), ring(0.62, 0.42, 0.16)],
      top = [x, y + thick * 0.72, z];
    for (let j = 0; j < edge; j++) {
      const l = (j + 1) % edge,
        k = j % 2 ? 1.06 : 0.9; // a bunch of needles beside another one
      m.tri(top, mid[l], mid[j], [[light, 1.16 * k], [light, 1.08 * k], [light, 1.08 * k]]);
      m.tri(mid[j], mid[l], out[j], [[light, 1.04 * k], [light, 1.04 * k], [light, 0.72 * k]]);
      m.tri(mid[l], out[l], out[j], [[light, 1.04 * k], [light, 0.72 * k], [light, 0.72 * k]]);
      m.tri([x, y - 0.1 * thick, z], out[j], out[l], [[dark, 0.55], [dark, 0.72], [dark, 0.72]]);
    }
  });
  return m.done();
}
/** The ones that are not round, by name. fine: for close by. */
export const MADE = { birch, fir, pine };

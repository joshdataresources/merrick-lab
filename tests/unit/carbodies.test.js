import { describe, expect, it } from 'vitest';
import { BODIES, bodyFor, carBody, LEVEL, PART, PAINTS, paintFor } from '../../src/life/carbodies.js';

const NAMES = Object.keys(BODIES),
  LEVELS = Object.entries(LEVEL);
/** The corners of a body: { x, y, z, part }. */
const corners = ({ position: p, part }) => part.map((k, i) => ({ x: p[i * 3], y: p[i * 3 + 1], z: p[i * 3 + 2], part: k }));
const range = (list, k) => [Math.min(...list.map((c) => c[k])), Math.max(...list.map((c) => c[k]))];

describe('the bodies of the cars', () => {
  for (const name of NAMES)
    for (const [key, level] of LEVELS)
      it(`${name}, ${key}: stands on its wheels, is as long as the traffic thinks and light enough`, () => {
        const body = carBody(name, level),
          all = corners(body),
          skin = all.filter((c) => c.part === PART.skin),
          { long, wide } = BODIES[name];
        expect(range(all.filter((c) => c.part === PART.tire), 'y')[0]).toBeCloseTo(0, 1);
        expect(range(skin, 'y')[0]).toBeGreaterThan(0.6);
        const [x0, x1] = range(skin, 'x');
        expect(x1 - x0).toBeCloseTo(long, 1);
        expect(x1 + x0).toBeCloseTo(0, 1);
        const [z0, z1] = range(all.filter((c) => c.part !== PART.mirror), 'z');
        expect(z1).toBeLessThanOrEqual(wide / 2 + 0.02);
        expect(z0).toBeCloseTo(-z1, 2);
        expect(body.index.length / 3).toBeLessThan({ near: 7000, far: 1150, parked: 560 }[key]);
      });

  it('face outward, with normals that agree with their faces', () => {
    for (const name of NAMES)
      for (const [key, level] of LEVELS) {
        const { position: p, normal: n, index } = carBody(name, level);
        let against = 0;
        for (let i = 0; i < index.length; i += 3) {
          const [a, b, c] = [0, 1, 2].map((k) => index[i + k] * 3),
            u = [0, 1, 2].map((k) => p[b + k] - p[a + k]),
            v = [0, 1, 2].map((k) => p[c + k] - p[a + k]),
            f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
            l = Math.hypot(...f);
          if (l < 1e-5) continue;
          const m = [0, 1, 2].map((k) => n[a + k] + n[b + k] + n[c + k]);
          if ((f[0] * m[0] + f[1] * m[1] + f[2] * m[2]) / l < 0) against++;
        }
        expect(against / (index.length / 3), `${name} ${key}`).toBeLessThan(0.01);
        for (let i = 0; i < n.length; i += 3) expect(Math.hypot(n[i], n[i + 1], n[i + 2])).toBeCloseTo(1, 2);
      }
  });

  it('are cut out around their wheels', () => {
    for (const name of NAMES) {
      const { axles, r } = BODIES[name],
        skin = corners(carBody(name, LEVEL.near)).filter((c) => c.part === PART.skin);
      for (const x of axles) {
        expect(skin.filter((c) => Math.hypot(c.x - x, c.y - r) < r + 0.1), `${name} at ${x}`).toEqual([]);
        // and the edge follows the wheel, it is not just higher there
        const edge = skin.filter((c) => { const d = Math.hypot(c.x - x, c.y - r); return c.y > r && d < r + 0.45; });
        expect(edge.length).toBeGreaterThan(12);
      }
    }
  });

  it('are round: hardly any of a body faces straight ahead, up or sideways', () => {
    for (const name of ['sedan', 'hatch', 'suv', 'pickup']) {
      const { normal: n, part } = carBody(name, LEVEL.near);
      let skin = 0,
        straight = 0;
      part.forEach((k, i) => {
        if (k !== PART.skin) return;
        skin++;
        if (Math.max(...[0, 1, 2].map((j) => Math.abs(n[i * 3 + j]))) > 0.9999) straight++;
      });
      expect(straight / skin, name).toBeLessThan(0.12);
    }
  });

  it('have a hood, a windshield that leans back, and a roof', () => {
    for (const name of ['sedan', 'hatch', 'suv', 'pickup', 'van']) {
      const { top, glass } = BODIES[name],
        [hi, lo] = glass.front;
      expect(lo - hi, name).toBeGreaterThan(1.8);
      const at = (x) => top.reduce((a, q) => (Math.abs(q[0] - x) < Math.abs(a[0] - x) ? q : a))[1];
      expect(at(hi), name).toBeGreaterThan(at(lo) + 0.8);
      expect(at(lo), name).toBeGreaterThan(top[top.length - 1][1]);
    }
  });
});

describe('the paint of the cars', () => {
  it('is what one sees on a street: white, silver, gray, black, dark blue and rarely dark red', () => {
    expect(Object.values(PAINTS).reduce((a, p) => a + p.share, 0)).toBe(100);
    expect(Object.keys(PAINTS)).toEqual(['white', 'silver', 'gray', 'black', 'blue', 'red']);
    expect(PAINTS.red.share).toBeLessThanOrEqual(5);
    const seen = {};
    for (let i = 0; i < 1000; i++) {
      const p = paintFor((i + 0.5) / 1000);
      seen[p] = (seen[p] || 0) + 1;
    }
    for (const { color, share } of Object.values(PAINTS)) expect(seen[color] / 10).toBeCloseTo(share, 0);
  });

  it('and the body stay the same for a car, and fit the room the traffic gives it', () => {
    const long = [15.5, 15.8, 19, 38];
    for (const kind of [0, 1, 2, 3])
      for (let i = 0; i < 50; i++) {
        const b = bodyFor(kind, i / 50);
        expect(b).toBe(bodyFor(kind, i / 50));
        expect(BODIES[b].long).toBeLessThanOrEqual(long[kind] + 0.01);
      }
    const seen = new Set([0, 1, 2, 3].flatMap((k) => Array.from({ length: 50 }, (_, i) => bodyFor(k, i / 50))));
    expect([...seen].sort()).toEqual(Object.keys(BODIES).sort());
  });
});

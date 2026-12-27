import { describe, expect, it } from 'vitest';
import design from '../../src/data/design.json';
import { PLACES } from '../../src/layout/stays.js';
import { landmark } from '../../src/look/landmarks.js';
import { PALETTE, TOWN } from '../../src/look/palette.js';
import { facing } from '../../src/scene/facing.js';
import { pairs } from '../../src/layout/clip.js';
import { inside } from '../../src/layout/edits.js';

const named = design.stays.filter((s) => s.is),
  parts = new Map(named.map((s) => [s.is, landmark(s.is, s.f)])),
  span = (list, k) => { const v = list.flatMap((q) => q.p.map((c) => c[k])); return [Math.min(...v), Math.max(...v)]; }, // prettier-ignore
  solid = (list) => list.filter((q) => !q.thin);

/** ft from a point to an outline. 0 in it. */
function away([x, y], ring) {
  if (inside([ring], [x, y])) return 0;
  return Math.min(
    ...ring.map((a, i) => {
      const b = ring[(i + 1) % ring.length],
        [dx, dy] = [b[0] - a[0], b[1] - a[1]],
        t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
    }),
  );
}

describe('the buildings that stay', () => {
  it('are the ones in the pictures, the firehouse, and the plain one next to the church', () => {
    expect(named.map((s) => s.is)).toEqual(['school', 'clinic', 'plain', 'chapel', 'firehouse', 'church', 'library']);
    expect(Object.keys(PLACES)).not.toContain('plain');
  });

  it('are flat parts with a surface that has a color in both looks', () => {
    for (const [is, list] of parts) {
      expect(list.length, is).toBeGreaterThan(20);
      for (const { m, p } of list) {
        expect([is, m, !!TOWN.civic[m], !!PALETTE[m]]).toEqual([is, m, true, true]);
        const n = facing(p);
        expect(Math.hypot(...n), `${is} ${m} has a size`).toBeGreaterThan(0.5);
        for (const q of p) expect(Math.abs(q.reduce((a, v, i) => a + (v - p[0][i]) * n[i], 0)), `${is} ${m} is flat`).toBeLessThan(0.06);
      }
    }
  });

  it('stand on the ground they have in the design. Only the two porches, the canopy and the steps reach a little further', () => {
    const far = { library: 15, church: 3, clinic: 3.6 }; // the clinic's curve is round here, and has bands around it
    for (const s of named) {
      const rings = s.p.map((q) => pairs(q[0]));
      for (const { m, p } of solid(parts.get(s.is))) for (const q of p) expect(Math.min(...rings.map((r) => away(q, r))), `${s.is} ${m} ${q}`).toBeLessThan(far[s.is] ?? 1.7);
      // and they fill it. The church has its porch in the middle, so the corner where the tower of the design stood is free
      for (const k of [0, 1]) {
        const v = rings.flat().map((c) => c[k]),
          [a, b] = span(solid(parts.get(s.is)), k);
        expect(Math.abs(a - Math.min(...v)), `${s.is} ${k}`).toBeLessThan({ library: 15, church: 14 }[s.is] ?? 3.7);
        expect(Math.abs(b - Math.max(...v)), `${s.is} ${k}`).toBeLessThan({ library: 15, church: 14 }[s.is] ?? 3.7);
      }
    }
  });

  it('are as high as in the design, but for the school, which has flat roofs, and the tower of the white church', () => {
    const top = (is) => span(parts.get(is), 2)[1],
      drawn = (is) => Math.max(...design.stays.find((s) => s.is === is).f.flatMap(([, f]) => f.filter((_, i) => i % 3 === 2))) / 10;
    for (const is of ['clinic', 'plain', 'firehouse', 'church', 'library']) expect(Math.abs(top(is) - drawn(is)), is).toBeLessThan(0.4);
    expect(top('school')).toBeLessThan(drawn('school'));
    expect(top('chapel')).toBeCloseTo(65);
  });

  it('have walls that face away from the middle of the wall they are on, so nothing is seen from behind', () => {
    // every part that lies on a wall is in front of a solid one that faces the same way
    for (const [is, list] of parts) {
      const walls = solid(list).map(({ p }) => ({ p, n: facing(p) })).filter(({ n }) => Math.abs(n[2]) < 0.05); // prettier-ignore
      for (const { m, p } of list.filter((q) => q.thin)) {
        const n = facing(p),
          c = [0, 1, 2].map((k) => p.reduce((a, q) => a + q[k], 0) / p.length),
          near = walls.some((w) => {
            const d = c.reduce((a, v, k) => a + (v - w.p[0][k]) * w.n[k], 0);
            return w.n.reduce((a, v, k) => a + v * n[k], 0) > 0.99 && d > -0.05 && d < 1.2;
          });
        expect(near, `${is} ${m} ${c.map((v) => v.toFixed(1))}`).toBe(true);
      }
    }
  });

  it('are the same every time', () => {
    for (const s of named) expect(landmark(s.is, s.f)).toEqual(parts.get(s.is));
  });
});

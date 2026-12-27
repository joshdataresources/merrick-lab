import { describe, expect, it } from 'vitest';
import { pairs } from '../../src/layout/clip.js';
import { sidewalks } from '../../src/life/crowd.js';
import { amid, atEdge, besideLines, inHall, lamps, onPlatform } from '../../src/life/posts.js';
import { ground, roadsFrom } from '../../src/life/roads.js';
import { AWAY, lampCells, PER } from '../../src/look/lampcells.js';
import { NIGHT } from '../../src/look/night.js';
import { dark, H, late, light, W } from '../../src/look/sky.js';
import { goneAt, lateness, nightAt } from '../../src/look/sun.js';
import { data } from './helpers.js';

const shapes = (k) => data.land[k].map((p) => p.map(pairs)),
  walk = ground([...shapes('walk'), ...shapes('brick')]),
  drive = ground([...shapes('road'), ...shapes('bike')]),
  base = data.base.map((v) => v / 10),
  roads = roadsFrom(data.ways, base, ground(shapes('road'))),
  street = lamps(roads.streets, sidewalks(roads, walk), { walk, drive }, []);

describe('small lamps', () => {
  const LAWN = [[0, 0], [70, 0], [70, 110], [0, 110]];

  it('stand beside a lawn on the side where the path is, in even steps', () => {
    const at = besideLines([LAWN], { out: 2, apart: 45, near: 20, free: ([x, y]) => (x < 0 || x > 70 || y < 0 || y > 110 ? 5 : null) });
    expect(at.length).toBeGreaterThan(5);
    for (const [x, y, h] of at) {
      expect(h).toBe(5);
      expect(Math.max(-x, x - 70, -y, y - 110)).toBeCloseTo(2, 6);
    }
    for (const [i, a] of at.entries()) for (const b of at.slice(i + 1)) expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(20);
  });

  it('go to the other side of the line where there is no room, and nowhere when there is none at all', () => {
    const at = besideLines([LAWN], { out: 2, apart: 45, near: 20, free: ([x, y]) => (x > 0 && x < 70 && y > 0 && y < 110 ? 5 : null) });
    expect(at.length).toBeGreaterThan(3);
    for (const [x, y] of at) expect(Math.min(x, 70 - x, y, 110 - y)).toBeCloseTo(2, 6);
    expect(besideLines([LAWN], { out: 2, apart: 45, near: 20, free: () => null })).toEqual([]);
  });

  it('are the same whichever way round a lawn is drawn, and only stand once beside two that are drawn twice', () => {
    const o = { out: 2, apart: 45, near: 20, free: ([x, y]) => (x < 0 || x > 70 || y < 0 || y > 110 ? 5 : null) },
      key = (l) => l.map((p) => p.map((v) => v.toFixed(3)).join()).sort();
    expect(key(besideLines([[...LAWN].reverse()], o))).toEqual(key(besideLines([LAWN], o)));
    expect(besideLines([LAWN, LAWN], o)).toHaveLength(besideLines([LAWN], o).length);
  });

  it('stay out of the middle of a plaza, also where it is drawn in two pieces', () => {
    const halves = [[[0, 0], [40, 0], [40, 90], [0, 90]], [[40, 0], [80, 0], [80, 90], [40, 90]]],
      open = ([x, y]) => x > 0 && x < 80 && y > 0 && y < 90,
      free = (p) => (open(p) ? 5 : null),
      o = { out: 2, apart: 34, near: 22 };
    // the line between the two halves is no edge
    expect(besideLines(halves, { ...o, free }).some(([x]) => x > 30 && x < 50)).toBe(true);
    const at = besideLines(halves, { ...o, free: (p) => (atEdge(p, open) ? free(p) : null) });
    expect(at.length).toBeGreaterThan(5);
    for (const [x, y] of at) expect(Math.min(x, 80 - x, y, 90 - y)).toBeCloseTo(2, 6);
  });

  it('can tell the middle of a narrow path from the side of a wide one', () => {
    const path = (wide) => ([x]) => x > 0 && x < wide;
    expect(amid([6, 0], path(12))).toBe(true);
    expect(amid([6, 0], path(40))).toBe(false);
    expect(amid([20, 0], path(40))).toBe(false);
  });

  it('stand along an edge that is drawn in short pieces, and still not too close to each other', () => {
    const cut = [[0, 0], [16, 0], [32, 0], [48, 0], [64, 0], [80, 0], [80, 9], [0, 9]],
      o = { out: 2, apart: 34, near: 22, free: ([, y]) => (y < 0 ? 5 : null) };
    expect(besideLines([cut], o)).toEqual([]);
    const at = besideLines([cut], { ...o, least: 12 });
    expect(at.length).toBeGreaterThan(1);
    for (const [i, a] of at.entries()) for (const b of at.slice(i + 1)) expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThanOrEqual(22);
  });

  it('line the middle of the platform', () => {
    const at = onPlatform({ x: [175, 860], y: [-339, -318], h: 20 });
    expect(at.length).toBeGreaterThan(8);
    for (const [x, y, h] of at) {
      expect([x > 175 && x < 860, y, h]).toEqual([true, -328.5, 20]);
    }
    for (let i = 1; i < at.length; i++) expect(at[i][0] - at[i - 1][0]).toBeCloseTo(at[1][0] - at[0][0], 6);
  });

  it('hang from the ceiling of a hall in rows, and not where the ceiling is low', () => {
    const at = inHall({ x: [0, 200], y: [0, 90], h: 1 }, ([x]) => (x < 60 ? 12 : x < 120 ? 28 : 33));
    expect(at.length).toBeGreaterThan(3);
    expect(new Set(at.map(([, y]) => y)).size).toBe(2);
    for (const [x, y, h, top] of at) expect([x > 60 && x < 200, y > 0 && y < 90, h, top]).toEqual([true, true, 1, x < 120 ? 28 : 33]);
  });
});

describe('the last light of the day', () => {
  it('goes fast after sunset, so 3 degrees under the horizon it is blue hour, and never goes back', () => {
    expect([goneAt(5), goneAt(0), goneAt(-6), goneAt(-30)]).toEqual([0, 0, 1, 1]);
    expect(goneAt(-3)).toBeGreaterThan(0.75);
    for (let up = 0; up > -6; up -= 0.25) {
      expect(goneAt(up - 0.25)).toBeGreaterThanOrEqual(goneAt(up));
      expect(goneAt(up)).toBeGreaterThanOrEqual(nightAt(up));
    }
  });
});

describe('the lamps that light a patch of ground', () => {
  const list = street.map(([x, y]) => ({ at: [x, y], reach: NIGHT.lamp.reach, high: NIGHT.lamp.high })),
    { cols, rows, of } = lampCells(list, base);

  it('are all there: what is left out would not be seen', () => {
    // how much of the light under a lamp gets to a point, as in the shader
    const from = (l, [x, y]) => {
      const d = Math.hypot(l.at[0] - x, l.at[1] - y);
      return d < l.reach ? (l.high ** 2 / (d * d + l.high ** 2)) * AWAY(d / l.reach) : 0;
    };
    let most = 0;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const mine = new Set(of.slice((j * cols + i) * PER, (j * cols + i + 1) * PER));
        for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) {
          const p = [base[0] + ((i + u) * (base[2] - base[0])) / cols, base[1] + ((j + v) * (base[3] - base[1])) / rows];
          most = Math.max(most, list.reduce((a, l, k) => a + (mine.has(k) ? 0 : from(l, p)), 0));
        }
      }
    expect(most).toBeLessThan(0.02);
  });

  it('come without gaps, so the shader can stop at the first empty place', () => {
    for (let c = 0; c < cols * rows; c++) {
      const l = [...of.slice(c * PER, (c + 1) * PER)],
        n = l.filter((v) => v >= 0).length;
      expect(l.slice(0, n).every((v) => v >= 0)).toBe(true);
    }
  });
});

describe('the sky after the sun is down', () => {
  const land = [0.2, 0.2, 0.18],
    at = (s, i, j) => [...s.sky.slice((j * W + i) * 4, (j * W + i) * 4 + 3)];

  it('gets later from sunset on, and is as dark as it gets when the sun is 12 degrees under the horizon', () => {
    expect([10, 0, -2].map(lateness)).toEqual([0, 0, 0]);
    expect([-12, -30].map(lateness)).toEqual([1, 1]);
    expect(lateness(-5)).toBeGreaterThan(0);
    expect(lateness(-5)).toBeLessThan(lateness(-8));
  });

  it('is warm where the sun went down, blue overhead, and never black', () => {
    const dusk = late(land, 1, [1, 0, 0], 0),
      sunset = at(dusk, W / 2, H / 2 + 1),
      behind = at(dusk, 0, H / 2 + 1),
      top = at(dusk, W / 2, H - 1);
    expect(sunset[0]).toBeGreaterThan(1.5 * sunset[2]);
    expect(sunset[0]).toBeGreaterThan(2 * behind[0]);
    expect(top[2]).toBeGreaterThan(2 * top[0]);
    for (const s of [late(land, 1, [1, 0, 0], 1), dark(land, 1)]) {
      expect(Math.min(...at(s, 40, H - 1))).toBeGreaterThan(0.008);
      // a faint glow over the horizon
      expect(at(s, 40, H / 2 + 1)[0]).toBeGreaterThan(2 * at(s, 40, H - 1)[0]);
    }
    expect([...late(land, 1, [1, 0, 0], 1).sky]).toEqual([...dark(land, 1).sky]);
  });

  it('still leaves the lamps to light the streets: less of it than under a lamp', () => {
    const n = dark(land, 1);
    expect(Math.max(...n.up)).toBeLessThan(NIGHT.lamp.bright * 0.2);
    expect(light([0, 1, 0], land, 4).up[2]).toBeGreaterThan(0);
  });
});

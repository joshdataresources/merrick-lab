import { describe, expect, it } from 'vitest';
import data from '../../src/data/design.json';
import { minus, overlap, pairs, polyArea } from '../../src/layout/clip.js';
import { inside } from '../../src/layout/edits.js';
import { readDesign, readGrid, isInfield } from '../../src/layout/design.js';

const plan = readDesign(data);

describe('the design from the Blender model', () => {
  it('has the buildings, the three parking decks and the seven surface lots, and no rings', () => {
    expect(plan.filter((b) => !b.deck && !b.lot)).toHaveLength(97);
    expect(plan.filter((b) => b.lot)).toHaveLength(7);
    expect(plan.filter((b) => b.deck).map((b) => b.name)).toEqual(['Two-level parking deck', 'Parking deck with homes', 'Long garage']);
    for (const b of data.buildings) expect(b, b.n).not.toHaveProperty('ring');
  });

  it('stacks floors with no gaps and nothing above the building height', () => {
    for (const b of plan.filter((p) => !p.lot)) {
      expect(Math.min(...b.layers.map((l) => l.y0)), b.name).toBe(0);
      expect(Math.max(...b.layers.map((l) => l.y1)), b.name).toBeCloseTo(b.H, 5);
      for (const l of b.layers) {
        expect(l.y1, b.name).toBeGreaterThan(l.y0);
        if (l.y0 > 0) expect(b.layers.some((m) => Math.abs(m.y1 - l.y0) < 0.5), `${b.name} at ${l.y0}`).toBe(true);
      }
    }
  });

  it('keeps the heights in the model', () => {
    const tallest = plan.reduce((a, b) => (b.H > a.H ? b : a));
    expect([tallest.name, tallest.H, tallest.floors]).toEqual(['T-5', 128.2, 11]);
    expect(plan.find((b) => b.name === 'Park West, lot 1').floors).toBe(8);
  });
});

describe('simple boxes', () => {
  const edges = (p) => p[0].map((a, i) => [a, p[0][(i + 1) % p[0].length]]);
  const homes = plan.filter((b) => !b.deck && !b.lot);

  it('has no cut corners, window bays or small jogs', () => {
    for (const b of homes)
      for (const l of b.layers)
        for (const p of l.polys) {
          for (const [[x0, y0], [x1, y1]] of edges(p)) {
            const long = Math.hypot(x1 - x0, y1 - y0),
              off = Math.min(Math.abs(x1 - x0), Math.abs(y1 - y0)) / long;
            expect(long, b.name).toBeGreaterThan(4);
            // a wall at about 45 degrees and shorter than a building front is a cut corner
            if (long > 11 && long < 50) expect(off, `${b.name}, ${long.toFixed(0)} ft wall`).toBeLessThan(0.5);
          }
        }
  });

  it('gives every small building the same floor all the way up', () => {
    for (const b of homes.filter((h) => polyArea(h.layers[0].polys[0]) < 6000 && h.layers[0].polys.length === 1)) {
      expect(b.layers, b.name).toHaveLength(b.floors);
      for (const l of b.layers) expect(l.polys, b.name).toEqual(b.layers[0].polys);
      expect(b.layers[0].polys[0][0].length, b.name).toBeLessThan(6);
    }
  });

  it('still steps the bigger buildings in height', () => {
    const t5 = plan.find((b) => b.name === 'T-5');
    expect(new Set(t5.layers.filter((l) => l.roof).map((l) => l.y1))).toEqual(new Set([105.6, 117, 128.2]));
  });
});

describe('the lots, from the regulating plan', () => {
  it('has the whole plan, by zone', () => {
    const n = (z) => data.lots.filter((l) => l.z === z).length;
    expect(data.lots.length).toBeGreaterThan(550);
    // nothing past the edge of the model
    const [x0, y0, x1, y1] = data.base;
    for (const l of data.lots) for (let i = 0; i < l.p.length; i += 2) expect(l.p[i] > x0 - 15 && l.p[i] < x1 + 15 && l.p[i + 1] > y0 - 15 && l.p[i + 1] < y1 + 15).toBe(true);
    expect([n('T3') > 45, n('T4') > 30, n('T5') > 55, n('deck')]).toEqual([true, true, true, 4]);
  });

  it('are whole shapes that do not lie over each other or over the main streets', () => {
    const feet = readGrid(data).map((c) => c.foot);
    for (const f of feet) expect(polyArea(f[0])).toBeGreaterThan(350);
    const near = feet.filter((_, i) => data.lots[i].z !== 'T2');
    near.forEach((f, i) => near.forEach((g, j) => i < j && expect(overlap(f, g), `${i} ${j}`).toBeLessThan(40)));
    const main = [[[[-40, 800], [0, 800], [0, 1200], [-40, 1200]]], [[[-700, -540], [700, -540], [700, -460], [-700, -460]]]]; // Merrick Ave, Sunrise Hwy
    for (const f of feet) expect(overlap(f, main)).toBe(0);
  });

  it('have the line around the transect', () => {
    expect(data.edge.length).toBe(1); // all in one piece, over the streets between its lots
    expect(Math.max(...data.edge.map((p) => polyArea(p.map(pairs))))).toBeGreaterThan(1_000_000);
  });

  it('puts every building on the plan on at least one lot', () => {
    const off = plan.filter((b) => !b.on.length).map((b) => b.name);
    expect(off).toEqual([]);
  });

  it('agrees with the model about which zone the main blocks are in', () => {
    const zones = (name) => new Set(plan.filter((b) => b.name.startsWith(name)).map((b) => b.on.some((i) => ['T5', 'mix'].includes(data.lots[i].z))));
    for (const name of ['Park East', 'Park Central', 'Park West', 'Station West', 'Boulevard', 'Grocery', 'T-5']) expect(zones(name), name).toEqual(new Set([true]));
  });
});

describe('the design streets', () => {
  // even-odd test of a point against one polygon with holes, in the design's axes
  const inside = (poly, [x, y]) =>
    poly.reduce((odd, r) => {
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        const [x0, y0, x1, y1] = [r[i], r[i + 1], r[j], r[j + 1]].map((v) => v / 10);
        if (y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) odd = !odd;
      }
      return odd;
    }, false);
  const onRoad = (p) => data.land.road.some((poly) => inside(poly, p));

  it('has the main roads, the streets between the houses, and the road paint', () => {
    expect(onRoad([1000, -490]), 'Sunrise Hwy').toBe(true);
    expect(onRoad([-23, 560]), 'Merrick Ave').toBe(true);
    expect(onRoad([-600, 1243]), 'the street between the townhome rows').toBe(true);
    expect(onRoad([-1200, 155]), 'a neighborhood street').toBe(true);
    expect(onRoad([-1200, 300]), 'a back yard').toBe(false);
    expect(data.paint.white.length).toBeGreaterThan(100);
    expect(data.paint.yellow.length).toBeGreaterThan(50);
  });

  it('leaves no tree standing in a street between the houses', () => {
    let n = 0;
    for (let i = 0; i < data.trees.length; i += 5) {
      const [x, y] = data.trees.slice(i, i + 2);
      if (x < -760 && y > 0 && onRoad([x, y])) n++;
    }
    expect(n).toBe(0);
  });
});

describe('the trees', () => {
  it('are none of them in the air: a raised one is in the main park, on a parking deck or, as in the model, on a house', () => {
    const under = [...data.stays.find((s) => s.main).p.map((p) => p.map(pairs)), ...plan.filter((b) => b.deck).flatMap((b) => b.layers.flatMap((l) => l.polys))],
      house = ([x, y]) => {
        for (let i = 0; i < data.houses.length; i += 15) {
          const [x0, y0, x1, y1] = data.houses.slice(i, i + 4).map((v) => v / 10);
          if (x > x0 - 1 && x < x1 + 1 && y > y0 - 1 && y < y1 + 1) return true;
        }
        return false;
      },
      floating = [];
    for (let i = 0; i < data.trees.length; i += 5) {
      const [x, y, z] = data.trees.slice(i, i + 3);
      if (z > 3 && !house([x, y]) && !under.some((p) => inside(p, [x, y]))) floating.push([x, y, z]);
    }
    expect(floating).toEqual([]);
  });
});

describe('the ball fields', () => {
  it('have two infields of bare ground, and no other paving is one', () => {
    const found = data.land.paving.map((p) => p.map(pairs)).filter(isInfield);
    expect(found.length).toBe(2);
    for (const [out] of found) for (const k of [0, 1]) expect(Math.round(Math.max(...out.map((p) => p[k])) - Math.min(...out.map((p) => p[k])))).toBe(149);
  });
});

describe('the main park', () => {
  it('has its whole raised lawn, also the small pieces along the curved paths', () => {
    const park = data.stays.find((s) => s.main),
      up = park.f.filter(([, f]) => Math.min(f[2], f[5], f[8]) > 100), // higher than 10 ft, in tenths
      on = (f, x, y) => {
        // inside a flat shape, seen from above
        let odd = false;
        for (let i = 0, j = f.length - 3; i < f.length; j = i, i += 3)
          if (f[i + 1] > y !== f[j + 1] > y && x < ((f[j] - f[i]) * (y - f[i + 1])) / (f[j + 1] - f[i + 1]) + f[i]) odd = !odd;
        return odd;
      };
    // the corner by the plaza, where a path curves through the lawn. The park is stretched to its lot, from the station end
    const [x0, x1] = [2730, 5883].map((x) => 5883 - ((5883 - x) * (5883 - 2407)) / (5883 - 2730));
    let all = 0,
      open = 0;
    for (let x = x0 + 21; x < x0 + 1180 * ((5883 - 2407) / (5883 - 2730)); x += 10)
      for (let y = -2537; y < -2150; y += 10) {
        all++;
        if (!up.some(([, f]) => on(f, x, y))) open++;
      }
    expect(x1).toBeCloseTo(5883, 5);
    expect(open / all).toBeLessThan(0.01);
  });

  it('fills its whole lot, with its paths, lawns and trees', () => {
    const lot = data.lots.find((l) => l.main),
      park = data.stays.find((s) => s.main),
      ground = park.p.map((r) => r.map(pairs)),
      edge = [pairs(lot.p)],
      xs = edge[0].map((q) => q[0]),
      ys = edge[0].map((q) => q[1]),
      all = park.f.flatMap(([, f]) => f.filter((_, i) => i % 3 < 2)).map((v) => v / 10),
      [fx, fy] = [0, 1].map((k) => all.filter((_, i) => i % 2 === k));
    expect(ground.reduce((a, q) => a + polyArea(q), 0)).toBeGreaterThan(0.99 * polyArea(edge));
    expect(Math.min(...fx)).toBeCloseTo(Math.min(...xs), 0);
    expect(Math.max(...fy)).toBeCloseTo(Math.max(...ys), 0);
    // its trees moved with it. Before, the drawing and its trees stopped at x 273
    const here = [];
    for (let i = 0; i < data.trees.length; i += 5) {
      const [x, y] = data.trees.slice(i, i + 2);
      if (inside(edge, [x, y])) here.push(x);
    }
    expect(here).toHaveLength(21);
    expect(Math.min(...here)).toBeLessThan(273);
  });
});

describe('the school', () => {
  const lot = data.lots.find((l) => l.n === 'School'),
    school = data.stays[lot.s[0]],
    edge = [pairs(lot.p)],
    side = ([x, y], [a, b], [c, d]) => {
      const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2)));
      return Math.hypot(x - a - t * (c - a), y - b - t * (d - b));
    },
    toEdge = (q) => Math.min(...edge[0].map((a, i) => side(q, a, edge[0][(i + 1) % edge[0].length]))),
    corners = (f) => Array.from({ length: f.length / 3 }, (_, i) => f.slice(i * 3, i * 3 + 3).map((v) => v / 10));

  it('stays on the School lot, and off the house lots beside it', () => {
    const ground = school.p.map((r) => r.map(pairs));
    expect(minus(ground, [edge]).reduce((a, q) => a + polyArea(q), 0)).toBeLessThan(1);
    for (const [, f] of school.f) for (const [x, y] of corners(f)) expect(inside(edge, [x, y]) || toEdge([x, y]) < 0.6, `${x}, ${y}`).toBe(true);
  });

  it('is all there, also the wing at the north end, and the T3 lots beside it keep their front on Merrick Ave', () => {
    // as drawn in the Blender model
    expect(school.p.reduce((a, r) => a + polyArea(r.map(pairs)), 0)).toBeCloseTo(43781, -2);
    const front = data.lots.map((l) => pairs(l.p)).filter((r, k) => data.lots[k].z === 'T3' && r.every(([x, y]) => x > 27 && x < 64 && y > 1160 && y < 1320));
    expect(front).toHaveLength(4);
    for (const r of front) expect(Math.max(...r.map((q) => q[1])) - Math.min(...r.map((q) => q[1]))).toBeGreaterThan(35);
  });
});

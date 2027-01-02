import { describe, expect, it } from 'vitest';
import { overlap, polyArea } from '../../src/layout/clip.js';
import { groundOf, inside } from '../../src/layout/edits.js';
import { flatRoofs, panelsIn, planted, RIM, rimsOf, SOLAR } from '../../src/look/roofs.js';
import { area, on, open, opened } from './helpers.js';

const P = opened().P,
  one = on(P).find((b) => !b.deck && !b.lot && b.fill !== undefined && area(groundOf(b)) > 6000);
const roofing = (b, to) => on(opened({ do: 'roof', id: b.id, to }).P).find((x) => x.id === b.id);

describe('the roof of a building', () => {
  it('can be plain, planted or have solar panels, and changes no height, no floor and no footprint', () => {
    for (const to of ['green', 'solar', 'plain']) {
      const b = roofing(one, to);
      expect(b.roofing).toBe(to);
      expect([b.H, b.floors, b.layers, b.foot]).toEqual([one.H, one.floors, one.layers, one.foot]);
    }
  });

  it('is only a look: the block still goes along with its lot and with the zone, and keeps its roof', () => {
    const b = roofing(one, 'green');
    expect(b.fill).toBe(one.fill);
    const more = on(opened({ do: 'roof', id: one.id, to: 'green' }, { do: 'rule', zone: one.zone, set: { start: one.floors - 1, least: one.floors - 1 } }).P).find((x) => x.id === one.id);
    expect(more.floors).toBe(one.floors - 1);
    expect(more.roofing).toBe('green');
  });

  it('is not for parking, and nothing else can be picked', () => {
    const before = open(),
      deck = on(P).find((b) => b.deck);
    expect(open({ do: 'roof', id: deck.id, to: 'green' })).toEqual(before);
    expect(open({ do: 'roof', id: one.id, to: 'pool' })).toEqual(before);
  });
});

describe('the rim around a flat roof', () => {
  it('runs along the whole edge, and stays on the building', () => {
    for (const b of on(P).filter((m) => !m.deck && !m.lot && m.layers.length)) {
      const top = b.layers.filter((l) => l.roof && l.y1 > b.H - 0.5).flatMap((l) => l.polys),
        rims = rimsOf(b).filter((r) => r.y > b.H - 0.5),
        around = top.flat().reduce((s, r) => s + r.reduce((a, [x, y], i) => a + Math.hypot(r[(i + 1) % r.length][0] - x, r[(i + 1) % r.length][1] - y), 0), 0);
      if (!top.length) continue;
      const size = rims.reduce((s, r) => s + polyArea([r.ring]), 0);
      expect(size, b.name).toBeGreaterThan(0.8 * around * RIM.thick);
      expect(overlap(rims.map((r) => [r.ring]), top), b.name).toBeGreaterThan(0.95 * size);
    }
  });

  it('leaves out the part where a higher floor stands', () => {
    const low = [[[0, 0], [60, 0], [60, 40], [0, 40]]],
      high = [[[0, 0], [30, 0], [30, 40], [0, 40]]],
      b = { layers: [{ y0: 0, y1: 12, polys: [low], roof: true }, { y0: 12, y1: 24, polys: [high], roof: true }] },
      rims = rimsOf(b).filter((r) => r.y === 12);
    expect(rims.length).toBeGreaterThan(0);
    for (const { ring } of rims) expect(Math.min(...ring.map((c) => c[0]))).toBeGreaterThan(29);
    // and the lower roof that is left is what can be planted
    expect(flatRoofs(b).map((r) => Math.round(polyArea(r.poly)))).toEqual([1200, 1200]);
  });
});

describe('solar panels', () => {
  const roof = [[[0, 0], [100, 0], [100, 60], [0, 60]]];
  it('stand in rows inside the rim, face south, and do not lie over each other', () => {
    const all = panelsIn(roof);
    expect(all.length).toBeGreaterThan(80);
    for (const [x, y, dx, dy] of all) {
      expect(inside(roof, [x, y])).toBe(true);
      expect([x > SOLAR.off, x < 100 - SOLAR.off, y > SOLAR.off, y < 60 - SOLAR.off]).toEqual([true, true, true, true]);
      expect(Math.abs(dx)).toBeLessThan(1e-6);
      expect(dy).toBeCloseTo(-1, 6);
    }
    const rows = [...new Set(all.map((p) => p[1].toFixed(2)))];
    expect(rows.length).toBe(Math.floor((60 - 2 * SOLAR.off - 6.5) / SOLAR.every) + 1);
  });

  it('leave room for the machines on the roof', () => {
    const unit = [[40, 20], [55, 20], [55, 35], [40, 35]];
    expect(panelsIn(roof, [unit]).some(([x, y]) => x > 38 && x < 57 && y > 18 && y < 37)).toBe(false);
  });
});

it('plants keep off the rim', () => {
  const [g] = planted([[[0, 0], [60, 0], [60, 40], [0, 40]]]);
  expect(Math.min(...g[0].flat())).toBeGreaterThan(RIM.thick);
});

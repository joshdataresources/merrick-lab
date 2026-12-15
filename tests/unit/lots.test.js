import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { clip, polyArea } from '../../src/layout/clip.js';
import { buildDowntown, buildLot, pointsLots, readLots, toMap } from '../../src/layout/lots.js';
import { fresh } from '../../src/state.js';

const data = JSON.parse(readFileSync('src/data/merrick.json', 'utf8'));
const lots = readLots(data);
const box = (o = {}) => ({
  id: 0, ring: 1, min: 2, street: 'Merrick Ave', W: 77, o: [0, 0], U: [1, 0], V: [0, 1], w: 100, d: 100,
  ends: [false, false], poly: [[[0, 0], [100, 0], [100, 100], [0, 100]]], steps: [[0, 100, 0]], sf: 10000, was: 21, n: 1, ...o,
});

describe('clip', () => {
  test('keeps only the part inside the rectangles', () => {
    const L = [[[0, 0], [100, 0], [100, 40], [40, 40], [40, 100], [0, 100]]];
    expect(polyArea(clip(L, [[0, 100, 0, 50]])[0])).toBeCloseTo(40 * 100 + 40 * 10);
    expect(clip(L, [[60, 100, 60, 100]])).toEqual([]);
  });
});

describe('the rules on one lot', () => {
  test('without points a building never passes the cap', () => {
    const S = { ...fresh(), shortest: 100 };
    const b = buildLot(S, box(), false);
    expect(b.H).toBe(65); // a 15 ft shop floor and five 10 ft floors
    expect(b.floors).toBe(6);
    expect(b.ptsFloors).toBe(0);
  });
  test('points add 10 ft floors above the cap, set back on a slope of twice the wall multiple', () => {
    const b = buildLot(fresh(), box(), true);
    expect(b.H).toBe(105);
    expect(b.ptsFloors).toBe(4);
    const blue = b.shapes.filter((s) => s.kind === 'pts');
    expect(blue).toHaveLength(1);
    expect([blue[0].y0, blue[0].y1]).toEqual([65, 105]);
    expect(Math.min(...blue[0].p[0].map((p) => p[1]))).toBeCloseTo((105 - 65) / 2);
  });
  test('a street wall lower than the cap sets the floors above it back', () => {
    const S = { ...fresh(), shortest: 100, wall: [0.5, 0.5] };
    const b = buildLot(S, box(), false);
    expect(b.wall).toBe(35); // half of 77 ft fits 35 ft of floors
    expect(b.setback).toBeCloseTo((65 - 35) / 1);
  });
  test('upper floors reach 70 ft back and the ground floor fills the lot', () => {
    const S = { ...fresh(), shortest: 100 };
    const b = buildLot(S, box({ d: 200, poly: [[[0, 0], [100, 0], [100, 200], [0, 200]]] }), false);
    const depth = (s) => Math.max(...s.p[0].map((p) => p[1]));
    expect(depth(b.shapes[0])).toBe(200);
    expect(depth(b.shapes[1])).toBeCloseTo(70);
  });
});

describe('downtown Merrick', () => {
  const S = fresh();
  const B = buildDowntown(S, lots);
  test('every lot gets a building that fits its ring', () => {
    expect(B).toHaveLength(data.lots.length);
    for (const b of B) {
      const r = b.lot.ring - 1;
      expect(b.floors).toBeGreaterThan(0);
      expect(b.H).toBeLessThanOrEqual(S.cap[r] + (b.usesPoints ? S.pts[r] * 10 : 0));
    }
  });
  test('no shape leaves its lot', () => {
    for (const b of B) {
      const lotArea = polyArea(b.lot.poly);
      expect(Math.abs(lotArea - b.lot.sf)).toBeLessThan(b.lot.sf * 0.02);
      for (const s of b.shapes) {
        expect(polyArea(s.p)).toBeLessThanOrEqual(lotArea + 1);
        expect(polyArea(s.p)).toBeGreaterThan(0);
      }
    }
  });
  test('points go to the lots closest to the station in each ring', () => {
    const p = pointsLots(S, lots);
    for (const ring of [1, 2]) {
      const inRing = lots.filter((l) => l.ring === ring);
      const used = inRing.filter((l) => p.has(l.id)).map((l) => l.min);
      const rest = inRing.filter((l) => !p.has(l.id)).map((l) => l.min);
      expect(used).toHaveLength(Math.round(inRing.length * 0.2));
      expect(Math.max(...used)).toBeLessThanOrEqual(Math.min(...rest));
    }
  });
  test('each lot sits on the buildings it replaces', () => {
    for (const l of lots) {
      const [x, y] = toMap(l, [l.w / 2, l.d / 2]);
      const near = data.others.some((b) => b.lot === l.id && Math.hypot(b.p[0][0][0] / 10 - x, b.p[0][0][1] / 10 - y) < 400);
      expect(near).toBe(true);
    }
  });
  test('rings match walking minutes, and all of downtown is within 10', () => {
    for (const l of lots) expect(l.ring).toBe(l.min <= 5 ? 1 : 2);
    expect(Math.max(...lots.map((l) => l.min))).toBeLessThanOrEqual(10);
  });
});

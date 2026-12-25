import { describe, expect, it } from 'vitest';
import START from '../../src/data/start.json';
import { opening, show, step } from '../../src/layout/board.js';
import { overlap } from '../../src/layout/clip.js';
import { groundOf, inside } from '../../src/layout/edits.js';
import { stallLines, stallsOf } from '../../src/layout/stalls.js';
import { parkedCars } from '../../src/life/parked.js';
import { board, on } from './helpers.js';

const box = (w, d, x = 0, y = 0) => [[[x, y], [x + w, y], [x + w, y + d], [x, y + d]]];
/** Some ground from a parking space: from c0 to c1 ft ahead of its middle, and as wide as it is less a hair. */
const ahead = ({ at: [x, y], along: [u, v], nose: [a, b] }, c0, c1, w = 4.45) => [[[-w, c0], [w, c0], [w, c1], [-w, c1]].map(([s, c]) => [x + u * s + a * c, y + v * s + b * c])];
const whole = (s) => ahead(s, -8.95, 8.95);
const P = show(START.changes.reduce(step, opening(board))).P,
  parking = on(P).filter((b) => b.deck || b.lot),
  onTop = (b) => on(P).filter((o) => o.under === b.id).flatMap(groundOf);

describe('the parking spaces that are painted', () => {
  it('are 9 by 18 ft, inside the edges, off the ramp, and never on each other', () => {
    expect(parking.length).toBeGreaterThan(5);
    for (const b of parking)
      for (const poly of groundOf(b)) {
        const list = stallsOf(poly, { ramp: b.ramp });
        expect(list.length, b.name).toBeGreaterThan(10);
        for (const s of list) {
          for (const q of whole(s)[0]) expect(inside(poly, q), `${b.id} ${s.at}`).toBe(true);
          if (b.ramp) expect(overlap([whole(s)], [box(b.ramp[2] - b.ramp[0], b.ramp[3] - b.ramp[1], b.ramp[0], b.ramp[1])]), `${b.id} ${s.at}`).toBeLessThan(0.1);
        }
        const near = (s, t) => Math.hypot(s.at[0] - t.at[0], s.at[1] - t.at[1]) < 20;
        for (const [i, s] of list.entries()) for (const t of list.slice(i + 1)) if (near(s, t)) expect(overlap([whole(s)], [whole(t)]), `${b.id} ${s.at} ${t.at}`).toBeLessThan(0.5);
      }
  });

  it('all have at least 20 ft of clear aisle behind them to drive out', () => {
    for (const b of parking)
      for (const poly of groundOf(b)) {
        const list = stallsOf(poly, { ramp: b.ramp });
        for (const s of list) {
          const out = ahead(s, -28.9, -9.1);
          for (const t of list) if (t !== s && Math.hypot(s.at[0] - t.at[0], s.at[1] - t.at[1]) < 40) expect(overlap([out], [whole(t)]), `${b.id} ${s.at}`).toBeLessThan(0.5);
          expect(out[0].every((q) => inside(poly, q)), `${b.id} ${s.at}`).toBe(true);
          if (b.ramp) expect(overlap([out], [box(b.ramp[2] - b.ramp[0], b.ramp[3] - b.ramp[1], b.ramp[0], b.ramp[1])]), `${b.id} ${s.at}`).toBeLessThan(0.1);
        }
      }
  });

  it('run along a deck that stands on a slant', () => {
    const a = 0.5,
      turn = ([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)],
      straight = stallsOf(box(300, 124)),
      slanted = stallsOf([box(300, 124)[0].map(turn)]);
    expect(slanted).toHaveLength(straight.length);
    // the way across a space goes along the long side
    for (const { along } of slanted) expect(Math.abs(along[0] * Math.cos(a) + along[1] * Math.sin(a))).toBeCloseTo(1, 3);
  });

  it('stay out from under a building on the roof, and there are none where nothing fits', () => {
    const built = [box(100, 60, 100, 30)],
      list = stallsOf(box(300, 124), { built });
    expect(list.length).toBeLessThan(stallsOf(box(300, 124)).length);
    for (const s of list) expect(overlap([whole(s)], built)).toBeLessThan(0.1);
    expect(stallsOf(box(30, 30))).toEqual([]);
  });

  it('have a line on each side, and spaces side by side share one', () => {
    const list = stallsOf(box(300, 62)),
      lines = stallLines(list),
      rows = new Set(list.map((s) => s.at[1].toFixed(1))).size;
    expect(rows).toBe(2);
    expect(lines).toHaveLength(list.length + rows);
    for (const [p, q] of lines) expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeCloseTo(18, 3);
  });

  it('are where the parked cars stand, one in each at most', () => {
    const cars = parkedCars(P);
    expect(cars.length).toBeGreaterThan(300);
    const spots = parking.flatMap((b) => groundOf(b).flatMap((poly) => stallsOf(poly, { ramp: b.ramp, built: onTop(b) }))),
      taken = cars.map((c) => spots.findIndex((s) => Math.hypot(s.at[0] - c.at[0], s.at[1] - c.at[1]) < 0.01 && Math.abs(s.nose[0] * c.at[2] + s.nose[1] * c.at[3]) > 0.999));
    expect(taken).not.toContain(-1);
    expect(new Set(taken).size).toBe(cars.length);
  });
});

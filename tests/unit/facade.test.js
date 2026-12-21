import { describe, expect, it } from 'vitest';
import data from '../../src/data/design.json';
import { minus, polyArea } from '../../src/layout/clip.js';
import { readBoard } from '../../src/layout/design.js';
import { opening, show } from '../../src/layout/board.js';
import { baysOf, rimOf, styleOf, STYLES } from '../../src/look/facade.js';

const box = (w, d) => [[0, 0], [w, 0], [w, d], [0, d]]; // prettier-ignore
const { bay, window: win, deck } = STYLES.common;
const { P } = show(opening(readBoard(data)));
const blocks = P.filter((b) => !b.cell && b.into === undefined && !b.lot);

describe('the windows of a wall', () => {
  it('are spaced evenly, a whole number of them, close to the spacing of the style', () => {
    for (const [from, to, ft] of baysOf(box(10 * bay, 4.3 * bay), STYLES.common)) {
      expect(from).toBe(0);
      expect(Number.isInteger(to)).toBe(true);
      expect(Math.abs(ft - bay)).toBeLessThan(0.1 * bay);
    }
    expect(baysOf(box(10 * bay, 4.3 * bay), STYLES.common).map((b) => b[1])).toEqual([10, 4, 10, 4]);
  });

  it('run on over a straight wall that is stored in pieces', () => {
    const whole = baysOf(box(100, 40), STYLES.common),
      // the same box, with two more points on its first side, starting in the middle of that side
      cut = baysOf([[30, 0], [71, 0], [100, 0], [100, 40], [0, 40], [0, 0]], STYLES.common); // prettier-ignore
    expect(cut[0][2]).toBeCloseTo(whole[0][2], 6);
    expect(cut[5][0]).toBe(0);
    expect(cut[5][1]).toBeCloseTo(cut[0][0], 6);
    expect(cut[0][1]).toBeCloseTo(cut[1][0], 6);
    expect(cut[1][1]).toBeCloseTo(whole[0][1], 6);
  });

  it('are left out where a wall is too short for one', () => {
    const [long, short] = baysOf(box(60, win.w + 1), STYLES.common);
    expect(long[1]).toBeGreaterThan(0);
    expect(short).toEqual([0, 0, 0]);
  });

  it('fit between the floors of every block, with wall left beside each', () => {
    expect(blocks.length).toBe(149);
    for (const b of blocks.filter((m) => !m.deck))
      for (const l of b.layers) {
        expect(win.sill + win.h, b.name).toBeLessThan(l.y1 - l.y0);
        for (const p of l.polys) for (const r of p) for (const [, n, ft] of baysOf(r, STYLES[styleOf(b)])) if (n) expect(ft).toBeGreaterThan(win.w);
      }
  });
});

describe('the low walls of a parking deck', () => {
  it('stand on the inside of the edge, all the way round, and never past it', () => {
    for (const poly of [[box(200, 120)], [[[0, 0], [90, 0], [90, 50], [40, 50], [40, 100], [0, 130]]]]) {
      const parts = rimOf(poly, deck.thick).map((r) => [r]),
        r = poly[0],
        round = r.reduce((a, p, i) => a + Math.hypot(r[(i + 1) % r.length][0] - p[0], r[(i + 1) % r.length][1] - p[1]), 0);
      expect(parts).toHaveLength(r.length);
      expect(minus(parts, [poly], true).reduce((a, p) => a + polyArea(p), 0)).toBeLessThan(0.01);
      expect(parts.reduce((a, p) => a + polyArea(p), 0) / (round * deck.thick)).toBeCloseTo(1, 1);
    }
  });

  it('go around a courtyard too, on the side of the parking', () => {
    const hole = [[60, 40], [60, 80], [140, 80], [140, 40]], // prettier-ignore
      poly = [box(200, 120), hole],
      parts = rimOf(poly, deck.thick).map((r) => [r]);
    expect(parts).toHaveLength(8);
    expect(minus(parts, [poly], true).reduce((a, p) => a + polyArea(p), 0)).toBeLessThan(0.01);
  });

  it('leave the way open above them on every deck, below the slab of the next level', () => {
    for (const b of blocks.filter((m) => m.deck)) for (const l of b.layers.slice(1)) expect(l.y0 + deck.wall).toBeLessThan(l.y1 - deck.slab - 3);
  });
});

it('every block has the common style for now', () => {
  for (const b of blocks) expect(STYLES[styleOf(b)]).toBe(STYLES.common);
});

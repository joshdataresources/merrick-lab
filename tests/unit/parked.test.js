import { beforeAll, describe, expect, it, vi } from 'vitest';
import START from '../../src/data/start.json';
import { opening, show, step } from '../../src/layout/board.js';
import { inside, groundOf } from '../../src/layout/edits.js';
import { bounds } from '../../src/layout/shape.js';
import { parkedCars } from '../../src/life/parked.js';
import { board, id, on, state } from './helpers.js';

/** The corners of a parked car, 15.6 by 6.2 ft. */
const corners = ({ at: [x, y, dx, dy] }) => [[-7.8, -3.1], [7.8, -3.1], [7.8, 3.1], [-7.8, 3.1]].map(([u, v]) => [x + dx * u - dy * v, y + dy * u + dx * v]);

describe('the parked cars', () => {
  const P = show(START.changes.reduce(step, opening(board))).P,
    cars = parkedCars(P);

  it('stand on top of the parking they are on, inside its edges', () => {
    expect(cars.length).toBeGreaterThan(300);
    for (const c of cars) {
      const b = on(P).find((p) => (p.deck || p.lot) && groundOf(p).some((g) => corners(c).every((q) => inside(g, q))));
      expect(b, `${c.at}`).toBeTruthy();
      const top = b.lot ? 1 : b.H;
      expect(c.h).toBeGreaterThan(top);
      expect(c.h).toBeLessThan(top + 0.2);
    }
  });

  it('are all in sight or all out of sight from the usual view, so no roof cuts one in half', () => {
    // straight from the southwest, 30 degrees up. The first is the way to the camera on the ground, the second how fast it climbs
    const view = { to: [-Math.SQRT1_2, -Math.SQRT1_2], climb: 0.577 },
      blocks = on(P).filter((b) => !b.lot).map((b) => ({ H: b.H, g: groundOf(b), box: bounds(groundOf(b)) })),
      hidden = ([x, y], z) => {
        for (let d = 0; z + d * view.climb < 73; d += 2) {
          const [u, v] = [x + view.to[0] * d, y + view.to[1] * d];
          if (blocks.some(({ H, g, box }) => H > z + d * view.climb && u > box[0] && u < box[2] && v > box[1] && v < box[3] && g.some((p) => inside(p, [u, v])))) return true;
        }
        return false;
      },
      cut = (list) => list.filter((c) => new Set(corners(c).flatMap((q) => [hidden(q, c.h + 0.3), hidden(q, c.h + 5)])).size > 1).length,
      seen = parkedCars(P, view);
    expect(cut(cars)).toBeGreaterThan(5);
    // a foot or two of rounding in the steps of this test
    expect(cut(seen)).toBeLessThan(3);
    expect(seen.length).toBeGreaterThan(cars.length * 0.8);
    // the others stay where they are
    const all = new Set(cars.map((c) => JSON.stringify(c)));
    expect(seen.every((c) => all.has(JSON.stringify(c)))).toBe(true);
  });

  it('are not inside a building that stands on a deck', () => {
    const S = state(),
      all = on(show(S).P),
      deck = all.filter((b) => b.deck && !b.up).sort((a, b) => parkedCars([b]).length - parkedCars([a]).length)[0],
      middle = (b) => [0, 1].map((k) => { const v = groundOf(b).flatMap((p) => p[0].map((q) => q[k])); return (Math.min(...v) + Math.max(...v)) / 2; });
    // the first building that finds room on its roof
    const T = all.filter((b) => !b.deck && !b.lot).map((b) => step(S, { do: 'move', id: b.id, by: middle(deck).map((v, k) => v - middle(b)[k]) })).find((U) => on(show(U).P).some((b) => b.under === deck.id));
    const Q = show(T).P,
      up = on(Q).find((b) => b.under === deck.id),
      left = parkedCars(Q).filter((c) => Math.abs(c.h - deck.H) < 0.2);
    expect(parkedCars([deck]).length).toBeGreaterThan(left.length);
    for (const c of left) for (const q of corners(c)) expect(groundOf(up).some((g) => inside(g, q)), `${q}`).toBe(false);
  });
});

describe('the shape of a parked car', () => {
  let shapeOf;
  beforeAll(async () => {
    vi.stubGlobal('window', globalThis);
    ({ shapeOf } = await import('../../src/life/models.js'));
  });

  it('stands on wheels, with a gap under its body', () => {
    for (const name of ['still', 'stillTall']) {
      const { position: p, tone } = shapeOf(name).attributes,
        low = (t) => Math.min(...Array.from({ length: p.count }, (_, i) => i).filter((i) => tone.getX(i) === t).map((i) => p.getY(i)));
      expect(low(4), `${name}, wheels`).toBeCloseTo(0, 1); // 4 is the tone of a tire
      expect(low(0), `${name}, body`).toBeGreaterThan(0.8);
      // there are hundreds of them
      expect(p.count / 3).toBeLessThan(120);
    }
  });
});

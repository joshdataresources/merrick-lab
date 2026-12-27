import { describe, expect, it } from 'vitest';
import START from '../../src/data/start.json';
import { opening, show, step } from '../../src/layout/board.js';
import { inside } from '../../src/layout/edits.js';
import { drawnFountain, fits, isPark, placeIn, SIZES, WALK } from '../../src/layout/garden.js';
import { drops, dropAt } from '../../src/life/water.js';
import { board, data, lotAt, lots } from './helpers.js';

const F = drawnFountain(data),
  MAIN = board.lots.find((l) => l.main).id,
  square = board.lots.find((l) => l.stays.includes(F.stay)).id,
  S = START.changes.reduce(step, opening(board)),
  at = (T, i) => show(T).P[i];

describe('the fountain in the Blender design', () => {
  it('is found in the drawn square, whole and on its own', () => {
    expect(data.stays[F.stay]).toMatchObject({ park: 1 });
    expect(F.r).toBeGreaterThan(16.5);
    expect(F.r).toBeLessThan(17.6);
    const high = F.faces.flat().map((p) => p[2]);
    expect(Math.min(...high)).toBeCloseTo(0, 1);
    expect(Math.max(...high)).toBeGreaterThan(11); // three tiers and a point on top
    // nothing of the lawns, the paths or the benches
    for (const p of F.faces.flat()) expect(Math.hypot(p[0], p[1])).toBeLessThan(F.r + 0.01);
    expect(F.faces).toHaveLength(F.drawn.size);
  });

  it('is on in the square it is drawn in, and in no other park', () => {
    expect(lots(show(S).P).filter((c) => c.fountain).map((c) => c.id)).toEqual([square]);
  });
});

describe('a park', () => {
  const parks = lots(show(S).P).filter((c) => isPark(c, false));

  it('can have its trees taken out and put back', () => {
    for (const { id } of parks) {
      const T = step(S, { do: 'garden', id, trees: false });
      expect(at(T, id).trees).toBe(false);
      expect(step(T, { do: 'garden', id, trees: false })).toBe(T);
      expect(at(step(T, { do: 'garden', id, trees: true }), id)).toEqual(at(S, id));
    }
  });

  it('can get a fountain, move it inside the park, and lose it again', () => {
    const on = step(S, { do: 'garden', id: MAIN, fountain: true }),
      moved = step(on, { do: 'garden', id: MAIN, fountain: [300, -40] });
    expect(at(on, MAIN).fountain).toBe(true);
    expect(at(moved, MAIN).fountain).toEqual([300, -40]);
    expect(at(step(moved, { do: 'garden', id: MAIN, fountain: false }), MAIN).fountain).toBeUndefined();
    // not outside the park, and not with numbers that are none
    for (const fountain of [[-500, 0], [300, NaN], [300], 'yes', null]) expect(step(on, { do: 'garden', id: MAIN, fountain })).toBe(on);
  });

  it('can come with paths and a fountain, in one change', () => {
    const id = lots(show(S).P).find((c) => c.zone === 'T3' && !c.stays.length).id,
      T = step(S, { do: 'makePark', ids: [id], paths: true, fountain: true });
    expect(at(T, id)).toMatchObject({ zone: 'park', paths: true, fountain: true });
    const plain = step(S, { do: 'makePark', ids: [id] });
    expect([at(plain, id).paths, at(plain, id).fountain]).toEqual([undefined, undefined]);
    // the lot leaves them behind when the park ends
    expect(at(step(T, { do: 'endPark', id }), id)).toEqual(at(step(plain, { do: 'endPark', id }), id));
  });

  it('is the only thing that has them', () => {
    const T5 = lots(show(S).P).find((c) => c.zone === 'T5').id,
      fields = lotAt(show(S).P, [450, 1000]).id,
      block = show(S).P.find((b) => !b.cell && b.into === undefined).id;
    for (const id of [T5, fields, block, 1e6]) for (const set of [{ trees: false }, { fountain: true }]) expect(step(S, { do: 'garden', id, ...set })).toBe(S);
    // the main park while it is cleared is a lot
    const gone = step(S, { do: 'park', on: false });
    expect(step(gone, { do: 'garden', id: MAIN, trees: false })).toBe(gone);
  });

  it('keeps them when the main park goes and comes back, and Back to the plan takes them away', () => {
    const T = [{ do: 'garden', id: MAIN, trees: false }, { do: 'garden', id: MAIN, fountain: [300, -40] }].reduce(step, S),
      back = [{ do: 'park', on: false }, { do: 'park', on: true }].reduce(step, T);
    expect(at(back, MAIN)).toMatchObject({ trees: false, fountain: [300, -40], kept: true });
    const plan = step(T, { do: 'plan' });
    expect([at(plan, MAIN).trees, at(plan, MAIN).fountain]).toEqual([undefined, undefined]);
  });

  it('keeps one fountain when it is cut in two', () => {
    const id = lots(show(S).P).find((c) => c.name === 'Festival area').id,
      T = [{ do: 'garden', id, fountain: true }, { do: 'split', id, n: 2 }].reduce(step, S),
      parts = lots(show(T).P).filter((c) => c.name === 'Festival area');
    expect(parts).toHaveLength(2);
    expect(parts.filter((c) => c.fountain)).toHaveLength(1);
  });
});

describe('where a fountain stands', () => {
  const flat = { out: [], height: () => 0.8 },
    big = [[[[0, 0], [200, 0], [200, 120], [0, 120]]]];

  it('is in the middle of a plain park, as big as in the design', () => {
    const p = placeIn(big, F.r, flat);
    expect(p.s).toBe(1);
    expect(p.at[1]).toBeCloseTo(60, -1);
    expect(p.h).toBe(0.8);
  });

  it('is smaller in a small park, and nowhere in one that is too narrow', () => {
    const small = placeIn([[[[0, 0], [38, 0], [38, 50], [0, 50]]]], F.r, flat);
    expect(small.s).toBe(SIZES[1]);
    expect(small.at[0]).toBeGreaterThan(F.r * small.s + WALK - 0.1);
    expect(placeIn([[[[0, 0], [20, 0], [20, 300], [0, 300]]]], F.r, flat)).toBe(null);
  });

  it('keeps off what stands there, and off steps in the ground', () => {
    const house = [[[90, 50], [110, 50], [110, 70], [90, 70]]],
      p = placeIn(big, F.r, { ...flat, out: [house] }),
      far = Math.hypot(Math.max(90 - p.at[0], 0, p.at[0] - 110), Math.max(50 - p.at[1], 0, p.at[1] - 70));
    expect(far).toBeGreaterThan(F.r * p.s + WALK - 0.1);
    const step_ = placeIn(big, F.r, { ...flat, height: ([x]) => (x < 100 ? 0.8 : 8) });
    expect(Math.abs(step_.at[0] - 100)).toBeGreaterThan(F.r + WALK - 6);
  });

  it('can be a place that was picked, if it fits there', () => {
    expect(fits(big, F.r, [60, 60], flat)).toMatchObject({ at: [60, 60], s: 1 });
    expect(fits(big, F.r, [14, 60], flat).s).toBeLessThan(1);
    expect(fits(big, F.r, [4, 60], flat)).toBe(null);
    expect(fits(big, F.r, [300, 60], flat)).toBe(null);
  });
});

describe('the water', () => {
  it('goes up from the top, and falls into the bowl and the basin', () => {
    const all = drops();
    for (const d of all)
      for (const t of [0, 0.3, 0.6, 0.999]) {
        const [r, z] = dropAt(d, t);
        expect(r).toBeLessThan(14.3); // the inside of the basin
        expect(z).toBeGreaterThan(3.2);
      }
    expect(Math.max(...all.map((d) => dropAt(d, 0.35)[1]))).toBeGreaterThan(13);
  });
});

describe('every park on the board', () => {
  it('that has room gets its fountain inside its own lot', () => {
    for (const c of lots(show(S).P).filter((c) => isPark(c, false) && !c.main && c.id !== square)) {
      const p = placeIn(c.foot, F.r, { out: [], height: () => 0.8 });
      if (p) expect(c.foot.some((g) => inside(g, p.at)), `${c.id}`).toBe(true);
    }
  });
});

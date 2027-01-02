import { describe, expect, it } from 'vitest';
import { offRule, opened as freed, opening, show as seen, step } from '../../src/layout/board.js';
import { overlap } from '../../src/layout/clip.js';
import { groundOf } from '../../src/layout/edits.js';
import { gableOf, HOME, homeOn } from '../../src/layout/homes.js';
import { layoutOf } from '../../src/layout/start.js';
import { homesIn } from '../../src/layout/uses.js';
import { rimsOf } from '../../src/look/roofs.js';
import { area, board, on } from './helpers.js';

const show = (T) => seen(T).P,
  S0 = layoutOf(3).reduce(step, opening(board)),
  S = freed(S0),
  P = show(S),
  cells = P.filter((c) => c.cell && c.into === undefined && !c.kept && !c.stays.length),
  house = cells.find((c) => c.zone === 'T2' && c.houses.length === 1),
  t2 = (list) => list.map((c) => ({ ...c, t2: true })),
  after = (...list) => t2(list).reduce(step, S0),
  one = (T) => show(T).find((b) => b.id === T.made[0]);

describe('lots in T2', () => {
  it('stay as they were in changes from before, so a saved board looks the same', () => {
    expect(step(S0, { do: 'zone', ids: [house.id], to: 'T4' })).toBe(S0);
    expect(step(S0, { do: 'put', id: house.id, as: 'building' })).toBe(S0);
    expect(show(S0).filter((b) => !b.cell).map((b) => b.foot)).toEqual(P.filter((b) => !b.cell).map((b) => b.foot));
  });
  it('take a building, parking, a park and another zone like all others', () => {
    for (const as of ['building', 'deck']) {
      const b = one(after({ do: 'put', id: house.id, as }));
      expect(!!b.deck).toBe(as === 'deck');
      expect(b.cells).toContain(house.id);
    }
    expect(show(after({ do: 'zone', ids: [house.id], to: 'T4' }))[house.id].zone).toBe('T4');
    expect(show(after({ do: 'makePark', ids: [house.id], kind: 'park' }))[house.id].bare).toBe(true);
    const other = cells.find((c) => c.zone === 'T4');
    expect(show(after({ do: 'zone', ids: [other.id], to: 'T2' }))[other.id].zone).toBe('T2');
  });
  it('are not filled by themselves, and a change that does nothing leaves the board as it was', () => {
    const count = (T) => on(show(T)).length;
    expect(count(after({ do: 'plan' }))).toBe(count(step(S0, { do: 'plan' })));
    expect(after({ do: 'style', id: house.id, to: 'nothing' })).toBe(S0);
  });
});

describe('a single family home', () => {
  const T = after({ do: 'put', id: house.id, as: 'home' }),
    b = one(T);
  it('stands where the house was, two floors high, with nothing but a home in it', () => {
    expect([b.home, b.floors, b.H, b.zone]).toEqual([true, 2, 16.4, 'T2']);
    const [x0, y0, x1, y1] = board.houses[house.houses[0]];
    expect(area(b.foot)).toBeCloseTo((x1 - x0) * (y1 - y0), 0);
    expect(overlap(b.foot, house.foot)).toBeGreaterThan(0.96 * area(b.foot));
    expect(homesIn([b])).toBe(1);
  });
  it('fits on every T2 lot that has room for one, and never leaves its lot', () => {
    const lots = cells.filter((c) => c.zone === 'T2' && c.free.length && area(c.foot) > 2500);
    expect(lots.length).toBeGreaterThan(50);
    const all = on(show(after(...lots.map((c) => ({ do: 'put', id: c.id, as: 'home' }))))).filter((h) => h.home);
    for (const h of all) {
      expect(overlap(h.foot, P[h.cells[0]].foot)).toBeGreaterThan(0.96 * area(h.foot));
      expect(area(h.foot)).toBeGreaterThan(300);
    }
    expect(all.length).toBeGreaterThan(0.95 * lots.length);
  });
  it('has 1 to 3 floors in every zone, and no rule changes that', () => {
    const at = (n) => on(show(after({ do: 'put', id: house.id, as: 'home' }, { do: 'floors', id: b.id, n }))).find((x) => x.id === b.id).floors;
    expect([at(1), at(3), at(9)]).toEqual([1, 3, 3]);
  });
  it('is not cut, merged, used for something else, or given another roof', () => {
    const [[x0, y0], , [x1, y1]] = b.foot[0][0];
    for (const o of [{ do: 'cut', id: b.id, line: [[x0 - 50, (y0 + y1) / 2], [x1 + 50, (y0 + y1) / 2]] }, { do: 'roof', id: b.id, to: 'green' }, { do: 'single', id: b.id, on: true }, { do: 'main', id: b.id, to: 'offices' }]) expect(step(T, { ...o, t2: true })).toBe(T);
    expect(rimsOf(b)).toEqual([]);
  });
  it('takes the place of a building, one on each of its lots, and makes room for one again', () => {
    const big = on(P).find((m) => !m.deck && !m.lot && !m.up && m.cells.length > 1 && m.fill === undefined);
    if (big) expect(after({ do: 'put', id: big.id, as: 'home' }).made.length).toBeGreaterThan(0);
    const back = step(T, { do: 'put', id: b.id, as: 'building', t2: true }),
      c = one(back);
    expect(c.home).toBe(undefined);
    expect(area(groundOf(c))).toBeGreaterThan(area(b.foot));
    expect(show(back)[b.id].into).toBe(null);
  });
});

describe('the pitched roof', () => {
  it('has its ridge along the longer way, and rises from the middle of the walls', () => {
    const g = gableOf({ home: true, layers: [{ y0: 0, y1: 8.2, polys: [[[[0, 0], [50, 0], [50, 30], [0, 30]]]] }] });
    expect(g.high).toBeCloseTo(15 * HOME.pitch, 5);
    for (const [, , t] of g.ends) expect(t[1]).toBeCloseTo(15, 5);
    expect(g.slopes.every((s) => s.length === 4)).toBe(true);
  });
  it('is not on something else, and a small lot has no home', () => {
    expect(gableOf({ layers: [{ y0: 0, y1: 8, polys: [] }] })).toBe(null);
    expect(homeOn([[[0, 0], [20, 0], [20, 20], [0, 20]]])).toBe(null);
  });
});

describe('the number for new buildings', () => {
  it('goes to the ones that are there, in that zone only, when it is asked for', () => {
    const mine = on(P).filter((b) => b.zone === 'T4' && !b.deck && !b.lot).slice(0, 3),
      T = after(...mine.map((b) => ({ do: 'floors', id: b.id, n: 6 })), { do: 'rule', zone: 'T4', set: { start: 5 } }),
      { n, list } = offRule(T, 'T4');
    expect(n).toBe(5);
    for (const b of mine) expect(list.map((x) => x.id)).toContain(b.id); // the plain ones have it already
    const V = step(T, { do: 'applyRule', zone: 'T4', t2: true }),
      was = show(T),
      now = show(V),
      ids = new Set(list.map((b) => b.id));
    expect(offRule(V, 'T4').list).toEqual([]);
    for (const b of on(now)) expect(b.floors).toBe(ids.has(b.id) ? 5 : was[b.id].floors);
    for (const b of list) expect(now[b.id].foot).toEqual(was[b.id].foot);
    expect(step(V, { do: 'applyRule', zone: 'T4', t2: true })).toBe(V);
  });
  it('leaves homes and surface parking, and takes the decks for their own row', () => {
    const T = after({ do: 'put', id: house.id, as: 'home' }, { do: 'rule', zone: 'T2', set: { start: 3 } });
    expect(offRule(T, 'T2').list).toEqual([]);
    const D = after({ do: 'rule', zone: 'deck', set: { start: 3 } }, { do: 'applyRule', zone: 'deck' });
    for (const b of on(show(D))) if (b.deck && !b.up && !offRule(D, 'deck').list.some((x) => x.id === b.id)) expect(b.floors).toBe(3);
    expect(offRule(D, 'deck').list.every((b) => on(show(D)).some((u) => u.up && overlap(groundOf(u), groundOf(b)) > 1))).toBe(true);
    expect(after({ do: 'applyRule', zone: 'school' })).toBe(S0);
  });
});

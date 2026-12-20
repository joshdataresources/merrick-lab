import { describe, expect, it } from 'vitest';
import { minus, overlap, polyArea } from '../../src/layout/clip.js';
import { lotAt, neighbors, openLots, standing } from '../../src/layout/board.js';
import { inside } from '../../src/layout/edits.js';
import { area, board, data, drawn, drop, EMPTY, ground, hair, lot, lots, on, open, opened, solid } from './helpers.js';

const P0 = opened().P;
const ZONED = ['T5', 'mix', 'T4', 'T3', 'deck'];
const START = { T5: 6, mix: 6, T4: 4, T3: 3, deck: 2 };
/** How many sq ft of some polygons lie outside some others. */
const off = (a, b) => area(a) - overlap(a, b);
const blocksOf = board.blocks;
const MAIN = lot(data.lots.findIndex((l) => l.main));

describe('the street edge', () => {
  it('is never crossed by a lot', () => {
    for (const c of lots(P0)) expect(off(c.foot, blocksOf), `lot ${c.id - drawn.length} ${c.zone}`).toBeLessThan(hair(c.foot));
  });

  it('has no road and no sidewalk inside it, under any lot', () => {
    const flat = (k) => data.land[k].map((p) => p.map((r) => Array.from({ length: r.length / 2 }, (_, i) => [r[2 * i] / 10, r[2 * i + 1] / 10])));
    const walk = [...flat('walk'), ...flat('road'), ...flat('bike')],
      some = lots(P0).filter((c) => c.zone !== 'T2');
    for (const c of some) expect(overlap(c.foot, walk), `lot ${c.id - drawn.length}`).toBeLessThan(hair(c.foot));
  });

  it('has lots that share their edges and do not lie over each other', () => {
    const all = lots(P0);
    for (const c of all) expect(overlap(c.foot, all.filter((d) => d.id > c.id).flatMap((d) => d.foot)), `lot ${c.id - drawn.length}`).toBeLessThan(1);
  });

  it('is a straight line along each side of a downtown block', () => {
    // Merrick Ave has the same line from one corner to the next
    const fronts = (x0, x1, y0, y1) => lots(P0).filter((c) => c.build).flatMap((c) => c.foot[0][0]).filter(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1).map(([x]) => x);
    for (const [y0, y1] of [[140, 745], [-270, 90]]) {
      const xs = fronts(0, 60, y0, y1);
      expect(xs.length).toBeGreaterThan(10);
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(0.6);
    }
  });
});

describe('the board when it opens', () => {
  it('has a plain block on every lot with a rule, in the shape of the lot and at the floors of its zone', () => {
    const made = on(P0);
    expect(made.length).toBe(149); // with the four house lots north of the school, which stays on its own lot
    for (const b of made) {
      const c = P0[b.cells[0]];
      expect(b.cells).toHaveLength(1);
      expect(ground(b)).toEqual(c.foot);
      expect([b.deck, b.floors], c.zone).toEqual([c.zone === 'deck', START[c.zone]]);
      expect(solid(b)).toBe(true);
      // the same outline on every floor: no bays, notches or steps
      for (const l of b.layers) expect(l.polys).toBe(b.layers[0].polys);
    }
  });

  it('has nothing from the Blender model on it', () => {
    for (const b of drawn) expect(P0[b.id].into, b.name).toBe(null);
  });

  it('leaves a lot open when its zone has no floors, or when an existing building stands there', () => {
    const empty = lots(P0).filter((c) => c.zone !== 'T2' && !on(P0).some((b) => b.cells.includes(c.id)));
    for (const c of empty.filter((c) => ZONED.includes(c.zone))) expect(overlap(c.foot, board.stays.flatMap((s) => s.ground)), `lot ${c.id - drawn.length}`).toBeGreaterThan(500);
    expect(empty.filter((c) => ZONED.includes(c.zone))).toHaveLength(4);
    expect(empty.filter((c) => c.zone === 'commercial')).toHaveLength(9);
  });

  it('keeps every block on its lot, and off the street and the sidewalk', () => {
    for (const b of on(P0)) expect(off(ground(b), P0[b.cells[0]].foot)).toBeLessThan(1);
  });

  it('can be cleared and filled again, and keeps the zones, the rules and the cuts', () => {
    const T4 = lots(P0).find((c) => c.zone === 'T4' && area(c.foot) > 4000 && on(P0).some((b) => b.cells[0] === c.id)),
      ys = T4.foot[0][0].map((p) => p[1]),
      y = (Math.min(...ys) + Math.max(...ys)) / 2,
      cut = { do: 'cut', ids: [T4.id], line: [[-5000, y], [5000, y]] },
      r = opened(cut, { do: 'rule', zone: 'T5', set: { start: 8 } }, EMPTY);
    expect(on(r.P)).toEqual([]);
    const f = opened(cut, { do: 'rule', zone: 'T5', set: { start: 8 } }, EMPTY, { do: 'fill' });
    expect(on(f.P)).toHaveLength(150);
    expect(on(f.P).filter((b) => b.zone === 'T5').every((b) => b.floors === 8)).toBe(true);
    // also from a board with changes on it
    const id = on(P0)[0].id;
    const g = opened({ do: 'floors', id, n: 8 }, { do: 'erase', id: id + 1 }, { do: 'fill' });
    expect(on(g.P).map((b) => [b.floors, area(ground(b))])).toEqual(on(P0).map((b) => [b.floors, area(ground(b))]));
  });

  it('follows a lot whose zone changes, also to one without floors and back', () => {
    const b = on(P0).find((m) => m.zone === 'T5'),
      c = b.cells[0],
      to = (z) => opened({ do: 'zone', ids: [c], to: z });
    const here = (P) => on(P).filter((m) => m.cells.includes(c));
    expect(here(to('T3').P).map((m) => [m.deck, m.floors])).toEqual([[false, 3]]);
    expect(here(to('deck').P).map((m) => [m.deck, m.floors])).toEqual([[true, 2]]);
    expect(here(to('commercial').P)).toEqual([]);
    expect(here(opened({ do: 'zone', ids: [c], to: 'commercial' }, { do: 'zone', ids: [c], to: 'T4' }).P).map((m) => m.floors)).toEqual([4]);
    // one that was changed by hand stays
    expect(here(opened({ do: 'floors', id: b.id, n: 8 }, { do: 'zone', ids: [c], to: 'commercial' }).P)).toHaveLength(1);
  });

  it('cuts and joins a block that nobody changed along with its lot', () => {
    const b = on(P0).find((m) => m.zone === 'T5' && area(ground(m)) > 4000),
      c = b.cells[0],
      split = { do: 'split', id: c, n: 2 },
      r = opened(split);
    expect(on(r.P)).toHaveLength(150);
    const two = on(r.P).filter((m) => overlap(ground(m), P0[c].foot) > 100);
    expect(two).toHaveLength(2);
    const back = opened(split, { do: 'merge', ids: r.made.filter((i) => r.P[i].cell) });
    expect(on(back.P)).toHaveLength(149);
  });

  it('covers lots that have blocks on them with one, of the type that is asked for', () => {
    const a = on(P0).find((m) => m.zone === 'T5' && area(ground(m)) < 12000 && neighbors(open(), m.id).some((k) => !P0[k].cell)),
      n = neighbors(open(), a.id).find((k) => !P0[k].cell);
    for (const as of ['building', 'deck']) {
      const r = opened(drop(as, a.id, n)),
        b = r.P[r.made[0]];
      expect([b.deck, b.floors, b.cells.length, on(r.P).length]).toEqual([as === 'deck', as === 'deck' ? 2 : 6, 2, 148]);
      expect(area(ground(b))).toBeCloseTo(area(ground(a)) + area(ground(P0[n])), -2);
    }
  });

  it('knows what stands on a lot, and which lot is at a point', () => {
    const b = on(P0)[0],
      [x, y] = [0, 1].map((k) => { const v = ground(b)[0][0].map((p) => p[k]); return (Math.min(...v) + Math.max(...v)) / 2; });
    expect(standing(P0, b.cells[0])).toBe(b.id);
    expect(standing(P0, MAIN)).toBe(MAIN);
    expect(lotAt(P0, [x, y]).id).toBe(b.cells[0]);
    expect(lotAt(P0, [-20, 500])).toBe(undefined); // Merrick Ave
  });

  it('brings the Blender design back only when asked', () => {
    const r = opened({ do: 'blender' });
    expect(on(r.P)).toHaveLength(drawn.length);
    expect(on(opened({ do: 'blender' }, { do: 'fill' }).P)).toHaveLength(149);
    expect(openLots(open()).length).toBe(0);
  });
});

describe('lot lines', () => {
  const length = (c) => c.lines.reduce((a, [p, q]) => a + Math.hypot(p[0] - q[0], p[1] - q[1]), 0);
  const round = (c) => c.foot[0][0].reduce((a, p, i, r) => a + Math.hypot(p[0] - r[(i + 1) % r.length][0], p[1] - r[(i + 1) % r.length][1]), 0);
  const bare = opened(EMPTY).P;

  it('show around every lot on an empty board', () => {
    for (const c of lots(bare)) expect(length(c), `lot ${c.id}`).toBeCloseTo(round(c), 0);
  });

  it('go under a building or a deck that covers both sides, and come back when it leaves', () => {
    const a = lots(bare).find((c) => c.zone === 'T5' && lots(bare).some((d) => d.id !== c.id && d.zone === 'T5' && shared(c, d) > 40)),
      b = lots(bare).find((d) => d.id !== a.id && d.zone === 'T5' && shared(a, d) > 40);
    for (const as of ['building', 'deck']) {
      const r = opened(EMPTY, drop(as, a.id, b.id)),
        hid = length(bare[a.id]) - length(r.P[a.id]);
      expect(hid, as).toBeGreaterThan(shared(a, b) - 4);
      expect(hid, as).toBeLessThan(shared(a, b) + 4);
      const gone = opened(EMPTY, drop(as, a.id, b.id), { do: 'erase', id: r.made[0] });
      expect(gone.P[a.id].lines).toEqual(bare[a.id].lines);
      // the lots themselves are as they were
      expect(r.P[a.id].foot).toBe(a.foot);
    }
  });

  it('stay when a building covers only one side', () => {
    const c = lots(bare).find((d) => d.zone === 'T4'),
      r = opened(EMPTY, drop('building', c.id));
    expect(length(r.P[c.id])).toBeCloseTo(length(bare[c.id]), 0);
  });

  function shared(c, d) {
    let n = 0;
    const e = (r) => r.map((p, i) => [p, r[(i + 1) % r.length]]);
    for (const [p, q] of e(c.foot[0][0]))
      for (const [s, t] of e(d.foot[0][0])) {
        if (Math.abs(p[0] - q[0]) < 0.3 && Math.abs(s[0] - t[0]) < 0.3 && Math.abs(p[0] - s[0]) < 0.5) n += Math.max(0, Math.min(Math.max(p[1], q[1]), Math.max(s[1], t[1])) - Math.max(Math.min(p[1], q[1]), Math.min(s[1], t[1])));
        if (Math.abs(p[1] - q[1]) < 0.3 && Math.abs(s[1] - t[1]) < 0.3 && Math.abs(p[1] - s[1]) < 0.5) n += Math.max(0, Math.min(Math.max(p[0], q[0]), Math.max(s[0], t[0])) - Math.max(Math.min(p[0], q[0]), Math.min(s[0], t[0])));
      }
    return n;
  }
});

describe('the main park', () => {
  const park = P0[MAIN],
    mid = [0, 1].map((k) => { const v = park.foot[0][0].map((p) => p[k]); return (Math.min(...v) + Math.max(...v)) / 2; });

  it('takes nothing: no drop, no move, no stretch, no merge, no paint and no cut', () => {
    expect(park.kept).toBe(true);
    for (const o of [drop('building', MAIN), drop('deck', MAIN), { do: 'zone', ids: [MAIN], to: 'T5' }, { do: 'split', id: MAIN, n: 2 }]) expect(opened(o).P).toEqual(P0);
    const b = on(P0).find((m) => m.zone === 'T5' && overlap(ground(m).map((p) => p.map((r) => r.map(([x, y]) => [x + 4, y]))), park.foot) > 50);
    expect(b).toBeTruthy();
    for (const by of [30, 200]) expect(overlap(ground(opened({ do: 'pull', id: b.id, side: 'east', by }).P[b.id]), park.foot)).toBeLessThan(2);
    const at = ground(b)[0][0].reduce((m, p) => [m[0] + p[0], m[1] + p[1]], [0, 0]).map((v) => v / ground(b)[0][0].length),
      r = opened({ do: 'move', id: b.id, by: mid.map((v, k) => v - at[k]) });
    expect(overlap(on(r.P).flatMap(ground), park.foot)).toBeLessThan(2);
    expect(opened({ do: 'merge', ids: [b.cells[0], MAIN] }).P).toEqual(P0);
  });

  it('can be cleared on purpose, is a lot like any other then, and comes back as it was drawn', () => {
    const off = { do: 'park', on: false },
      r = opened(off);
    expect([r.parkGone, r.P[MAIN].kept, r.P[MAIN].build]).toEqual([true, undefined, true]);
    const b = opened(off, drop('building', MAIN));
    expect(overlap(ground(b.P[b.made[0]]), park.foot)).toBeGreaterThan(0.99 * area(park.foot));
    for (const back of [{ do: 'park', on: true }, { do: 'plan' }]) {
      const z = opened(off, { do: 'split', id: MAIN, n: 3 }, { do: 'zone', ids: [MAIN], to: 'T5' }, drop('building', MAIN), back);
      expect(z.parkGone).toBe(false);
      expect(z.P[MAIN].foot).toBe(park.foot);
      expect(z.P[MAIN].zone).toBe('park');
      expect(overlap(on(z.P).flatMap(ground), park.foot)).toBeLessThan(2);
      expect(lots(z.P)).toHaveLength(data.lots.length);
    }
  });

  it('cuts back what the Blender design has on it, unless it was cleared first', () => {
    expect(overlap(on(opened({ do: 'blender' }).P).flatMap(ground), park.foot)).toBeLessThan(5);
    expect(overlap(on(opened({ do: 'park', on: false }, { do: 'blender' }).P).flatMap(ground), park.foot)).toBeGreaterThan(5000);
  });
});

it('keeps the trees and the houses off the new blocks', () => {
  expect(inside(P0[MAIN].foot[0], [415, -90])).toBe(true);
  expect(minus([P0[MAIN].foot[0]], [])).toHaveLength(1);
  expect(polyArea(P0[MAIN].foot[0])).toBeGreaterThan(115_000);
});

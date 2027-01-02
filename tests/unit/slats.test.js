// Slats around parking, with the way they run, their width and their spacing picked on the card (the user, 2027-01-01).
import { describe, expect, it } from 'vitest';
import START from '../../src/data/start.json';
import { opening, show, step } from '../../src/layout/board.js';
import { GATE } from '../../src/layout/gate.js';
import { dressing } from '../../src/look/decks.js';
import { airOf, SLAT_GAPS, SLAT_SHOW, SLAT_SHOWS, SLAT_SIZE, SLAT_STUFF, SLAT_WIDTHS, slatSize, STYLES } from '../../src/look/facade.js';
import { lookOf } from '../../src/look/match.js';
import { board, on, written } from './helpers.js';

const box = [[[0, 0], [120, 0], [120, 80], [0, 80]]],
  floors = [{ y0: 0, y1: 11.4 }, { y0: 11.4, y1: 22.8 }],
  gate = { line: [[50, 0], [72, 0]], n: [0, -1] },
  { slab } = STYLES.common.deck,
  make = (slats, size, more) => dressing(box, floors, 'slats', { slats, size, roof: true, ...more }).slats;
// the ones on the side along y 0, seen from the front: [from, to] along the wall and up
const faces = (list) => list.filter((s) => s.n[1] < -0.99 && s.pts.every((p) => Math.abs(p[1]) < 0.01)).map((s) => [0, 2].map((k) => [Math.min(...s.pts.map((p) => p[k])), Math.max(...s.pts.map((p) => p[k]))]));
const near = (a, b) => Math.abs(a - b) < 0.01;

describe('slats', () => {
  it('are as wide and as far apart as they were picked, both ways', () => {
    for (const size of [SLAT_SIZE, { wide: 12, gap: 4 }, { wide: 2, gap: 24 }])
      for (const [way, k] of [['horizontal', 1], ['vertical', 0]]) {
        const at = [...new Set(faces(make(way, size)).filter((f) => f[1][0] < 20).map((f) => f[k].map((v) => v.toFixed(3)).join()))].map((t) => t.split(',').map(Number)).sort((a, b) => a[0] - b[0]),
          whole = at.filter(([a, b]) => near(b - a, size.wide / 12)),
          step = (size.wide + size.gap) / 12;
        expect(whole.length, way).toBeGreaterThan(5);
        for (let i = 1; i < whole.length; i++) expect(whole[i][0] - whole[i - 1][0], `${way} ${i}`).toBeCloseTo(step, 2);
      }
  });

  it('stay on the outline and under the wall on the roof, whichever way they run', () => {
    for (const way of ['horizontal', 'vertical', 'angled'])
      for (const { pts } of make(way, { wide: 8, gap: 8 }))
        for (const [x, y, h] of pts) {
          expect([x > -0.01, x < 120.01, y > -0.01, y < 80.01]).toEqual([true, true, true, true]);
          expect(h).toBeGreaterThan(-0.01);
          expect(h).toBeLessThan(22.8 + STYLES.common.deck.base + 0.01);
        }
  });

  it('leave the opening for cars free', () => {
    for (const way of ['horizontal', 'vertical', 'angled']) {
      const low = faces(make(way, SLAT_SIZE, { gate })).filter(([, [y]]) => y < floors[0].y1 - slab - 0.01);
      expect(low.length).toBeGreaterThan(5);
      for (const [[a, b]] of low) expect(b < 50 - GATE.jamb + 0.01 || a > 72 + GATE.jamb - 0.01, `${way} ${a} ${b}`).toBe(true);
    }
  });

  it('leave room on the roof where a building stands', () => {
    const built = [[[0, 0], [60, 0], [60, 40], [0, 40]]],
      high = faces(make('vertical', SLAT_SIZE, { built: [built] })).filter(([, [y]]) => y > 22.7);
    expect(high.length).toBeGreaterThan(20);
    for (const [[a]] of high) expect(a).toBeGreaterThan(59.9);
  });

  it('leave a part of each floor open between them, or none, and never go past a floor', () => {
    const deep = (show) => {
      const list = dressing(box, floors, 'slats', { slats: 'vertical', size: SLAT_SIZE, roof: true, show });
      // a row that goes on up around the roof is one row
      return [...new Set(faces(list.slats).map((f) => f[1].map((v) => v.toFixed(2)).join()))]
        .map((t) => t.split(',').map(Number))
        .sort((a, b) => a[0] - b[0])
        .reduce((all, [a, b]) => (all.length && Math.abs(a - all.at(-1)[1]) < 0.02 ? [...all.slice(0, -1), [all.at(-1)[0], b]] : [...all, [a, b]]), []);
    };
    for (const show of SLAT_SHOWS.filter((n) => n)) {
      const rows = deep(show);
      expect(rows.length, `${show} ft`).toBeGreaterThan(1);
      for (let i = 1; i < rows.length; i++) expect(rows[i][0] - rows[i - 1][1], `${show} ft`).toBeCloseTo(show, 1);
    }
    // as one piece, from the bottom to the top, as it was before one could pick that
    expect(deep(0)).toEqual(deep(undefined));
    expect(deep(0)).toHaveLength(1);
  });

  it('let in as much air as there is between them, and the card can say when that is too little', () => {
    const air = (wide, gap) => airOf('slats', 11.4, STYLES.common, { wide, gap });
    expect(air(6, 6)).toBeGreaterThan(0.2);
    expect(air(12, 12)).toBeCloseTo(air(6, 6), 6);
    expect(air(12, 4)).toBeLessThan(0.2);
    expect(air(6, 12)).toBeGreaterThan(air(6, 6));
  });
});

describe('picking slats', () => {
  const start = START.changes.reduce(step, opening(board)),
    P = show(start).P,
    deck = on(P).find((b) => b.ramp).id,
    flat = on(P).find((b) => !b.deck && !b.lot && b.fill !== undefined && b.floors === 4).id,
    after = (...ops) => ops.reduce(step, start),
    look = (S, i) => ((Q) => lookOf(Q[i], Q[i].layers.find((l) => Q[i].deck || l.use === 'parking'), { P: Q, blocks: board.blocks }))(show(S).P),
    slats = (id, slats_ = 'horizontal') => ({ do: 'facade', id, to: 'slats', slats: slats_ }),
    size = (id, set) => ({ do: 'slatSize', id, ...set });

  it('works for a whole deck, and changes no height, level or space', () => {
    const S = after(slats(deck), { do: 'slats', id: deck, to: 'vertical' }, size(deck, { wide: 12 }), size(deck, { gap: 18 }));
    expect(look(after(slats(deck)), deck)).toEqual({ kind: 'slats', slats: 'horizontal', size: SLAT_SIZE });
    expect(look(S, deck)).toEqual({ kind: 'slats', slats: 'vertical', size: { wide: 12, gap: 18 } });
    expect(written(show(S).P)).toEqual(written(P));
    // and it stays with the deck when that gets another level
    expect(look(step(S, { do: 'less', id: deck }), deck)).toEqual(look(S, deck));
  });

  it('works for the parking in a building, as a front of its own or in the openings of a matching one', () => {
    const park = { do: 'stack', id: flat, shops: false, parking: 2, slats: 'horizontal' },
      own = after(park, { do: 'front', id: flat, to: 'slats', slats: 'horizontal' });
    expect(look(own, flat)).toEqual({ kind: 'slats', slats: 'horizontal', size: SLAT_SIZE });
    expect(look(after(park), flat)).toMatchObject({ kind: 'match', slats: 'horizontal', size: undefined });
    const wide = after(park, size(flat, { wide: 8 }));
    expect(look(wide, flat)).toMatchObject({ kind: 'match', size: { wide: 8, gap: 6 } });
    // back to the usual ones
    expect(look(step(wide, size(flat, { wide: null, gap: null })), flat).size).toBeUndefined();
  });

  it('have a material and show a part of each floor as picked, and a board from before keeps one piece of wood', () => {
    const old = after(slats(deck)),
      now = after({ ...slats(deck), show: SLAT_SHOW });
    expect(look(old, deck).show ?? 0).toBe(0);
    expect(look(old, deck).of).toBeUndefined();
    expect(look(now, deck).show).toBe(SLAT_SHOW);
    for (const of of Object.keys(SLAT_STUFF)) expect(look(step(now, { do: 'slatLook', id: deck, of }), deck)).toMatchObject({ of, show: SLAT_SHOW });
    for (const show of SLAT_SHOWS) expect(look(step(now, { do: 'slatLook', id: deck, show }), deck).show ?? 0).toBe(show);
    for (const bad of [{ of: 'gold' }, { show: 5 }, { show: '2' }, {}]) expect(step(now, { do: 'slatLook', id: deck, ...bad }), JSON.stringify(bad)).toBe(now);
    expect(step(start, { do: 'slatLook', id: deck, of: 'dark' })).toBe(start);
    const S = step(step(now, { do: 'slatLook', id: deck, of: 'dark' }), { do: 'slatLook', id: deck, show: 4 });
    expect(written(show(S).P)).toEqual(written(P));
    // matching slats can be of metal too, and go back to the usual ones
    const park = after({ do: 'stack', id: flat, shops: false, parking: 2, slats: 'horizontal' }, { do: 'slatLook', id: flat, of: 'light' });
    expect(look(park, flat)).toMatchObject({ kind: 'match', of: 'light' });
    expect(look(step(park, { do: 'slatLook', id: flat, of: null }), flat).of).toBeUndefined();
  });

  it('takes only the sizes of the menus', () => {
    const S = after(slats(deck));
    for (const bad of [{ wide: 5 }, { gap: 0 }, { wide: '6' }, { wide: null }, {}, { wide: 6, gap: 7 }]) expect(step(S, size(deck, bad)), JSON.stringify(bad)).toBe(S);
    for (const wide of SLAT_WIDTHS) for (const gap of SLAT_GAPS) expect(slatSize(show(step(S, size(deck, { wide, gap }))).P[deck])).toEqual({ wide, gap });
    // a deck of brick has none
    expect(step(start, size(deck, { wide: 8 }))).toBe(start);
  });
});

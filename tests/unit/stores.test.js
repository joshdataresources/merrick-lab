// What the shops are, and a ground floor that is one store (the user, 2027-01-01).
import { describe, expect, it } from 'vitest';
import START from '../../src/data/start.json';
import { opening, show, step } from '../../src/layout/board.js';
import { stackOf } from '../../src/layout/uses.js';
import { frontKind, shopsOf, shopStyle, STYLES } from '../../src/look/facade.js';
import { DEALT, ROOMS, roomOf, signOf, SIGNS, told } from '../../src/look/stores.js';
import { board, on, written } from './helpers.js';

const ring = [[0, 0], [150, 0], [150, 90], [0, 90]]; // prettier-ignore

describe('the shops', () => {
  it('come in four kinds, and every one of them has signs', () => {
    expect(ROOMS).toEqual(['goods', 'food', 'bar', 'games']);
    for (const room of ROOMS) expect(SIGNS.filter(([, r]) => r === room).length, room).toBeGreaterThan(3);
    expect(new Set(SIGNS.map(([name]) => name)).size).toBe(SIGNS.length);
    expect(DEALT).toBeLessThan(SIGNS.length);
  });

  it('have a sign that fits the room behind it, and keep the one they were dealt where it does', () => {
    for (let room = 0; room < ROOMS.length; room++)
      for (let n = 0; n < DEALT; n++) {
        const i = signOf(room, n);
        expect(SIGNS[i][1]).toBe(ROOMS[room]);
        if (SIGNS[n][1] === ROOMS[room]) expect(i).toBe(n);
      }
  });

  it('are the same every time, and all kinds turn up along the streets', () => {
    const all = Array.from({ length: 900 }, (_, i) => roomOf({ id: 740 + (i % 150) }, 0, i % 4, i % 3)),
      share = ROOMS.map((_, k) => all.filter((r) => r === k).length / all.length);
    expect(all.map((r, i) => roomOf({ id: 740 + (i % 150) }, 0, i % 4, i % 3) === r).every(Boolean)).toBe(true);
    for (const s of share) expect(s).toBeGreaterThan(0.07);
    expect(share[0]).toBeGreaterThan(0.4);
  });

  it('tell the glass how high it is, what is behind it, and whether it is one store', () => {
    for (const [room, one] of [[0], [3], [2, 770], [1, 777]]) {
      const v = told(10.25, room, one),
        n = Math.floor(v / 64);
      expect([v - n * 64, n % 4, n > 3]).toEqual([10.25, room, one !== undefined]);
    }
  });
});

describe('a single store', () => {
  const start = START.changes.reduce(step, opening(board)),
    P = show(start).P,
    shops = on(P).filter((b) => stackOf(b)?.shops),
    id = shops.find((b) => b.floors === 4).id,
    pick = (on_, i = id) => ({ do: 'single', id: i, on: on_ });

  it('has one door in each wall, and every window belongs to it', () => {
    for (const k of ['common', 'office', 'stucco']) {
      const style = shopStyle(k);
      for (const wall of shopsOf(ring, style, true, true)) {
        expect(wall.openings.filter((o) => o.door)).toHaveLength(1);
        expect(new Set(wall.openings.map((o) => o.shop))).toEqual(new Set([0]));
      }
      // and the usual ones have a door each
      for (const wall of shopsOf(ring, style)) expect(wall.openings.filter((o) => o.door).map((o) => o.shop)).toEqual([...new Set(wall.openings.map((o) => o.shop))]);
      // the glass is where it was
      expect(shopsOf(ring, style, true, true).map((w) => w.openings.length)).toEqual(shopsOf(ring, style).map((w) => w.openings.length));
    }
    expect(STYLES.common.shop.every).toBe(3);
  });

  it('is one kind of store on every side', () => {
    for (const b of shops) expect(new Set([0, 1, 2, 3].flatMap((s) => [0, 1].map((k) => roomOf({ id: b.id, single: true }, 0, s, k)))).size).toBe(1);
  });

  it('is picked for one building, changes no floor area, and goes away again without a trace', () => {
    const S = step(start, pick(true));
    expect(show(S).P[id].single).toBe(true);
    for (const b of shops) if (b.id !== id) expect(show(S).P[b.id].single).toBeUndefined();
    expect(written(show(S).P)).toEqual(written(P));
    expect(step(S, pick(true))).toBe(S);
    expect(step(S, pick(false)).things[id]).toEqual(start.things[id]);
    // it stays with another floor on top
    expect(show(step(S, { do: 'less', id })).P[id].single).toBe(true);
  });

  it('needs shops on the ground floor', () => {
    const none = step(start, { do: 'stack', id, shops: false, parking: 0 });
    expect(step(none, pick(true))).toBe(none);
    expect(step(start, pick(true, on(P).find((b) => b.deck).id))).toBe(start);
    const floor = show(start).P[id].layers[0];
    expect(frontKind(show(start).P[id], floor)).toBe('shops');
  });
});

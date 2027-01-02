// The ramp up to the top of a deck, inside it or along a side (the user, 2027-01-02).
import { describe, expect, it } from 'vitest';
import known from '../../src/data/streets.json';
import { opening, show, step } from '../../src/layout/board.js';
import { overlap, polyArea } from '../../src/layout/clip.js';
import { groundOf, spacesIn } from '../../src/layout/edits.js';
import { fronts, gateOf } from '../../src/layout/gate.js';
import { flights, rampFor, roomFor, sidesOf } from '../../src/layout/ramps.js';
import { stallsOf } from '../../src/layout/stalls.js';
import { layoutOf } from '../../src/layout/start.js';
import { NAMED, readStreets } from '../../src/layout/streets.js';
import { RAMP } from '../../src/rules/zones.js';
import { board, data, on, written } from './helpers.js';

const streets = readStreets(data.ways, known),
  start = layoutOf(3).reduce(step, opening(board)),
  P = show(start).P,
  mains = NAMED.map(([n]) => n),
  town = (S, b) => {
    const t = { P: show(S).P, blocks: board.blocks, streets };
    return { gate: gateOf(b, t), fronts: fronts(b, t).map((f) => ({ ...f, main: mains.includes(f.street.name) })) };
  },
  of = (S, id) => ((b) => rampFor(b, town(S, b)))(show(S).P[id]),
  decks = on(P).filter((b) => b.deck),
  set = (id, to, at) => ({ do: 'ramp', id, to, ...(at && { at }) }),
  long = decks.filter((b) => roomFor(b, town(start, b)).side),
  mid = (r) => r.at(r.l / 2, 0);

describe('the ramp of a deck', () => {
  it('is there without a pick where there is room: in the middle, or else along a side', () => {
    const got = Object.fromEntries(decks.map((b) => [b.id, of(start, b.id)?.on ?? 'none']));
    expect(Object.values(got)).toContain('inside');
    expect(Object.values(got)).toContain('side');
    for (const b of decks) {
      const r = of(start, b.id);
      if (!r) continue;
      expect([r.l, r.w].map(Math.round)).toEqual([RAMP.l, RAMP.w]);
      expect(overlap([[r.ring]], groundOf(b))).toBeGreaterThan(0.99 * polyArea([r.ring]));
      // the one it had in the middle stays where it was
      if (b.ramp) expect(r.on).toBe('inside');
    }
  });

  it('starts at the end that is closer to where cars drive in, and stays out of their way', () => {
    for (const b of decks) {
      const r = of(start, b.id),
        { gate } = town(start, b);
      if (!r || !gate) continue;
      const m = [0, 1].map((k) => (gate.line[0][k] + gate.line[1][k]) / 2),
        off = (s) => Math.hypot(r.at(s, r.w / 2)[0] - m[0], r.at(s, r.w / 2)[1] - m[1]);
      expect(off(0)).toBeLessThan(off(r.l) + 0.01);
      expect(overlap([[r.ring]], [[[...gate.line, ...[...gate.line].reverse().map((p) => [p[0] - gate.n[0] * 20, p[1] - gate.n[1] * 20])]]])).toBeLessThan(1);
    }
  });

  it('is not along a main street by itself, and goes to any wall with room when it is dragged there', () => {
    expect(long.length).toBeGreaterThan(1);
    for (const b of long) {
      const t = town(start, b),
        main = t.fronts.filter((f) => f.main && f.w.l > 260),
        r = of(step(start, set(b.id, 'side')), b.id);
      for (const f of main) {
        const [m, q] = [mid(r), f.w.at(f.w.l / 2, 0)];
        if (t.fronts.length > main.length) expect(Math.hypot(m[0] - q[0], m[1] - q[1])).toBeGreaterThan(20);
        const moved = of(step(start, set(b.id, 'side', q)), b.id);
        expect(moved.on).toBe('side');
        expect(Math.hypot(mid(moved)[0] - q[0], mid(moved)[1] - q[1])).toBeLessThan(10);
      }
    }
  });

  it('has one along each wall with room, for the arrow keys', () => {
    for (const b of long) {
      const all = sidesOf(b, town(start, b));
      expect(all.length).toBeGreaterThan(0);
      all.forEach((r, i) => all.slice(0, i).forEach((q) => expect(Math.hypot(mid(r)[0] - mid(q)[0], mid(r)[1] - mid(q)[1])).toBeGreaterThan(20)));
    }
  });

  it('can be left out or moved, and changes no height, footprint or number of spaces', () => {
    for (const b of decks) {
      for (const to of ['inside', 'side', 'none']) {
        const S = step(start, set(b.id, to)),
          c = show(S).P[b.id];
        expect(written(show(S).P)).toEqual(written(P));
        expect(spacesIn(c, 681)).toEqual(spacesIn(b, 681));
        const r = of(S, b.id);
        expect(r?.on ?? 'none').toBe(to === 'none' || roomFor(b, town(start, b))[to] ? to : 'none');
      }
    }
    expect(step(start, set(decks[0].id, 'roof'))).toBe(start);
    expect(step(start, set(on(P).find((b) => !b.deck && !b.lot).id, 'side'))).toBe(start);
  });

  it('goes up one level at a time, to the top one', () => {
    for (const b of decks) {
      const up = flights(b);
      expect(up).toHaveLength(b.floors);
      expect(up[0][0]).toBe(0);
      up.slice(1).forEach(([low], i) => expect(low).toBe(up[i][1]));
      expect(up[up.length - 1][1]).toBeCloseTo(b.H, 1);
    }
  });

  it('has no parking space on it or at its ends', () => {
    for (const b of decks) {
      const r = of(start, b.id);
      if (!r) continue;
      const [poly] = b.layers[b.layers.length - 1].polys,
        list = stallsOf(poly, { ramp: r });
      for (const { at } of list) {
        const [s, d] = r.of(at);
        expect(s > -18 && s < r.l + 18 && d > -5 && d < r.w + 5, `${b.id} ${at}`).toBe(false);
      }
      expect(list.length, `${b.id}`).toBeGreaterThan(5);
    }
  });

  it('moves along with its deck', () => {
    const b = long[0],
      S = step(start, set(b.id, 'side', mid(of(start, b.id)))),
      T = step(S, { do: 'move', id: b.id, by: [0, 12] });
    if (T === S) return;
    const [p, q] = [mid(of(S, b.id)), mid(of(T, b.id))],
      [x, y] = show(T).P[b.id].at;
    expect(Math.hypot(q[0] - p[0] - x, q[1] - p[1] - y)).toBeLessThan(6);
  });
});

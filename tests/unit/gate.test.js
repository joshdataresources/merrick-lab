// The one opening where cars drive in and out (the user, 2026-12-25): on the quietest street, and wherever it is dragged to.
import { describe, expect, it } from 'vitest';
import START from '../../src/data/start.json';
import known from '../../src/data/streets.json';
import { opening, show, step } from '../../src/layout/board.js';
import { inside } from '../../src/layout/edits.js';
import { GATE, gateNear, gateOf, gatesOf, hasGate } from '../../src/layout/gate.js';
import { readStreets } from '../../src/layout/streets.js';
import { STYLES } from '../../src/look/facade.js';
import { board, data, on, written } from './helpers.js';

const streets = readStreets(data.ways, known),
  start = START.changes.reduce(step, opening(board)),
  after = (...ops) => ops.reduce(step, start),
  town = (S) => ({ P: show(S).P, blocks: board.blocks, streets }),
  gate = (S, id, grid) => gateOf(show(S).P[id], town(S), grid),
  decks = on(show(start).P).filter((b) => b.deck),
  mid = ({ line: [p, q] }) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
  apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]),
  parking = (b) => ({ do: 'stack', id: b.id, shops: false, parking: 1 }),
  houses = on(show(start).P).filter((b) => !b.deck && !b.lot && !b.up && b.floors > 2);

/** One square lot in one block, with a street of its own along each side: [name, width] for the south, the east, the north and the west. */
function square(sides, size = 100, more = {}) {
  const s = size,
    ring = [[0, 0], [s, 0], [s, s], [0, s]],
    foot = [[ring]],
    lines = [[[-200, -30], [s + 200, -30]], [[s + 30, -200], [s + 30, s + 200]], [[-200, s + 30], [s + 200, s + 30]], [[-30, -200], [-30, s + 200]]],
    b = { id: 1, deck: true, cells: [0], foot, layers: [{ y0: 0, y1: 11.4, polys: foot }], floors: 1, H: 11.4, ...more };
  return [b, { P: [{ id: 0, cell: true, foot }, b], blocks: [[ring]], streets: sides.map(([name, wide], i) => [...lines[i], name, wide]) }];
}

describe('where the cars go in', () => {
  it('is on the narrowest street that the block touches', () => {
    expect(gateOf(...square([['A', 40], ['B', 38], ['C', 26], ['D', 39]])).street).toBe('C');
    expect(gateOf(...square([['A', 24], ['B', 38], ['C', 26], ['D', 39]])).street).toBe('A');
  });

  it('is not on one of the two main streets when there is another one, however wide', () => {
    expect(gateOf(...square([['Merrick Ave', 45], ['B', 60], ['Sunrise Hwy', 50], ['Merrick Ave', 45]])).street).toBe('B');
    const [b, t] = square([['Merrick Ave', 45]]);
    expect(gateOf(b, t).street).toBe('Merrick Ave');
  });

  it('is in the middle of its wall, and wide enough for two lanes', () => {
    const g = gateOf(...square([['A', 20], ['B', 38], ['C', 26], ['D', 39]]));
    expect(g.line).toEqual([[50 - GATE.wide / 2, 0], [50 + GATE.wide / 2, 0]]);
    expect([g.wide, g.n]).toEqual([24, [0, -1]]);
  });

  it('has room for one lane on a short wall, and is not there at all on one that is too short', () => {
    const sides = [['A', 20], ['B', 38], ['C', 26], ['D', 39]];
    expect(gateOf(...square(sides, 26)).wide).toBe(GATE.one);
    expect(gateOf(...square(sides, 15))).toBe(null);
  });

  it('is not on a wall at the edge of the board, or one that looks at another building or somebody else’s lot', () => {
    expect(gateOf(...square([]))).toBe(null);
    const [b, t] = square([['A', 20], ['B', 38]]);
    // a lot of somebody else between the south wall and the street
    const block = [[[0, -40], [100, -40], [100, 100], [0, 100]]],
      strip = [[[[0, -40], [100, -40], [100, 0], [0, 0]]]];
    const far = { ...t, blocks: [block], streets: [[[-200, -70], [300, -70], 'A', 20], t.streets[1]] };
    expect(gateOf(b, { ...far, P: [...t.P, { id: 2, cell: true, foot: strip }] }).street).toBe('B');
    // its own yard is no reason
    expect(gateOf({ ...b, cells: [0, 2] }, { ...far, P: [...t.P, { id: 2, cell: true, foot: strip }] }).street).toBe('A');
    // but another building in that yard is
    expect(gateOf({ ...b, cells: [0, 2] }, { ...far, P: [...t.P, { id: 2, cell: true, foot: strip }, { id: 3, foot: strip, deck: true, layers: [] }] }).street).toBe('B');
  });

  it('goes between the windows of the building, and cuts none of them', () => {
    for (const style of ['common', 'townhouses', 'apartments'])
      for (const size of [100, 117, 131, 144]) {
        const { bay, window: { w } } = STYLES[style],
          [b, t] = square([['A', 20]], size),
          g = gateOf(b, t, STYLES[style]),
          ft = size / (Math.round(size / (bay * (STYLES[style].window.pair || 1))) * (STYLES[style].window.pair || 1)),
          [from, to] = g.line.map((p) => p[0]);
        expect(ft).toBeGreaterThan(5);
        for (let k = 0.5; k * ft < size; k++)
          for (const end of [[from - GATE.jamb, from], [to, to + GATE.jamb]]) expect(k * ft + w / 2 <= end[0] + 1e-6 || k * ft - w / 2 >= end[1] - 1e-6, `${style} ${size} window ${k}`).toBe(true);
      }
  });

  it('is on a real street for every deck of the board, and inside one of its walls', () => {
    expect(decks.length).toBe(5);
    const names = decks.map((b) => {
      const g = gate(start, b.id),
        m = mid(g);
      expect(g, b.id).toBeTruthy();
      expect(apart(...g.line)).toBeCloseTo(24, 3);
      // the deck is behind it, and in front of it the block ends, with nothing but its own yard on the way
      expect(b.foot.some((p) => inside(p, [m[0] - g.n[0], m[1] - g.n[1]]))).toBe(true);
      expect([4, 20, 40, 60].some((d) => !board.blocks.some((p) => inside(p, [m[0] + g.n[0] * d, m[1] + g.n[1] * d])))).toBe(true);
      return g.street;
    });
    for (const n of names) expect(['Merrick Ave', 'Sunrise Hwy']).not.toContain(n);
    expect(names).toContain('Foreman Pl');
    expect(names).toContain('Miller Pl');
  });

  it('is one for each building with parking on the ground floor, and none for the others', () => {
    let some = 0;
    for (const b of houses.slice(0, 40)) {
      expect(hasGate(b)).toBe(false);
      expect(gate(start, b.id)).toBe(null);
      const S = after(parking(b)),
        g = gate(S, b.id, STYLES.common);
      expect(hasGate(show(S).P[b.id])).toBe(true);
      if (g) some++;
      // with shops on the ground and parking over them, the plan has no place for it
      const T = after({ do: 'stack', id: b.id, shops: true, parking: 1 });
      expect(gate(T, b.id)).toBe(null);
    }
    expect(some).toBeGreaterThan(30);
  });
});

describe('dragging the opening', () => {
  const id = decks.find((b) => b.id === 820)?.id ?? decks[0].id,
    first = gate(start, id),
    to = (at, i = id) => ({ do: 'gate', id: i, at });

  it('moves it along the wall, and to another wall on a street, and nothing else changes', () => {
    const m = mid(first),
      u = [-first.n[1], first.n[0]],
      S = after(to([m[0] + u[0] * 40, m[1] + u[1] * 40]));
    expect(apart(mid(gate(S, id)), m)).toBeCloseTo(40, 0);
    expect(gate(S, id).street).toBe(first.street);
    expect(S.made).toEqual([id]);
    expect(written(show(S).P)).toEqual(written(show(start).P));
    // to the other side of the deck
    const b = show(start).P[id],
      xs = b.foot[0][0].map((p) => p[0]),
      ys = b.foot[0][0].map((p) => p[1]),
      c = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2],
      seen = new Set([[Math.min(...xs), c[1]], [Math.max(...xs), c[1]], [c[0], Math.min(...ys)], [c[0], Math.max(...ys)]].map((p) => gate(after(to(p)), id).street));
    expect(seen.size).toBeGreaterThan(1);
  });

  it('stops before a corner', () => {
    const [b, t] = square([['A', 20], ['B', 38], ['C', 26], ['D', 39]]);
    for (const [at, want] of [[[-30, 0], 0], [[4, -3], 0], [[96, -3], 100]]) {
      const [p, q] = gateOf({ ...b, gate: at }, t).line.map((c) => c[0]);
      expect(want ? 100 - q : p).toBeGreaterThanOrEqual(GATE.jamb);
      expect(want ? 100 - q : p).toBeLessThan(6);
    }
  });

  it('goes along when the deck is moved, and back to its own place when that wall is gone', () => {
    const m = mid(first),
      u = [-first.n[1], first.n[0]],
      at = [m[0] + u[0] * 40, m[1] + u[1] * 40],
      S = after(to(at)),
      moved = step(S, { do: 'move', id, by: [-3, 2] });
    if (moved !== S) expect(apart(show(moved).P[id].gate, [at[0] - 3, at[1] + 2])).toBeLessThan(0.2);
    const [b, t] = square([['A', 20], ['B', 38]]);
    expect(gateOf({ ...b, gate: [50, 300] }, t).street).toBe('A');
    expect(gateOf({ ...b, gate: [103, 60] }, t).street).toBe('B');
  });

  it('goes to the wall that is closest, however far the pointer is, and to each wall in turn with the keys', () => {
    const [b, t] = square([['A', 20], ['B', 38], ['C', 26], ['D', 39]]);
    expect(gateNear(b, t, null, [50, 300]).street).toBe('C');
    expect(gateNear(b, t, null, [400, 70])).toMatchObject({ street: 'B', line: [[100, 58], [100, 82]] });
    expect(gatesOf(b, t, null).map((g) => g.street)).toEqual(['A', 'C', 'B', 'D']);
    // what it says is where it then is
    for (const at of [[50, 300], [400, 70], [-20, 20]]) {
      const g = gateNear(b, t, null, at);
      expect(gateOf({ ...b, gate: mid(g) }, t)).toEqual(g);
    }
    expect(gateNear(...square([]), null, [0, 0])).toBe(null);
    expect(gatesOf(...square([]), null)).toEqual([]);
  });

  it('stays where it is when it is put there again, on every length of wall', () => {
    for (const [name, style] of [['none', null], ...Object.entries(STYLES)])
      for (let size = 24; size < 90; size += 1.5) {
        const [b, t] = square([['A', 20]], size);
        for (let x = 2; x < size; x += 5) {
          const g = gateNear(b, t, style, [x, -3]);
          if (!g) continue;
          expect(gateNear(b, t, style, mid(g)).line.map((p) => p[0].toFixed(2)), `${name}, ${size} ft, from ${x}`).toEqual(g.line.map((p) => p[0].toFixed(2)));
        }
      }
  });

  it('can be let go again, does nothing twice, and does nothing where there is none', () => {
    const S = after(to([0, 0])),
      T = step(S, to(null));
    expect(T.things[id]).toEqual(start.things[id]);
    expect(step(S, to([0, 0]))).toBe(S);
    expect(step(start, to(null))).toBe(start);
    for (const bad of [to([1]), to('here'), to([NaN, 2]), to([0, 0], houses[0].id), to([0, 0], 99999)]) expect(step(start, bad), JSON.stringify(bad)).toBe(start);
    // a building has it once it has parking on the ground floor
    const b = houses[0],
      P = after(parking(b));
    expect(step(P, to([5, 5], b.id)).things[b.id].gate).toEqual([5, 5]);
  });

  it('stays when levels are added and taken out', () => {
    const at = mid(first).map((v) => Math.round(v) + 7);
    for (const ops of [[to(at), { do: 'more', id }], [{ do: 'more', id }, to(at), { do: 'less', id }], [to(at), { do: 'facade', id, to: 'fins' }]]) {
      const S = after({ do: 'hold', on: false }, ...ops);
      expect(show(S).P[id].gate, JSON.stringify(ops)).toEqual(at);
    }
  });
});

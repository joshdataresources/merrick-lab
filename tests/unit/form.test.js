import { describe, expect, it } from 'vitest';
import { envelopeOf, neighbors, show, step, whyNot } from '../../src/layout/board.js';
import { groundOf } from '../../src/layout/edits.js';
import { floorsOf, wallsIn } from '../../src/layout/form.js';
import { bounds, crossLine, cutBy } from '../../src/layout/shape.js';
import { area, board, ground, lotAt, lots, on, open, opened, solid } from './helpers.js';

const rect = (x0, y0, x1, y1) => [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]];
const size = (polys) => { const b = bounds(polys); return [b[2] - b[0], b[3] - b[1]].map(Math.round); };
/** The plain block on the lot at a place. */
const on_ = (P, at) => on(P).find((b) => b.cells.includes(lotAt(P, at).id));

describe('the way a cut goes', () => {
  it('is the shorter one, or square to it when it is turned', () => {
    const lot = rect(0, 0, 100, 60),
      [a, b] = crossLine(lot, [40, 30]),
      [c, d] = crossLine(lot, [40, 30], true);
    expect(Math.abs(a[0] - b[0])).toBeLessThan(0.1);
    expect(Math.abs(c[1] - d[1])).toBeLessThan(0.1);
    expect(cutBy(lot, [c, d]).map(size)).toEqual([[100, 30], [100, 30]]);
  });

  it('can be turned for equal parts too', () => {
    const { P } = opened(),
      b = on_(P, [400, 600]),
      dims = (S) => S.made.map((i) => size(groundOf(show(S).P[i])));
    const [w, d] = size(groundOf(b)),
      across = dims(open({ do: 'split', id: b.id, n: 2 })),
      other = dims(open({ do: 'split', id: b.id, n: 2, turn: true }));
    expect(across).toHaveLength(2);
    expect(other).toHaveLength(2);
    // one of them halves the width, and the other the depth
    const halves = ([p, q]) => (Math.abs(p[0] + q[0] - w) < 3 ? 'w' : Math.abs(p[1] + q[1] - d) < 3 ? 'd' : '');
    expect(new Set([halves(across), halves(other)])).toEqual(new Set(['w', 'd']));
  });
});

describe('merging', () => {
  const { P } = opened(),
    a = on_(P, [-690, 700]),
    b = P[neighbors(open(), a.id).find((i) => !P[i].cell)];

  it('joins two buildings on one block over the ground between them, also when that is wider than an alley', () => {
    // both pushed back from each other
    const [x0, , x1] = bounds(groundOf(a)),
      [u0, , u1] = bounds(groundOf(b)),
      side = (x0 + x1) / 2 < (u0 + u1) / 2 ? ['east', 'west'] : ['west', 'east'],
      S = open({ do: 'pull', id: a.id, side: side[0], by: -12 }, { do: 'pull', id: b.id, side: side[1], by: -12 }),
      gap = Math.max(bounds(groundOf(show(S).P[a.id]))[0], bounds(groundOf(show(S).P[b.id]))[0]) - Math.min(bounds(groundOf(show(S).P[a.id]))[2], bounds(groundOf(show(S).P[b.id]))[2]);
    expect(gap).toBeGreaterThan(20);
    expect(whyNot(S, a.id, b.id)).toBe(null);
    const T = step(S, { do: 'merge', ids: [a.id, b.id] }),
      c = show(T).P[a.id];
    expect(groundOf(c)).toHaveLength(1);
    expect(area(groundOf(c))).toBeGreaterThan(area(ground(show(S).P[a.id])) + area(ground(show(S).P[b.id])) + 500);
    expect(solid(c)).toBe(true);
  });

  it('says why two can not become one', () => {
    const deck = on(P).find((d) => d.deck),
      by = neighbors(open(), deck.id),
      far = on_(P, [400, 600]),
      S = open();
    expect(whyNot(S, a.id, far.id)).toBe('apart');
    // across a street
    expect(by.includes(far.id)).toBe(false);
    const beside = on(P).filter((m) => !m.deck).map((m) => [m, whyNot(S, deck.id, m.id)]);
    expect(beside.some(([, w]) => w === 'type')).toBe(true);
    const t2 = lotAt(P, [-1150, 600]),
      t3 = lots(P).find((c) => c.zone === 'T3' && whyNot(S, t2.id, c.id) === 'zone') || lots(P).find((c) => c.zone !== 'T2' && lots(P).some((d) => d.zone === 'T2' && whyNot(S, d.id, c.id) === 'zone'));
    expect(t3).toBeTruthy();
    expect(whyNot(S, S.main, a.cells[0])).toBe('kept');
  });
});

describe('a lot line that is moved', () => {
  const S = open(),
    { P } = show(S),
    a = lotAt(P, [-690, 700]),
    // a side of it that it shares with another lot
    walls = wallsIn(a.foot).map((w) => ({ ...w, over: lotAt(P, [0, 1].map((k) => (w.wall[0][k] + w.wall[1][k]) / 2 + w.n[k] * 3)) })).filter((w) => w.over && w.over.zone === a.zone);

  it('gives the lot ground of the lot beside it, and the other way, and the plain blocks follow', () => {
    expect(walls.length).toBeGreaterThan(0);
    const { wall, over } = walls[0];
    for (const by of [8, -8]) {
      const T = step(S, { do: 'line', id: a.id, wall, by }),
        Q = show(T).P,
        [d, e] = [a, over].map((c) => area(Q[c.id].foot) - area(P[c.id].foot));
      expect(Math.sign(d)).toBe(Math.sign(by));
      expect(d + e).toBeCloseTo(0, -1);
      // nothing of it is lost, and nothing is in two lots
      expect(lots(Q).reduce((s, c) => s + area(c.foot), 0)).toBeCloseTo(lots(P).reduce((s, c) => s + area(c.foot), 0), -2);
      const block = on(Q).find((b) => b.fill === a.id);
      expect(area(ground(block))).toBeCloseTo(area(Q[a.id].foot), -1);
    }
  });

  it('takes in the whole lot beside it when too little of that is left', () => {
    const { wall, over, n } = walls[0],
      b = bounds(over.foot),
      T = step(S, { do: 'line', id: a.id, wall, by: Math.abs(n[0]) > Math.abs(n[1]) ? b[2] - b[0] - 2 : b[3] - b[1] - 2 });
    expect(T.things[over.id].into).toBe(a.id);
  });

  it('stays off the street, the main park, and between T2 and other zones', () => {
    // the street side has no lot to take from or to give to
    const street = wallsIn(a.foot).find((w) => !lotAt(P, [0, 1].map((k) => (w.wall[0][k] + w.wall[1][k]) / 2 + w.n[k] * 3)));
    expect(street).toBeTruthy();
    for (const by of [10, -10]) expect(step(S, { do: 'line', id: a.id, wall: street.wall, by })).toBe(S);
    let tried = 0;
    for (const c of lots(P).filter((x) => x.zone !== 'T2' && x.zone !== 'park'))
      for (const w of wallsIn(c.foot)) {
        const o = lotAt(P, [0, 1].map((k) => (w.wall[0][k] + w.wall[1][k]) / 2 + w.n[k] * 3));
        if (!o || o.zone !== 'T2' || tried > 5) continue;
        tried++;
        const T = step(S, { do: 'line', id: c.id, wall: w.wall, by: 6 });
        expect(area(show(T).P[o.id].foot)).toBeCloseTo(area(o.foot), 0);
      }
    expect(tried).toBeGreaterThan(0);
    const park = P[S.main],
      T = step(S, { do: 'line', id: park.id, wall: wallsIn(park.foot)[0].wall, by: 10 });
    expect(T).toBe(S);
  });
});

describe('floors that are shaped one by one', () => {
  const S = open(),
    { P } = show(S),
    b = on_(P, [60, -60]), // a T5 building north of the station
    id = b.id,
    top = (polys, side) => wallsIn(polys).sort((p, q) => q.len - p.len).find((w) => Math.round(w.n[0]) === side[0] && Math.round(w.n[1]) === side[1]),
    wall = top(b.layers[5].polys, [0, 1]) || wallsIn(b.layers[5].polys)[0];

  it('steps in on the floors that are picked and on no other, and keeps the number of floors and the height', () => {
    const T = step(S, { do: 'wall', id, from: 4, to: 5, wall: wall.wall, by: -10 }),
      c = show(T).P[id];
    expect([c.floors, c.H]).toEqual([b.floors, b.H]);
    expect(solid(c)).toBe(true);
    const was = floorsOf(b).map((f) => area(f.polys)),
      now = floorsOf(c).map((f) => area(f.polys));
    expect(now.slice(0, 4).map(Math.round)).toEqual(was.slice(0, 4).map(Math.round));
    for (const i of [4, 5]) expect(was[i] - now[i]).toBeCloseTo(10 * wall.len, -2);
    // the roof of the floor under them shows
    expect(floorsOf(c).map((f) => f.roof)).toEqual([false, false, false, true, false, true]);
    // it still covers its ground
    expect(area(groundOf(c))).toBeCloseTo(area(groundOf(b)), 0);
  });

  it('pushes out up to the envelope and no further', () => {
    const T = step(S, { do: 'wall', id, from: 0, to: 5, wall: wall.wall, by: -20 }),
      back = wallsIn(floorsOf(show(T).P[id])[2].polys).find((w) => Math.abs(w.len - wall.len) < 1 && w.n[0] * wall.n[0] + w.n[1] * wall.n[1] > 0.99),
      U = step(T, { do: 'wall', id, from: 2, to: 3, wall: back.wall, by: 500 }),
      c = show(U).P[id],
      env = envelopeOf(U, id);
    // a push out over the lower floors, as far as the lot goes
    expect(area(floorsOf(c)[2].polys)).toBeCloseTo(area(floorsOf(b)[2].polys), -2);
    expect(area(floorsOf(c)[1].polys)).toBeLessThan(area(floorsOf(c)[2].polys));
    expect(area(env.foot)).toBeGreaterThanOrEqual(area(floorsOf(c)[2].polys) - 5);
    // up against it, nothing changes
    expect(step(U, { do: 'wall', id, from: 2, to: 2, wall: wall.wall, by: 5 })).toBe(U);
  });

  it('keeps every floor in one piece, big enough to stand and on the floor under it', () => {
    expect(step(S, { do: 'wall', id, from: 5, to: 5, wall: wall.wall, by: -500 })).toBe(S);
    expect(step(S, { do: 'wall', id, from: 3, to: 9, wall: wall.wall, by: -5 })).not.toBe(S); // floors past the top do not count
    expect(step(S, { do: 'wall', id, from: 0, to: 0, wall: [[0, 0], [1, 0]], by: -5 })).toBe(S);
  });

  it('has the height and the ground of its zone and its lots as the envelope', () => {
    const e = envelopeOf(S, id),
      lot = P[b.cells[0]];
    expect([e.least, e.most]).toEqual([6, 8]);
    expect(e.H).toBeCloseTo(board.usual.ground + 7 * board.usual.upper, 0);
    expect(area(e.foot)).toBeCloseTo(area(lot.foot), -1);
    // a zone without a rule has no height. A plain block would go with the rule, so this one is changed by hand
    const T = step(step(S, { do: 'more', id }), { do: 'rule', zone: 'T5', set: { least: null, most: null, start: null } });
    expect(envelopeOf(T, id).most).toBe(undefined);
  });

  it('can have a look and balconies of its own on some floors, which stay with them', () => {
    const T = [{ do: 'face', id, from: 0, to: 0, style: 'office' }, { do: 'balcony', id, from: 2, to: 3, n: 2 }].reduce(step, S),
      f = floorsOf(show(T).P[id]);
    expect(f.map((x) => x.face)).toEqual(['office', undefined, undefined, undefined, undefined, undefined]);
    expect(f.map((x) => x.balcony)).toEqual([undefined, undefined, 2, 2, undefined, undefined]);
    // back to the look of the building
    expect(floorsOf(show(step(T, { do: 'face', id, from: 0, to: 0, style: null })).P[id])[0].face).toBe(undefined);
    expect(step(T, { do: 'face', id, from: 0, to: 0, style: 'castle' })).toBe(T);
    // one more floor, and they are still there
    const U = step(T, { do: 'more', id });
    expect(floorsOf(show(U).P[id]).filter((x) => x.balcony === 2).length).toBeGreaterThanOrEqual(2);
    // full floors again, without them
    const V = step(step(T, { do: 'wall', id, from: 5, to: 5, wall: wall.wall, by: -10 }), { do: 'plain', id }),
      g = floorsOf(show(V).P[id]);
    expect(new Set(g.map((x) => Math.round(area(x.polys)))).size).toBe(1);
    expect(g.every((x) => x.face === undefined && x.balcony === undefined)).toBe(true);
  });
});

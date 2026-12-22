import { describe, expect, it } from 'vitest';
import { overlap } from '../../src/layout/clip.js';
import { between, bounds, boxIn, isBox } from '../../src/layout/shape.js';
import { neighbors, openLots, spot, step, underLine } from '../../src/layout/board.js';
import { area, board, data, drawn, drop, EMPTY, ground, id, land, lot, lotAt, lots, NEW, on, only, open, opened, run, solid, state } from './helpers.js';

const cut = (line, ...ids) => ({ do: 'cut', ids, line });
const merge = (...ids) => ({ do: 'merge', ids });
const DECK = id('Two-level parking deck'),
  GROCERY = id('Grocery building'),
  PLAIN = run();
// places on the plan, as [x, y] in ft
const PINK = lotAt(PLAIN.P, [-232, 1134]), // the parking deck lot west of Merrick Ave, in one of the sketches
  BOXES = [67, 71, 75, 77].map((i) => lot(PLAIN.P[i].on[0])), // the block with four small buildings
  SLANT = 90; // the white building on the slanted street

describe('the Blender design', () => {
  it('has every building, and a lot under each of them that stays there', () => {
    expect(on(PLAIN.P)).toHaveLength(drawn.length);
    expect(lots(PLAIN.P)).toHaveLength(data.lots.length);
    expect(on(PLAIN.P).filter((b) => !b.on.length)).toEqual([]);
    expect(on(PLAIN.P).some((b) => b.changed)).toBe(false);
  });

  it('has the same zones that the design was read with', () => {
    expect(on(PLAIN.P).filter((b) => b.zone !== drawn[b.id].zone).map((b) => b.name)).toEqual([]);
  });

  it('shows the ground that is free on each lot', () => {
    for (const c of lots(PLAIN.P)) expect(overlap(c.free, on(PLAIN.P).flatMap(ground))).toBeLessThan(60);
    const c = lots(run(EMPTY).P).find((l) => l.build);
    expect(c.free).toBe(c.foot);
  });

  it('keeps the house lots as they are until T2 is given a height', () => {
    const house = lots(PLAIN.P).find((c) => c.zone === 'T2').id;
    expect(run(drop('building', house)).P).toEqual(PLAIN.P);
    expect(run({ do: 'rule', zone: 'T2', set: { start: 2 } }, drop('building', house)).P.at(-1)).toMatchObject({ zone: 'T2', floors: 2 });
  });

  it('keeps T2 to the house lots: they stay T2, and no other lot becomes T2', () => {
    const house = lots(PLAIN.P).find((c) => c.zone === 'T2').id,
      other = lots(PLAIN.P).find((c) => c.zone === 'T3').id;
    expect(run({ do: 'zone', ids: [house], to: 'T3' }).P).toEqual(PLAIN.P);
    expect(run({ do: 'zone', ids: [other], to: 'T2' }).P).toEqual(PLAIN.P);
    // painted over both, only the other one changes
    const P = run({ do: 'zone', ids: [house, other], to: 'T4' }).P;
    expect([P[house].zone, P[other].zone]).toEqual(['T2', 'T4']);
    // nor does it become one lot with a lot of another zone beside it
    const L = lots(PLAIN.P),
      box = (c) => bounds(c.foot),
      near = (a, b) => !(a[2] < b[0] || b[2] < a[0] || a[3] < b[1] || b[3] < a[1]),
      [h, n] = L.filter((c) => c.zone === 'T2').flatMap((a) => L.filter((c) => c.zone === 'T3' && near(box(a), box(c)) && between(a.foot, c.foot)).map((c) => [a.id, c.id]))[0];
    expect(run({ do: 'merge', ids: [h, n] }).P).toEqual(PLAIN.P);
    expect(run({ do: 'merge', ids: [n, h] }).P).toEqual(PLAIN.P);
  });
});

describe('dropping a building or parking on a lot', () => {
  const T5 = lots(PLAIN.P).find((c) => c.zone === 'T5' && area(c.foot) > 6000).id;

  it('fills the whole lot, with the floors of its zone', () => {
    const { P, made } = run(EMPTY, drop('building', T5)),
      b = P[made[0]];
    expect(made).toEqual([P.length - 1]);
    expect(b).toMatchObject({ name: 'Building', deck: false, floors: 6, zone: 'T5', changed: true });
    expect(area(ground(b))).toBeCloseTo(area(P[T5].foot), -1);
    expect(P[T5].free).toEqual([]);
    const p = run(EMPTY, drop('deck', T5));
    expect(p.P[p.made[0]]).toMatchObject({ name: 'Parking', deck: true, floors: 2 });
  });

  it('puts a straight box on an odd lot when asked', () => {
    const odd = lots(PLAIN.P).filter((c) => c.build && area(c.foot) > 3000 && !isBox(c.foot));
    expect(odd.length).toBeGreaterThan(5);
    for (const c of odd.slice(0, 12)) {
      const { P, made } = run(EMPTY, { ...drop('building', c.id), fit: 'box' }),
        b = P[made[0]];
      expect(ground(b)[0][0]).toHaveLength(4);
      expect(overlap(ground(b), c.foot)).toBeGreaterThan(0.98 * area(ground(b)));
      // and back to the whole lot, and to the box again
      const whole = run(EMPTY, { ...drop('building', c.id), fit: 'box' }, { do: 'shape', id: b.id, fit: 'lot' }).P[b.id];
      expect(area(ground(whole)) / area(c.foot)).toBeCloseTo(1, 2);
      expect(whole.floors).toBe(b.floors);
      expect(area(ground(run(EMPTY, drop('building', c.id), { do: 'shape', id: b.id, fit: 'box' }).P[b.id])) / area(ground(b))).toBeCloseTo(1, 2);
    }
  });

  it('covers lots side by side with one mass, and leaves out one across the street', () => {
    const { P } = run(EMPTY),
      a = lots(P).find((c) => c.zone === 'T5' && neighbors(state(EMPTY), c.id).some((k) => P[k].build)),
      n = neighbors(state(EMPTY), a.id).find((k) => P[k].build),
      far = lots(P).find((c) => c.zone === 'T3');
    const r = run(EMPTY, drop('deck', a.id, n, far.id)),
      b = r.P[r.made[0]];
    expect(ground(b)).toHaveLength(1);
    expect(area(ground(b))).toBeGreaterThan(area(a.foot) + area(P[n].foot) - 100);
    expect(r.P[far.id].free).toEqual(far.foot);
  });

  it('switches the type of something that is there', () => {
    expect(run(drop('deck', GROCERY)).P[GROCERY]).toMatchObject({ deck: true, floors: 2, name: 'Grocery building, now parking' });
    expect(run(drop('deck', GROCERY), drop('building', GROCERY)).P).toEqual(PLAIN.P);
    expect(run(drop('building', GROCERY)).P).toEqual(PLAIN.P);
  });

  it('uses the rest of a lot that already has something big on it', () => {
    const c = lots(PLAIN.P).find((l) => l.build && area(l.free) > 1500 && area(l.free) < 0.45 * area(l.foot)),
      r = run(drop('building', c.id)),
      b = r.P[r.made[0]];
    expect(on(r.P)).toHaveLength(drawn.length + 1);
    expect(overlap(ground(b), on(PLAIN.P).flatMap(ground))).toBeLessThan(60);
  });

  it('is skipped when it makes no sense', () => {
    for (const o of [{ do: 'drop', as: 'deck' }, drop('deck', 9999), drop('castle', T5), drop('deck', null), { do: 'nonsense', id: 1 }, { do: 'cut', ids: [GROCERY], line: 'x' }]) expect(run(o).P).toEqual(PLAIN.P);
  });
});

describe('the sketches of 2026-12-19', () => {
  it('can cut the building on the slanted street into five', () => {
    const b = PLAIN.P[SLANT],
      ys = ground(b)[0][0].map((p) => p[1]),
      [y0, y1] = [Math.min(...ys), Math.max(...ys)],
      ops = [];
    for (let i = 1; i < 5; i++) {
      const y = y0 + ((y1 - y0) * i) / 5,
        line = [[-2000, y], [2000, y]];
      ops.push(cut(line, ...underLine(state(...ops), [[ground(b)[0][0][0][0] - 300, y], [ground(b)[0][0][0][0] + 300, y]]).filter((i) => run(...ops).P[i].part?.key === SLANT || i === SLANT)));
    }
    const P = run(...ops).P,
      parts = on(P).filter((m) => m.part);
    expect(parts).toHaveLength(5);
    expect(parts.reduce((a, m) => a + area(ground(m)), 0)).toBeCloseTo(area(ground(b)), -2);
    expect(new Set(parts.map((m) => m.name)).size).toBe(5);
    expect(parts.every(solid)).toBe(true);
    // each one is its own building
    expect(run(...ops, { do: 'erase', id: parts[2].id }).P.filter((m) => m.into === undefined && m.part)).toHaveLength(4);
  });

  it('can split the pink lot into mass, parking and mass, over the building that is there', () => {
    const ys = PINK.foot[0][0].map((p) => p[1]),
      [y0, y1] = [Math.min(...ys), Math.max(...ys)],
      at = (k) => [[-3000, y0 + (y1 - y0) * k], [3000, y0 + (y1 - y0) * k]],
      one = run(cut(at(0.3), PINK.id)),
      two = [cut(at(0.3), PINK.id), cut(at(0.75), ...one.made)],
      pieces = run(...two).made.map((i) => run(...two).P[i]);
    const all = lots(run(...two).P).filter((c) => c.cut);
    expect(all.length).toBeGreaterThanOrEqual(3);
    expect(all.reduce((a, c) => a + area(c.foot), 0)).toBeCloseTo(area(PINK.foot), -2);
    expect(pieces.length).toBeGreaterThan(1);
    const r = run(...two, { do: 'zone', ids: [all[0].id], to: 'T4' }, drop('building', all[0].id), drop('deck', all[1].id), drop('building', all[2].id)),
      made = r.P.slice(-3);
    expect(made.map((b) => [b.deck, b.floors])).toEqual([[false, 4], [true, 2], [false, 1]]);
    expect(made.every((b, i) => overlap(ground(b), all[i].foot) > 0.98 * area(ground(b)))).toBe(true);
  });

  it('can cut the L-shaped buildings at their notches', () => {
    for (const i of [GROCERY, 54]) {
      const r = ground(PLAIN.P[i])[0][0],
        // a corner that turns the other way is a notch
        wind = Math.sign(r.reduce((a, [x, y], k) => a + x * r[(k + 1) % r.length][1] - r[(k + 1) % r.length][0] * y, 0)),
        k = r.findIndex((p, j) => {
          const [a, b] = [r[(j + r.length - 1) % r.length], r[(j + 1) % r.length]],
            c = (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]);
          return c * wind < -400;
        });
      expect(k, PLAIN.P[i].name).toBeGreaterThan(-1);
      const p = r[k],
        a = r[(k + r.length - 1) % r.length],
        l = Math.hypot(p[0] - a[0], p[1] - a[1]),
        u = [(p[0] - a[0]) / l, (p[1] - a[1]) / l],
        done = run(cut([[p[0] - u[0] * 5, p[1] - u[1] * 5], [p[0] + u[0] * 2000, p[1] + u[1] * 2000]], i));
      expect(done.made, PLAIN.P[i].name).toHaveLength(2);
      expect(done.made.every((j) => solid(done.P[j]))).toBe(true);
    }
  });

  it('allows massing over the whole block with the four small buildings', () => {
    const small = [67, 71, 75, 77];
    // each lot takes a new building in place of the small one
    const r = run(...BOXES.map((i) => drop('building', i)));
    expect(small.map((i) => r.P[i].into)).toEqual([null, null, null, null]);
    const made = r.P.filter((b) => b.made && b.into === undefined);
    expect(made).toHaveLength(4);
    expect(made.map((b) => [b.zone, b.floors])).toEqual(Array(4).fill(['T4', 4]));
    // or one mass over all of them, and the fifth lot of the block
    const FIFTH = neighbors(state(), BOXES[0]).concat(neighbors(state(), BOXES[1]), neighbors(state(), BOXES[2])).find((k) => !BOXES.includes(k));
    const one = run(drop('building', ...BOXES, FIFTH)),
      b = one.P[one.made[0]];
    expect(small.map((i) => one.P[i].into)).toEqual([null, null, null, null]);
    expect(ground(b)).toHaveLength(1);
    expect(area(ground(b))).toBeGreaterThan(0.97 * [...BOXES, FIFTH].reduce((a, k) => a + area(PLAIN.P[k].foot), 0));
  });
});

describe('cutting', () => {
  it('leaves every drawn building and deck whole in all other ways, floor by floor', () => {
    for (const b of on(PLAIN.P)) {
      const r = run({ do: 'split', id: b.id, n: 2 });
      if (area(ground(b)) < 1000) continue;
      expect(r.made.length, b.name).toBeGreaterThan(1);
      const parts = r.made.map((i) => r.P[i]);
      expect(parts.reduce((a, m) => a + area(ground(m)), 0) / area(ground(b)), b.name).toBeCloseTo(1, 2);
      for (const m of parts) expect(solid(m), m.name).toBe(true);
      expect(Math.max(...parts.map((m) => m.H)), b.name).toBeCloseTo(b.H, 1);
    }
  });

  it('gives equal parts across the longer way, and the parking spaces go with them', () => {
    const r = run({ do: 'split', id: DECK, n: 4 }),
      parts = r.made.map((i) => r.P[i]);
    expect(parts).toHaveLength(4);
    expect(parts.reduce((a, m) => a + m.spaces.n, 0)).toBeCloseTo(PLAIN.P[DECK].spaces.n, 3);
    const box = on(PLAIN.P).find((b) => isBox(ground(b)) && area(ground(b)) > 6000),
      q = run({ do: 'split', id: box.id, n: 4 });
    for (const i of q.made) expect(area(ground(q.P[i])) / area(ground(box))).toBeCloseTo(0.25, 1);
  });

  it('cuts a building at the lot lines', () => {
    const b = on(PLAIN.P).find((m) => m.on.length === 3 && !m.lot),
      r = run({ do: 'split', id: b.id, by: 'lots' });
    expect(r.made.length).toBeGreaterThan(1);
    expect(r.made.reduce((a, i) => a + area(ground(r.P[i])), 0)).toBeCloseTo(area(ground(b)), -2);
  });

  it('does nothing when a part would be too small, or the line misses', () => {
    const [x, y] = ground(PLAIN.P[GROCERY])[0][0].reduce((m, p) => (p[0] < m[0] ? p : m));
    expect(run(cut([[x + 1, y - 900], [x + 1, y + 900]], GROCERY)).P).toEqual(PLAIN.P);
    expect(run(cut([[9000, 0], [9000, 100]], GROCERY)).P).toEqual(PLAIN.P);
  });
});

describe('merging', () => {
  it('undoes a cut, in one building', () => {
    const a = run({ do: 'split', id: GROCERY, n: 2 }).made,
      r = run({ do: 'split', id: GROCERY, n: 2 }, merge(...a)),
      b = r.P[a[0]];
    expect(r.P[a[1]].into).toBe(a[0]);
    expect(area(ground(b))).toBeCloseTo(area(ground(PLAIN.P[GROCERY])), -2);
    expect(solid(b)).toBe(true);
  });

  it('gives the first one\'s floors, and never joins a building with parking', () => {
    const i = id('Library Row, lot 3'),
      j = neighbors(state(), i).find((k) => !PLAIN.P[k].cell),
      deck = { do: 'put', id: i, as: 'deck' };
    expect(run(deck, merge(i, j)).P).toEqual(run(deck).P);
    const r = run(deck, { do: 'put', id: j, as: 'deck' }, merge(i, j));
    expect(r.P[i]).toMatchObject({ deck: true, floors: 2 });
    expect(r.P[j].into).toBe(i);
  });

  it('takes an open lot into the building beside it, and leaves the lot line where it is', () => {
    const b = on(PLAIN.P).find((m) => !m.deck && !m.lot && neighbors(state(), m.id).some((k) => PLAIN.P[k].cell && area(PLAIN.P[k].free) > 2000)),
      k = neighbors(state(), b.id).find((n) => PLAIN.P[n].cell && area(PLAIN.P[n].free) > 2000),
      r = run(merge(b.id, k));
    expect(area(ground(r.P[b.id]))).toBeGreaterThan(area(ground(b)) + 1800);
    expect(r.P[k].into).toBe(undefined);
  });

  it('joins lots into one', () => {
    const a = lots(PLAIN.P).find((c) => c.zone === 'T5' && neighbors(state(), c.id).length),
      n = neighbors(state(), a.id)[0],
      r = run(merge(a.id, n));
    expect(r.P[n].into).toBe(a.id);
    expect(r.P[a.id].foot).toHaveLength(1);
    expect(area(r.P[a.id].foot)).toBeGreaterThan(area(a.foot) + area(PLAIN.P[n].foot) - 50);
    const back = opened(merge(a.id, n), { do: 'plan' }).P;
    expect(lots(back).map((c) => [c.id, c.foot])).toEqual(lots(opened().P).map((c) => [c.id, c.foot]));
    expect(on(back).map((b) => area(ground(b))).sort()).toEqual(on(opened().P).map((b) => area(ground(b))).sort());
  });

  it('takes in one that is let go over it, and never joins two that are apart', () => {
    const [i, j] = [GROCERY, id('Library Row, lot 3')];
    expect(run(merge(i, j)).P).toEqual(PLAIN.P);
    const mid = (r) => [0, 1].map((k) => { const v = r.map((p) => p[k]); return (Math.min(...v) + Math.max(...v)) / 2; }),
      by = mid(boxIn(ground(PLAIN.P[i]))[0]).map((v, k) => v - mid(ground(PLAIN.P[j])[0][0])[k]),
      r = run({ ...merge(i, j), by });
    expect(spot(state(), j, by)).toEqual({ by, onto: i });
    expect(r.P[j].into).toBe(i);
    expect(overlap(ground(r.P[i]), on(r.P).filter((b) => b.id !== i).flatMap(ground))).toBeLessThan(60);
  });
});

describe('the plan\'s rules', () => {
  const T5 = lots(PLAIN.P).filter((c) => c.zone === 'T5' && area(c.foot) > 4000).map((c) => c.id),
    n = NEW;

  it('keep floors within the zone, until that is switched off', () => {
    const at = (f, ...more) => run(EMPTY, ...more, drop('building', T5[0]), { do: 'floors', id: n, n: f }).P[n].floors;
    expect([at(20), at(7), at(1)]).toEqual([8, 7, 6]);
    expect(at(20, { do: 'hold', on: false })).toBe(20);
    const up = Array(9).fill({ do: 'more', id: n });
    expect(run(EMPTY, drop('building', T5[0]), ...up).P[n].floors).toBe(8);
  });

  it('let a drawn building outside them only come closer', () => {
    const b = on(PLAIN.P).find((m) => m.rule && m.floors < m.rule.least && !m.deck);
    expect(run({ do: 'less', id: b.id }).P).toEqual(PLAIN.P);
    expect(run({ do: 'more', id: b.id }).P[b.id].floors).toBe(b.floors + 1);
    expect(run({ do: 'floors', id: b.id, n: 50 }).P[b.id].floors).toBe(b.rule.most);
  });

  it('change the new buildings that follow them, and not the drawn ones', () => {
    const r = run(EMPTY, drop('building', T5[0]), drop('building', T5[1]), { do: 'floors', id: n + 1, n: 8 }, { do: 'rule', zone: 'T5', set: { most: 7, start: 7 } });
    expect([r.P[n].floors, r.P[n + 1].floors]).toEqual([7, 7]);
    const d = run({ do: 'rule', zone: 'T5', set: { start: 8 } });
    expect(on(d.P).map((b) => b.floors)).toEqual(on(PLAIN.P).map((b) => b.floors));
    expect(d.rules.T5).toEqual({ least: 6, most: 8, start: 8 });
  });

  it('change with the zone of a lot, also back', () => {
    const ops = [EMPTY, drop('building', T5[0]), { do: 'zone', ids: [T5[0]], to: 'T3' }];
    expect(run(...ops).P[n]).toMatchObject({ zone: 'T3', floors: 3 });
    expect(run(...ops, { do: 'plan' }).P[n]).toMatchObject({ zone: 'T5', floors: 6 });
    expect(run(...ops, { do: 'zone', ids: [T5[0]], to: 'moon' }).P[n].zone).toBe('T3');
  });

  it('fit a drawn building when asked', () => {
    for (const { id: i } of drawn) {
      const b = run({ do: 'match', id: i }).P[i];
      if (b.rule) expect([b.floors >= b.rule.least, b.floors <= b.rule.most, solid(b)], b.name).toEqual([true, true, true]);
    }
  });

  it('fill the lots, and leave the commercial ones, the parks and the existing buildings', () => {
    const r = run(EMPTY, { do: 'fill' }),
      made = on(r.P);
    expect(made.length).toBeGreaterThan(80);
    expect(new Set(made.map((b) => b.zone))).toEqual(new Set(['T5', 'T4', 'T3', 'mix', 'deck']));
    for (const b of made) expect([b.deck, b.floors], b.zone).toEqual({ T3: [false, 3], T4: [false, 4], T5: [false, 6], mix: [false, 6], deck: [true, 2] }[b.zone]);
    expect(openLots(state(EMPTY, { do: 'fill' }))).toEqual([]);
    const stays = board.stays.flatMap((s) => s.ground);
    expect(overlap(made.flatMap(ground), stays)).toBeLessThan(0.1 * area(stays));
  });
});

describe('moving, stretching and erasing', () => {
  const T5 = lots(PLAIN.P).find((c) => c.zone === 'T5' && area(c.foot) > 6000).id,
    n = NEW;

  it('moves one and nothing else, and puts it back', () => {
    const i = id('Library Row, lot 3'),
      alone = only(i, GROCERY),
      to = { do: 'move', id: GROCERY, by: [-60, -20] },
      was = run(...alone).P,
      r = run(...alone, to);
    expect(r.P[GROCERY].at).toEqual([-60, -20]);
    expect(ground(r.P[GROCERY])[0][0][0]).toEqual(ground(PLAIN.P[GROCERY])[0][0][0].map((v, k) => expect.closeTo(v + [-60, -20][k], 5)));
    expect(r.P[i]).toEqual(was[i]);
    expect(run(...alone, to, { do: 'back', id: GROCERY }).P).toEqual(was);
  });

  it('stands on the deck it is moved onto, and goes up with it', () => {
    const i = id('Library Row, lot 3'),
      mid = (polys) => [0, 1].map((k) => { const v = polys.flatMap((p) => p[0].map((c) => c[k])); return (Math.min(...v) + Math.max(...v)) / 2; }),
      by = mid(PLAIN.P[DECK].foot).map((v, k) => v - mid(ground(PLAIN.P[i]))[k]),
      go = { do: 'move', id: i, by };
    expect(run(go).P[i]).toMatchObject({ under: DECK, up: PLAIN.P[DECK].H });
    expect(run(go, { do: 'more', id: DECK }).P[i].up).toBeGreaterThan(PLAIN.P[DECK].H);
    expect(run(go, { do: 'erase', id: DECK }).P[i].up).toBe(undefined);
    // the deck stays one for as long as something stands on it
    for (const o of [{ do: 'put', id: DECK, as: 'building' }, { do: 'floors', id: DECK, n: 0 }]) expect(run(go, o).P).toEqual(run(go).P);
    expect(run(go, { do: 'split', id: i, n: 2 }).P.at(-1).up).toBe(PLAIN.P[DECK].H);
  });

  it('opens the lot of what was erased, so something else can go there', () => {
    const r = run({ do: 'erase', id: DECK }),
      k = PLAIN.P[DECK].on[0];
    expect(area(r.P[lot(k)].free)).toBeGreaterThan(0.9 * area(PLAIN.P[DECK].foot));
    const b = run({ do: 'erase', id: DECK }, drop('building', lot(k)));
    expect(area(ground(b.P[b.made[0]]))).toBeGreaterThan(0.9 * area(PLAIN.P[DECK].foot));
  });

  it('stretches a straight box and keeps it one', () => {
    const odd = lots(PLAIN.P).filter((c) => c.build && area(c.foot) > 3000 && !isBox(c.foot)).slice(0, 8);
    for (const c of odd)
      for (const side of ['east', 'west', 'north', 'south']) {
        const put = { ...drop('building', c.id), fit: 'box' },
          was = run(EMPTY, put).P[n],
          b = run(EMPTY, put, { do: 'pull', id: n, side, by: 60 }).P[n];
        expect(ground(b)[0][0]).toHaveLength(4);
        expect(area(ground(b))).toBeGreaterThanOrEqual(area(ground(was)) - 1);
        expect(area(ground(run(EMPTY, put, { do: 'pull', id: n, side, by: -10 }).P[n]))).toBeLessThan(area(ground(was)));
      }
  });

  it('never stretches over a street or another building', () => {
    for (const side of ['east', 'west', 'north', 'south']) {
      const r = run({ do: 'pull', id: GROCERY, side, by: 500 });
      expect(overlap(ground(r.P[GROCERY]), on(r.P).filter((b) => b.id !== GROCERY).flatMap(ground))).toBeLessThan(80);
      expect(overlap(ground(r.P[GROCERY]), land(r.P))).toBeGreaterThan(0.98 * area(ground(r.P[GROCERY])));
    }
  });

  it('clears the board and brings the design back', () => {
    expect(on(run(EMPTY).P)).toEqual([]);
    expect(run(EMPTY, drop('deck', T5), { do: 'blender' }).P.slice(0, n)).toEqual(PLAIN.P);
    expect(on(run(EMPTY, drop('deck', T5), { do: 'blender' }).P)).toHaveLength(drawn.length);
  });

  it('leaves the state it started from as it was', () => {
    const S = state(),
      before = JSON.stringify(S.things);
    state({ do: 'move', id: 3, by: [5, 5] }, { do: 'split', id: 3, n: 3 }, { do: 'zone', ids: [lot(3)], to: 'T5' }, EMPTY, { do: 'fill' });
    expect(JSON.stringify(S.things)).toBe(before);
  });
});

describe('the style of a building', () => {
  const S0 = open(),
    P0 = opened().P,
    B = on(P0).find((b) => !b.deck && !b.lot && b.fill !== undefined && b.zone === 'T5' && neighbors(S0, b.id).some((i) => !P0[i].cell && !P0[i].deck)),
    style = (to, at = B.id) => ({ do: 'style', id: at, to });

  it('is put on the building, and Common takes it off again', () => {
    expect(P0[B.id]).not.toHaveProperty('style');
    expect(opened(style('office')).P[B.id].style).toBe('office');
    expect(opened(style('office'), style('common')).P[B.id]).not.toHaveProperty('style');
  });

  it('changes nothing when it is the same, unknown, or not for a building', () => {
    const S = open(style('office'));
    expect(step(S, style('office'))).toBe(S);
    for (const o of [style('common'), style('castle'), style('toString'), style('office', on(P0).find((b) => b.deck).id), style('office', B.fill)]) expect(step(S0, o)).toBe(S0);
  });

  it('keeps the block going along with its lot', () => {
    const { P } = opened(style('townhouses'), { do: 'zone', ids: [B.fill], to: 'T4' });
    expect(P[B.id]).toMatchObject({ style: 'townhouses', zone: 'T4', fill: B.fill });
    expect(P[B.id].floors).not.toBe(B.floors);
  });

  it('goes with every part of a cut, and a merge keeps the first one', () => {
    const cut = opened(style('townhouses'), { do: 'split', id: B.id, n: 2 });
    expect(cut.made).toHaveLength(2);
    for (const i of cut.made) expect(cut.P[i].style).toBe('townhouses');
    const other = neighbors(S0, B.id).find((i) => !P0[i].cell && !P0[i].deck);
    expect(opened(style('office'), { do: 'merge', ids: [B.id, other] }).P[B.id].style).toBe('office');
    expect(opened(style('office'), { do: 'merge', ids: [other, B.id] }).P[other]).not.toHaveProperty('style');
  });

  it('comes back when parking turns into the building again', () => {
    const as = (to) => ({ do: 'put', id: B.id, as: to });
    expect(opened(style('apartments'), as('deck'), as('building')).P[B.id].style).toBe('apartments');
  });
});

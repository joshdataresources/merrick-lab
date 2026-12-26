import { describe, expect, it } from 'vitest';
import { envelopeOf, neighbors, show, step } from '../../src/layout/board.js';
import { groundOf } from '../../src/layout/edits.js';
import { floorsOf, wallsIn } from '../../src/layout/form.js';
import { MOST_PARKING } from '../../src/rules/zones.js';
import { homesIn, mainNow, stackFits, stackOf, usesIn, wholeUses } from '../../src/layout/uses.js';
import { frontKind, styleOf, STYLES, useOf } from '../../src/look/facade.js';
import { bounds } from '../../src/layout/shape.js';
import { area, board, on, open, solid, written } from './helpers.js';

const S = open(),
  { P } = show(S),
  { ground: G, upper: U, level: L, perSpace } = board.usual,
  plainOnes = (zone) => on(P).filter((b) => !b.deck && !b.lot && b.zone === zone && area(groundOf(b)) > 3500),
  t4 = plainOnes('T4')[0], // four floors
  id = t4.id,
  after = (...ops) => ops.reduce(step, S),
  at = (T, i = id) => show(T).P[i],
  uses = (T, i = id) => floorsOf(at(T, i)).map((f) => useOf(at(T, i), f)),
  /** Only what was picked, or set with the card. */
  set = (T, i = id) => floorsOf(at(T, i)).map((f) => f.use),
  heights = (T, i = id) => floorsOf(at(T, i)).map((f) => +(f.y1 - f.y0).toFixed(2)),
  use = (from, to, u, i = id) => ({ do: 'use', id: i, from, to, use: u }),
  stack = (parking, shops = true, i = id) => ({ do: 'stack', id: i, shops, parking }),
  style = (to, i = id) => ({ do: 'style', id: i, to }),
  /** Each floor stands on the one under it, and the top one ends at the height of the building. */
  whole = (T, i = id) => {
    const b = at(T, i),
      f = floorsOf(b);
    f.forEach((l, k) => expect(l.y0).toBeCloseTo(k ? f[k - 1].y1 : 0, 6));
    expect(f[f.length - 1].y1).toBeCloseTo(b.H, 6);
    expect(f).toHaveLength(b.floors);
    expect(solid(b)).toBe(true);
  };

describe('a building without uses of its own', () => {
  it('has the ones that came with its style on a board from before the two were apart', () => {
    expect(uses(S)).toEqual(['shops', 'homes', 'homes', 'homes']);
    expect(uses(after(style('townhouses')))).toEqual(['shops', 'homes', 'homes', 'homes']);
    expect(uses(after(style('office')))).toEqual(['shops', 'offices', 'offices', 'offices']);
    expect(uses(after(style('apartments')))).toEqual(['homes', 'homes', 'homes', 'homes']);
    expect(uses(after(style('office'), style('common')))).toEqual(['shops', 'homes', 'homes', 'homes']);
  });

  it('is the rule for every building on the board, and what is drawn on the street', () => {
    const list = on(P).filter((b) => !b.deck && !b.lot);
    expect(list.length).toBeGreaterThan(100);
    for (const b of list) {
      expect(floorsOf(b).every((l) => l.use === undefined)).toBe(true);
      expect(useOf(b, floorsOf(b)[0])).toBe(frontKind(b, floorsOf(b)[0]) === 'shops' ? 'shops' : STYLES[styleOf(b)].use);
      expect(stackOf(b)).toEqual({ shops: true, parking: 0 });
    }
  });

  it('has no shops on the roof of a deck, or behind the windows of a type without them', () => {
    const [ground] = floorsOf(t4);
    expect(useOf({ ...t4, up: 24 }, ground)).toBe('homes');
    expect(uses(after({ do: 'face', id, from: 0, to: 0, style: 'apartments' }))).toEqual(['homes', 'homes', 'homes', 'homes']);
    // the windows of one floor do not say what it is for
    expect(uses(after({ do: 'face', id, from: 2, to: 2, style: 'office' }))).toEqual(['shops', 'homes', 'homes', 'homes']);
  });
});

describe('a use for a floor', () => {
  it('is set on the floors that are picked and on no other, and can be taken away', () => {
    expect(set(S)).toEqual([undefined, undefined, undefined, undefined]);
    const T = after(use(0, 0, 'homes'), use(2, 3, 'offices'));
    expect(set(T)).toEqual(['homes', undefined, 'offices', 'offices']);
    expect(uses(T)).toEqual(['homes', 'homes', 'offices', 'offices']);
    expect(set(step(T, use(0, 3, null)))).toEqual([undefined, undefined, undefined, undefined]);
    whole(T);
  });

  it('stays when the type changes, and the other floors go with the type', () => {
    const T = after(use(3, 3, 'homes'), use(2, 2, 'offices'), style('office'));
    expect(uses(T)).toEqual(['shops', 'offices', 'offices', 'homes']);
    expect(uses(step(T, style('common')))).toEqual(['shops', 'homes', 'offices', 'homes']);
  });

  it('is parking on two floors at most', () => {
    expect(MOST_PARKING).toBe(2);
    const T = after(use(1, 2, 'parking'));
    expect(uses(T)).toEqual(['shops', 'parking', 'parking', 'homes']);
    for (const c of [use(0, 0, 'parking'), use(3, 3, 'parking'), use(0, 3, 'parking')]) expect(step(T, c)).toBe(T);
    expect(step(S, use(0, 2, 'parking'))).toBe(S);
    // one of them can go somewhere else
    expect(uses([use(1, 1, null), use(3, 3, 'parking')].reduce(step, T))).toEqual(['shops', 'homes', 'parking', 'parking']);
  });

  it('does nothing when it is that already, is not a use, or is for a deck', () => {
    const T = after(use(1, 1, 'homes')),
      deck = on(P).find((b) => b.deck);
    expect(step(T, use(1, 1, 'homes'))).toBe(T);
    expect(step(S, use(0, 3, null))).toBe(S);
    for (const bad of [use(0, 0, 'castle'), use(0, 0, 'constructor'), use(0, 0, 'main'), use(2, 1, 'homes'), use(-1, 1, 'homes'), { do: 'use', id }, use(0, 0, 'homes', deck.id), stack(1, true, deck.id)]) expect(step(S, bad), JSON.stringify(bad)).toBe(S);
  });

  it('gives a parking floor the height of a deck level, and moves everything above with it', () => {
    const T = after(use(1, 1, 'parking'));
    expect(heights(S)).toEqual([G, U, U, U]);
    expect(heights(T)).toEqual([G, L, U, U]);
    expect(at(T).H).toBeCloseTo(t4.H - U + L, 6);
    whole(T);
    // on the ground too
    expect(heights(after(use(0, 0, 'parking')))).toEqual([L, U, U, U]);
    expect(heights(after(use(0, 1, 'parking')))).toEqual([L, L, U, U]);
    // the other uses keep the heights
    expect(heights(after(use(0, 1, 'shops'), use(2, 2, 'offices'), use(3, 3, 'homes')))).toEqual([G, U, U, U]);
  });

  it('gives a floor its height back when it is no parking any more', () => {
    for (const u of [null, 'homes', 'shops']) {
      const T = after(use(0, 1, 'parking'), use(0, 1, u));
      expect(heights(T)).toEqual([G, U, U, U]);
      expect(at(T).H).toBeCloseTo(t4.H, 6);
    }
  });

  it('keeps the floors that were stepped back as they are', () => {
    const wall = wallsIn(floorsOf(t4)[3].polys).sort((p, q) => q.len - p.len)[0].wall,
      T = after({ do: 'wall', id, from: 3, to: 3, wall, by: -10 }),
      V = step(T, use(1, 1, 'parking')),
      sizes = (X) => floorsOf(at(X)).map((f) => Math.round(area(f.polys)));
    expect(sizes(V)).toEqual(sizes(T));
    whole(V);
  });
});

describe('the uses of a building stay', () => {
  const T = after(stack(1));

  it('when it is moved, pushed in, or cut', () => {
    const w = step(T, { do: 'pull', id, side: 'north', by: -8 });
    expect(w).not.toBe(T);
    expect(uses(w)).toEqual(['shops', 'parking', 'homes', 'homes']);
    const c = step(T, { do: 'split', id, n: 2 });
    expect(c.made).toHaveLength(2);
    for (const i of c.made) (expect(uses(c, i)).toEqual(['shops', 'parking', 'homes', 'homes']), whole(c, i));
    const m = step(w, { do: 'move', id, by: [0, 2] });
    expect(m).not.toBe(w);
    expect(uses(m)).toEqual(['shops', 'parking', 'homes', 'homes']);
  });

  it('when a floor is added, which copies the use of the floor it copies, and taken out', () => {
    const more = step(T, { do: 'more', id });
    expect(uses(more)).toEqual(['shops', 'parking', 'homes', 'homes', 'homes']);
    whole(more);
    expect(uses(step(more, { do: 'less', id }))).toEqual(['shops', 'parking', 'homes', 'homes']);
    // what is copied keeps its height, also when it is a parking floor
    const top = after(use(3, 3, 'parking'), { do: 'more', id });
    expect([uses(top), heights(top)]).toEqual([['shops', 'homes', 'homes', 'parking', 'parking'], [G, U, U, L, L]]);
    whole(top);
    // but there is no third one, so that floor goes with the type
    const third = step(top, { do: 'more', id });
    expect([uses(third), heights(third)]).toEqual([['shops', 'homes', 'homes', 'parking', 'parking', 'homes'], [G, U, U, L, L, U]]);
    whole(third);
    expect(uses(step(third, { do: 'less', id }))).toEqual(uses(top));
    // and one over parking on the ground, where there is no upper floor to copy
    const free = { do: 'hold', on: false },
      one = after(free, { do: 'floors', id, n: 1 }, use(0, 0, 'parking'), { do: 'floors', id, n: 3 });
    expect([uses(one), heights(one)]).toEqual([['parking', 'parking', 'homes'], [L, L, U]]);
    // which gets the usual height of an upper floor when it is no parking
    expect(heights(step(one, use(0, 2, 'homes')))).toEqual([G, U, U]);
  });

  it('when it fills its lot, becomes a straight box or gets straight floors', () => {
    const wall = wallsIn(floorsOf(at(T))[3].polys).sort((p, q) => q.len - p.len)[0].wall,
      stepped = step(T, { do: 'wall', id, from: 3, to: 3, wall, by: -10 });
    for (const c of [{ do: 'shape', id, fit: 'box' }, { do: 'plain', id }]) {
      const V = step(stepped, c);
      expect(V, c.do).not.toBe(stepped);
      expect([uses(V), heights(V)]).toEqual([['shops', 'parking', 'homes', 'homes'], [G, L, U, U]]);
      whole(V);
    }
    // uses alone are not a reason for straight floors
    expect(step(T, { do: 'plain', id })).toBe(T);
  });

  it('when it is parking for a while', () => {
    const deck = step(T, { do: 'put', id, as: 'deck' });
    expect(uses(step(deck, { do: 'put', id, as: 'building' }))).toEqual(['shops', 'parking', 'homes', 'homes']);
    // also when the parking changed in between
    const V = [{ do: 'more', id }, { do: 'put', id, as: 'building' }].reduce(step, deck);
    expect([uses(V), heights(V)]).toEqual([['shops', 'parking', 'homes', 'homes'], [G, L, U, U]]);
    whole(V);
  });

  it('when its type or its windows change', () => {
    const V = [{ do: 'style', id, to: 'office' }, { do: 'face', id, from: 0, to: 3, style: 'townhouses' }].reduce(step, T);
    expect(uses(V)).toEqual(['shops', 'parking', 'offices', 'offices']);
  });
});

// the user, 2026-12-25: a style is picked apart from the use, and changing one does not change the other
describe('the style and the use of a building', () => {
  const look = (to, i = id) => ({ do: 'style', id: i, to, keep: true }),
    main = (to, i = id) => ({ do: 'main', id: i, to }),
    face = (from, to, s) => ({ do: 'face', id, from, to, style: s, keep: true }),
    kind = (T, i = id) => mainNow(show(T).P[i]),
    ALL = Object.keys(STYLES);

  it('do not change each other', () => {
    const homes = ['shops', 'homes', 'homes', 'homes'],
      offices = ['shops', 'offices', 'offices', 'offices'];
    for (const [i, s] of ALL.entries()) {
      const T = after(...(s === 'common' ? [] : [look(s)]));
      expect([uses(T), kind(T)], s).toEqual([homes, 'homes']);
      const U = step(T, main('offices'));
      expect([uses(U), kind(U), styleOf(show(U).P[id])], s).toEqual([offices, 'offices', s]);
      expect(written(show(U).P), s).toEqual(written(show(T).P));
      for (const next of [1, 3].map((k) => ALL[(i + k) % ALL.length])) expect(uses(step(U, look(next))), `${s}, then ${next}`).toEqual(offices);
      expect(uses(step(U, main('homes'))), s).toEqual(homes);
    }
  });

  it('do nothing twice, for parking, or for a name there is not', () => {
    for (const bad of [main('homes'), main('shops'), main('parking'), main('constructor'), main(undefined), main('offices', 99999), look('common'), look('castle')]) expect(step(S, bad), JSON.stringify(bad)).toBe(S);
    const deck = on(P).find((b) => b.deck).id;
    expect(step(S, main('offices', deck))).toBe(S);
    const T = after(main('offices'));
    expect(step(T, main('offices'))).toBe(T);
  });

  it('keep what was picked on the ground floor and for parking', () => {
    const T = after(stack(2, true), look('apartments'));
    expect(uses(T)).toEqual(['shops', 'parking', 'parking', 'homes']);
    expect(uses(step(T, main('offices')))).toEqual(['shops', 'parking', 'parking', 'offices']);
    const none = after(stack(0, false), look('office'));
    expect(uses(none)).toEqual(['homes', 'homes', 'homes', 'homes']);
    expect(uses([main('offices'), look('townhouses')].reduce(step, none))).toEqual(['offices', 'offices', 'offices', 'offices']);
    // and Shops still puts them there, and takes them away
    expect(uses([stack(0, true), stack(0, false)].reduce(step, none))).toEqual(['homes', 'homes', 'homes', 'homes']);
  });

  it('stay when only the windows of some floors change', () => {
    for (const s of ALL) for (const [a, b] of [[0, 0], [1, 2], [0, 3]]) expect(uses(after(face(a, b, s))), `${s} ${a} ${b}`).toEqual(['shops', 'homes', 'homes', 'homes']);
  });

  it('is mixed where some floors have a use of their own, and a pick gives all of them the same', () => {
    const T = after(use(2, 2, 'offices'));
    expect(kind(T)).toBe('mixed');
    for (const to of ['homes', 'offices']) expect(uses(step(T, main(to))), to).toEqual(['shops', to, to, to]);
    // the ground floor too when it has no shops, and not the shops or the parking higher up
    const V = after(use(0, 0, 'homes'), use(1, 1, 'shops'), use(2, 2, 'parking'), main('offices'));
    expect(uses(V)).toEqual(['offices', 'shops', 'parking', 'offices']);
    expect(heights(V)).toEqual([G, U, L, U]);
  });

  it('are still there after floors are added and taken out, a cut, a merge, and parking in between', () => {
    const ops = [look('stucco'), main('offices')],
      T = after({ do: 'hold', on: false }, ...ops),
      has = (V, i = id) => [styleOf(show(V).P[i]), kind(V, i)];
    for (const more of [[{ do: 'more', id }], [{ do: 'less', id }], [{ do: 'more', id }, { do: 'less', id }], [{ do: 'less', id }, { do: 'more', id }], [{ do: 'put', id, as: 'deck' }, { do: 'put', id, as: 'building' }]]) expect(has(more.reduce(step, T)), JSON.stringify(more)).toEqual(['stucco', 'offices']);
    // also when they were picked after the floor was added
    expect(has([{ do: 'more', id }, ...ops, { do: 'less', id }].reduce(step, S))).toEqual(['stucco', 'offices']);
    const C = step(T, { do: 'split', id, n: 2 });
    for (const i of C.made) expect(has(C, i)).toEqual(['stucco', 'offices']);
    expect(has(step(C, { do: 'merge', ids: C.made }), C.made[0])).toEqual(['stucco', 'offices']);
  });

  it('leave a plain block with its lot, and stay when that is drawn again', () => {
    const b = plainOnes('T5')[0],
      T = after(look('modern', b.id), main('offices', b.id), { do: 'zone', ids: [b.cells[0]], to: 'T4' }),
      c = show(T).P[b.id];
    expect(b.cells).toHaveLength(1);
    expect([c.zone, c.floors, styleOf(c), kind(T, b.id)]).toEqual(['T4', 4, 'modern', 'offices']);
    expect(uses(T, b.id)).toEqual(['shops', 'offices', 'offices', 'offices']);
  });

  it('come with a style on an old board, as they did', () => {
    const old = after({ do: 'style', id, to: 'office' });
    expect([uses(old), kind(old)]).toEqual([['shops', 'offices', 'offices', 'offices'], 'offices']);
    expect(show(old).P[id].main).toBe(undefined);
    // the next pick changes only what was picked
    expect(uses(step(old, look('apartments')))).toEqual(['shops', 'offices', 'offices', 'offices']);
    const flats = after({ do: 'style', id, to: 'apartments' });
    expect(uses(step(flats, look('common')))).toEqual(['homes', 'homes', 'homes', 'homes']);
  });
});

describe('two buildings that become one', () => {
  const [a, b] = plainOnes('T4').flatMap((x) => neighbors(S, x.id).filter((i) => !P[i].cell && !P[i].deck && P[i].floors === x.floors).slice(0, 1).map((i) => [x.id, i]))[0],
    merge = { do: 'merge', ids: [a, b] };

  it('have the uses of the first one, and where it has none, those of the other', () => {
    const T = after(use(0, 0, 'shops', a), use(1, 1, 'offices', a), use(0, 1, 'homes', b), use(2, 2, 'parking', b), merge);
    expect([set(T, a), heights(T, a)]).toEqual([['shops', 'offices', 'parking', undefined], [G, U, L, U]]);
    whole(T, a);
    // that parking floor gets its height back too
    expect(heights(step(T, use(2, 2, null, a)), a)).toEqual([G, U, U, U]);
  });

  it('have two parking floors at most', () => {
    const T = after(use(0, 1, 'parking', a), use(2, 3, 'parking', b), merge);
    expect([uses(T, a), heights(T, a)]).toEqual([['parking', 'parking', 'homes', 'homes'], [L, L, U, U]]);
    whole(T, a);
  });

  it('keep the heights of the first one', () => {
    const T = after(stack(1, true, a), merge);
    expect([uses(T, a), heights(T, a)]).toEqual([['shops', 'parking', 'homes', 'homes'], [G, L, U, U]]);
    whole(T, a);
  });
});

describe('shops and parking from the ground up', () => {
  it('is one change: shops or not, up to two levels of parking, and the rest as the type says', () => {
    expect(uses(after(stack(1)))).toEqual(['shops', 'parking', 'homes', 'homes']);
    expect(uses(after(stack(2)))).toEqual(['shops', 'parking', 'parking', 'homes']);
    expect(uses(after(stack(2), stack(1)))).toEqual(['shops', 'parking', 'homes', 'homes']);
    expect(heights(after(stack(2), stack(1)))).toEqual([G, L, U, U]);
    expect(uses(after(stack(2), stack(0)))).toEqual(['shops', 'homes', 'homes', 'homes']);
    whole(after(stack(2)));
  });

  it('has parking on the ground without shops, and with neither it is homes or offices all through', () => {
    expect([uses(after(stack(1, false))), heights(after(stack(1, false)))]).toEqual([['parking', 'homes', 'homes', 'homes'], [L, U, U, U]]);
    expect(uses(after(stack(2, false)))).toEqual(['parking', 'parking', 'homes', 'homes']);
    // shops push the parking up, and give it back
    expect(uses(after(stack(2, false), stack(2)))).toEqual(['shops', 'parking', 'parking', 'homes']);
    expect(uses(after(stack(2), stack(2, false)))).toEqual(['parking', 'parking', 'homes', 'homes']);
    const none = after(stack(0, false));
    expect([uses(none), heights(none)]).toEqual([['homes', 'homes', 'homes', 'homes'], [G, U, U, U]]);
    expect(frontKind(at(none), floorsOf(at(none))[0])).toBe('windows');
    expect(uses(after(stack(1, false), stack(0, false)))).toEqual(['homes', 'homes', 'homes', 'homes']);
    // and it goes with the type, on the ground too
    expect(uses(step(none, style('office')))).toEqual(['offices', 'offices', 'offices', 'offices']);
    expect(uses(step(after(stack(1)), style('office')))).toEqual(['shops', 'parking', 'offices', 'offices']);
    // a type without shops can get them, and keeps them
    expect(uses(after(style('apartments'), stack(0)))).toEqual(['shops', 'homes', 'homes', 'homes']);
    expect(uses(after(stack(1), style('apartments')))).toEqual(['shops', 'parking', 'homes', 'homes']);
  });

  it('leaves the uses that were picked for the floors above', () => {
    const T = after(use(3, 3, 'offices'), use(2, 2, 'shops'));
    expect(uses(step(T, stack(1)))).toEqual(['shops', 'parking', 'shops', 'offices']);
    expect(uses([stack(2), stack(0)].reduce(step, T))).toEqual(['shops', 'homes', 'homes', 'offices']);
    expect(uses([use(0, 0, 'offices'), stack(0), stack(0, false)].reduce(step, S))).toEqual(['homes', 'homes', 'homes', 'homes']);
  });

  it('keeps the number of floors, the outlines, the windows and the balconies', () => {
    const T = after({ do: 'face', id, from: 2, to: 2, style: 'office' }, { do: 'balcony', id, from: 3, to: 3, n: 2 }, stack(1)),
      f = floorsOf(at(T));
    expect(at(T).floors).toBe(4);
    expect([f[2].face, f[3].balcony]).toEqual(['office', 2]);
    expect(f.map((l) => area(l.polys))).toEqual(floorsOf(t4).map((l) => area(l.polys)));
  });

  it('leaves a floor over the parking', () => {
    expect([[true, 2], [false, 2], [true, 3]].map(([shops, parking]) => stackFits(t4, { shops, parking }))).toEqual([true, true, false]);
    for (const c of [stack(3), stack(-1), stack(1.5), stack(null), stack('1'), stack(1, null), { do: 'stack', id }, { do: 'stack', id, parking: 1 }]) expect(step(S, c), JSON.stringify(c)).toBe(S);
    const t3 = plainOnes('T3')[0];
    expect([t3.floors, uses(after(stack(1, true, t3.id)), t3.id)]).toEqual([3, ['shops', 'parking', 'homes']]);
    expect([stackFits(t3, { shops: true, parking: 2 }), stackFits(t3, { shops: false, parking: 2 })]).toEqual([false, true]);
    // one floor can be shops, or not
    const one = after({ do: 'hold', on: false }, { do: 'floors', id, n: 1 });
    expect(uses(step(one, stack(0, false)))).toEqual(['homes']);
    expect(step(one, stack(1, false))).toBe(one);
  });

  it('is read from the floors, whichever way they were set', () => {
    for (const [n, shops] of [[0, true], [1, true], [2, true], [0, false], [1, false], [2, false]]) expect(stackOf(at(after(stack(n, shops))))).toEqual({ shops, parking: n });
    expect(stackOf(at(after(use(0, 0, 'offices'), use(3, 3, 'parking'))))).toEqual({ shops: false, parking: 1 });
    expect(stackOf(at(after(style('apartments'))))).toEqual({ shops: false, parking: 0 });
    expect(stackOf(on(P).find((b) => b.deck))).toBe(null);
    // a floor more is a floor more of homes
    expect(stackOf(at(after(stack(1), { do: 'more', id })))).toEqual({ shops: true, parking: 1 });
  });
});

describe('the floors of the zone', () => {
  it('count parking floors like any other', () => {
    const T = after(stack(2), { do: 'more', id }, { do: 'more', id });
    expect(at(T).floors).toBe(6);
    expect(step(T, { do: 'more', id })).toBe(T); // T4 has 6 at most
    const e = envelopeOf(after(stack(1)), id);
    expect([e.least, e.most]).toEqual([4, 6]);
    expect(e.H).toBeCloseTo(G + L + 4 * U, 6);
  });
});

describe('what a building adds up to', () => {
  const T = after(stack(1)),
    b = at(T),
    u = usesIn([b], perSpace),
    each = area(groundOf(b));

  it('is the floor area of each use, and together the floor area of the building', () => {
    expect(u.area.shops).toBeCloseTo(each, 0);
    expect(u.area.parking).toBeCloseTo(each, 0);
    expect(u.area.homes).toBeCloseTo(2 * each, 0);
    expect(u.area.offices).toBe(0);
    expect(u.total).toBeCloseTo(floorsOf(b).reduce((s, l) => s + area(l.polys), 0), 6);
    expect(Object.values(u.area).reduce((s, v) => s + v, 0)).toBeCloseTo(u.total, 6);
  });

  it('counts every floor of a building that was never touched', () => {
    const c = usesIn([t4], perSpace);
    expect(Object.keys(c.area)).toEqual(['shops', 'homes', 'offices', 'parking']);
    expect([c.area.shops, c.area.homes, c.area.offices, c.area.parking].map((v) => Math.round(v / each))).toEqual([1, 3, 0, 0]);
    expect(c.total).toBeCloseTo(4 * each, 0);
  });

  it('adds up over the whole board too, without the parking decks', () => {
    const all = usesIn(on(show(T).P), perSpace),
      floors = on(show(T).P).filter((x) => !x.deck && !x.lot).flatMap(floorsOf).reduce((s, l) => s + area(l.polys), 0);
    expect(all.total).toBeCloseTo(floors, 3);
    expect(Object.values(all.area).reduce((s, v) => s + v, 0)).toBeCloseTo(all.total, 3);
    expect(all.area.shops).toBeCloseTo(on(show(T).P).filter((x) => !x.deck && !x.lot).reduce((s, x) => s + area(floorsOf(x)[0].polys), 0), 0);
    expect(all.area.parking).toBeCloseTo(each, 0);
  });

  it('gives a rough number of parking spaces at the usual rate', () => {
    expect(u.spaces).toEqual({ n: u.area.parking / perSpace, about: true });
    expect(usesIn([at(S)], perSpace).spaces).toBe(undefined);
  });

  it('has a number of homes only with an average size, in whole homes for each building', () => {
    expect(homesIn([b], null)).toBe(undefined);
    expect(homesIn([b], 1000)).toBe(Math.floor((2 * each) / 1000));
    // half a home in one building and half a home in another are no home
    expect(homesIn([b, b], 4 * each * 0.75)).toBe(0);
    expect(homesIn([at(after(style('office')))], 1000)).toBe(0);
  });
});

describe('the numbers that are written', () => {
  const sum = (o) => Object.values(o).reduce((a, v) => a + v, 0);

  it('are whole, and the floor area is what they add up to', () => {
    expect(wholeUses({ shops: 10.4, homes: 20.4, offices: 3.6, parking: 5.4 })).toEqual({ area: { shops: 10, homes: 20, offices: 4, parking: 5 }, total: 39 });
  });

  it('add up for every building, and are within a few feet of what is modeled', () => {
    for (const b of on(P).filter((x) => stackFits(x, { shops: true, parking: 1 }))) {
      const T = after(stack(1, true, b.id)),
        card = usesIn([at(T, b.id)], perSpace),
        all = usesIn(on(show(T).P), perSpace),
        board = wholeUses(all.area);
      expect(board.area.parking).toBe(wholeUses(card.area).area.parking);
      expect(sum(wholeUses(card.area).area)).toBe(wholeUses(card.area).total);
      expect(sum(board.area)).toBe(board.total);
      expect(Math.abs(board.total - all.total)).toBeLessThan(3);
    }
  });
});

describe('the average size of a home', () => {
  const size = (n) => ({ do: 'homeSize', n });
  it('is blank until a number is typed, and belongs to the board', () => {
    expect(show(S).homeSize).toBe(null);
    const T = after(size(950));
    expect(show(T).homeSize).toBe(950);
    expect(step(T, size(950))).toBe(T);
    expect(show(step(T, size(null))).homeSize).toBe(null);
    expect(step(S, size(null))).toBe(S);
    for (const n of [0, -5, NaN, '900', Infinity, undefined]) expect(step(S, size(n)), `${n}`).toBe(S);
    // nothing on the board moves with it
    expect(T.things).toBe(S.things);
    // and it stays when the board is emptied and filled
    expect(show([{ do: 'empty' }, { do: 'fill' }].reduce(step, T)).homeSize).toBe(950);
  });
});

describe('the ground a building stands on', () => {
  it('does not move with any use', () => {
    const T = after(stack(1));
    expect(bounds(groundOf(at(T)))).toEqual(bounds(groundOf(t4)));
  });
});

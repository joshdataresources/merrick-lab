import { describe, expect, it } from 'vitest';
import { floorsAllowed, show, step } from '../../src/layout/board.js';
import { overlap, polyArea } from '../../src/layout/clip.js';
import { groundOf, housesGone, inside, staysGone } from '../../src/layout/edits.js';
import { PATH, pathsIn } from '../../src/layout/garden.js';
import { limitsIn, planRules, startIn } from '../../src/rules/zones.js';
import { area, board, data, ground, lotAt, lots, on, open } from './helpers.js';

const HOUSE = [-690, 700], // a T3 lot, with a plain block and a house today
  BIG = [400, 600], // T5 and commercial
  SINGLE = [-1150, 600], // a T2 lot
  P0 = show(open()).P,
  id = lotAt(P0, HOUSE).id,
  blockOn = (P, i) => on(P).find((b) => b.cells.includes(i)),
  boxes = Array.from({ length: data.houses.length / 15 }, (_, h) => data.houses.slice(h * 15, h * 15 + 4).map((v) => v / 10));

describe('a lot that becomes a park', () => {
  const S = step(open(), { do: 'makePark', ids: [id] }),
    { P, made } = show(S);

  it('is green, with nothing on it, and is what was made', () => {
    expect(blockOn(P0, id)).toBeTruthy();
    expect(P[id]).toMatchObject({ zone: 'park', build: false });
    expect(blockOn(P, id)).toBeUndefined();
    expect(made).toEqual([id]);
    expect(step(S, { do: 'makePark', ids: [id] })).toBe(S);
  });

  it('takes the houses that stand there today along, which painting the zone does not', () => {
    const at = P0.find((c) => c.cell && c.zone === 'T3' && c.houses.length && !c.stays.length),
      green = show(step(step(open(), { do: 'empty' }), { do: 'makePark', ids: [at.id] })).P,
      painted = show(step(step(open(), { do: 'empty' }), { do: 'zone', ids: [at.id], to: 'park' })).P;
    expect([...housesGone(green, boxes)]).toEqual(expect.arrayContaining(at.houses));
    expect([...housesGone(painted, boxes)]).not.toEqual(expect.arrayContaining(at.houses));
  });

  it('takes a bigger building that stands there today along, and brings it back with its zone', () => {
    const at = P0.find((c) => c.cell && c.zone !== 'T2' && !c.kept && c.stays.some((i) => !board.stays[i].park && overlap(board.stays[i].ground, c.foot) > 0.5 * area(board.stays[i].ground))),
      stay = at.stays.find((i) => !board.stays[i].park),
      T = step(step(open(), { do: 'empty' }), { do: 'makePark', ids: [at.id] });
    expect(staysGone(show(T).P, board.stays).has(stay)).toBe(true);
    expect(staysGone(show(step(T, { do: 'zone', ids: [at.id], to: at.zone })).P, board.stays).has(stay)).toBe(false);
  });

  it('leaves the part of a building that is on the lot beside it', () => {
    const next = lots(P0).find((c) => c.id !== id && c.zone === 'T3' && show(step(open(), { do: 'merge', ids: [blockOn(P0, id).id, blockOn(P0, c.id)?.id] })).made.length),
      a = blockOn(P0, id).id,
      M = step(open(), { do: 'merge', ids: [a, blockOn(P0, next.id).id] }),
      Q = show(step(M, { do: 'makePark', ids: [id] })).P;
    expect(overlap(groundOf(Q[a]), Q[id].foot)).toBeLessThan(1);
    expect(area(ground(Q[a]))).toBeGreaterThan(0.8 * area(next.foot));
  });

  it('gets its zone and its plain block back when the park ends, or when something is put on it', () => {
    const back = show(step(S, { do: 'endPark', id })).P;
    expect(back[id].zone).toBe('T3');
    expect(blockOn(back, id)).toMatchObject({ floors: blockOn(P0, id).floors, deck: false });
    const house = show(step(S, { do: 'put', id, as: 'building', fit: 'lot' }));
    expect(house.P[id].zone).toBe('T3');
    expect(house.P[house.made[0]].cell).toBeFalsy();
    expect(house.P[house.made[0]].deck).toBe(false);
    const deck = show(step(S, { do: 'put', id, as: 'deck', fit: 'lot' }));
    expect(deck.P[deck.made[0]].deck).toBe(true);
    expect(on(deck.P).filter((b) => b.cells.includes(id))).toHaveLength(1);
  });

  it('is not made from a house lot, the main park or the school fields', () => {
    for (const c of [lotAt(P0, SINGLE), lots(P0).find((c) => c.main)]) expect(step(open(), { do: 'makePark', ids: [c.id] })).toEqual(open());
    // and a park of the plan has no zone to go back to
    const drawn = lots(P0).find((c) => c.zone === 'park' && !c.main);
    expect(step(open(), { do: 'endPark', id: drawn.id })).toEqual(open());
  });
});

describe('a park that is erased', () => {
  const S = step(open(), { do: 'makePark', ids: [id], kind: 'plaza' }),
    gone = step(S, { do: 'clearPark', id }),
    P = show(gone).P;

  it('is an open lot in the zone it had before, with nothing on it', () => {
    expect(P[id]).toMatchObject({ zone: 'T3', build: true });
    expect(Object.keys(P[id]).filter((k) => ['bare', 'kind', 'seed', 'paths', 'benches', 'fountain', 'gazebo'].includes(k))).toEqual([]);
    expect(blockOn(P, id)).toBeUndefined();
    expect(step(gone, { do: 'clearPark', id })).toBe(gone);
  });

  it('stays clear of what stands there today', () => {
    const at = P0.find((c) => c.cell && c.zone === 'T3' && c.houses.length && !c.stays.length),
      cleared = show(step(step(step(open(), { do: 'empty' }), { do: 'makePark', ids: [at.id] }), { do: 'clearPark', id: at.id })).P;
    expect([...housesGone(cleared, boxes)]).toEqual(expect.arrayContaining(at.houses));
  });

  it('can be built on, and can be a park again', () => {
    expect(step(gone, { do: 'drop', as: 'building', ids: [id], fit: 'lot' })).not.toBe(gone);
    const again = show(step(gone, { do: 'makePark', ids: [id] })).P[id];
    expect(again).toMatchObject({ zone: 'park', bare: true, before: 'T3' });
    expect(again.cleared).toBeUndefined();
  });

  it('is public ground when it was a park in the plan, and what was drawn in it goes too', () => {
    const plan = lots(P0).filter((c) => c.zone === 'park' && !c.main);
    expect(plan.length).toBeGreaterThan(0);
    for (const c of plan) {
      const T = show(step(open(), { do: 'clearPark', id: c.id })).P;
      expect(T[c.id].zone, `${c.id}`).toBe('public');
      expect(on(T).filter((b) => b.cells.includes(c.id))).toEqual(on(P0).filter((b) => b.cells.includes(c.id)));
      for (const i of c.stays.filter((k) => board.stays[k].park)) expect(staysGone(T, board.stays).has(i), `${c.id} drawn`).toBe(true);
    }
    // the drawn square west of the station is one of them
    expect(plan.some((c) => c.stays.some((k) => board.stays[k].park))).toBe(true);
  });

  it('is not the main park, which is cleared on its card', () => {
    const main = lots(P0).find((c) => c.main);
    expect(step(open(), { do: 'clearPark', id: main.id })).toEqual(open());
  });
});

describe('the paths in a park', () => {
  const foot = P0[lotAt(P0, BIG).id].foot,
    [x, y] = BIG;
  it('stay in the park, meet in one place, and keep off the fountain and what stands there', () => {
    const paths = pathsIn(foot, BIG, { r: 20 });
    expect(paths.length).toBeGreaterThan(0);
    expect(overlap(paths, foot)).toBeCloseTo(area(paths), -1);
    expect(paths.some((p) => inside(p, [x, y]))).toBe(false);
    expect(pathsIn(foot, BIG).some((p) => inside(p, [x, y]))).toBe(true);
    const house = [[[x + 30, y - 40], [x + 90, y - 40], [x + 90, y + 40], [x + 30, y + 40]]];
    expect(overlap(pathsIn(foot, BIG, { out: [house] }), [house])).toBeLessThan(1);
    // wide enough to walk side by side, and most of it stays green
    expect(PATH).toBeGreaterThanOrEqual(6);
    expect(area(paths)).toBeLessThan(0.3 * area(foot));
  });

  it('are kept with the park, and go with it', () => {
    const S = [{ do: 'makePark', ids: [id] }, { do: 'garden', id, paths: true }].reduce(step, open());
    expect(show(S).P[id].paths).toBe(true);
    expect(step(S, { do: 'garden', id, paths: true })).toBe(S);
    expect(show(step(S, { do: 'garden', id, paths: false })).P[id].paths).toBeUndefined();
    expect(show(step(S, { do: 'garden', id, trees: false })).P[id]).toMatchObject({ paths: true, trees: false });
  });
});

describe('labels', () => {
  const S = step(open(), { do: 'label', text: '  Food hall ', at: [100.04, 200] });
  it('stand where they were put, and change nothing else', () => {
    expect(show(S).labels).toEqual([{ id: 1, text: 'Food hall', at: [100, 200] }]);
    expect(S.things).toBe(open().things);
  });
  it('can be moved, renamed and taken away', () => {
    expect(show(step(S, { do: 'label', id: 1, at: [5, 6] })).labels).toEqual([{ id: 1, text: 'Food hall', at: [5, 6] }]);
    expect(show(step(S, { do: 'label', id: 1, text: 'Market' })).labels[0].text).toBe('Market');
    const gone = step(S, { do: 'label', id: 1, text: '' });
    expect(show(gone).labels).toEqual([]);
    // a number is never used twice
    expect(show(step(gone, { do: 'label', text: 'New', at: [1, 1] })).labels[0].id).toBe(2);
  });
  it('need a text and a place, and stay short', () => {
    for (const o of [{ text: ' ', at: [1, 1] }, { text: 'No place' }, { text: 'x', at: [1, 'a'] }, { id: 9, text: 'x', at: [1, 1] }]) expect(step(S, { do: 'label', ...o })).toBe(S);
    expect(step(S, { do: 'label', id: 1, text: 'Food hall' })).toBe(S);
    expect(show(step(open(), { do: 'label', text: 'a'.repeat(200), at: [1, 1] })).labels[0].text).toHaveLength(40);
  });
});

describe('the numbers for commercial lots and parking, which the plan leaves open', () => {
  const r = planRules();
  it('are the ones in the user’s layout, and give way to what is typed', () => {
    expect([limitsIn(r, 'commercial'), startIn(r, 'commercial')]).toEqual([{ least: 1, most: 8 }, 2]);
    expect(limitsIn(r, 'deck')).toEqual({ least: 0, most: 6 });
    expect(limitsIn(r, 'T5')).toEqual({ least: 6, most: 8 });
    expect([limitsIn(r, 'T2'), startIn(r, 'T2')]).toEqual([undefined, undefined]);
    expect(limitsIn({ ...r, deck: { least: null, most: 4, start: 2 } }, 'deck')).toEqual({ least: 0, most: 4 });
  });

  it('do not fill the commercial lots by themselves', () => {
    const shops = lots(P0).filter((c) => c.zone === 'commercial');
    expect(shops.length).toBeGreaterThan(0);
    for (const c of shops) expect(blockOn(P0, c.id)).toBeUndefined();
  });

  it('start a new building at the floors that come along with it', () => {
    const c = lots(P0).find((l) => l.zone === 'commercial' && l.free.length),
      at = (o) => show(step(open(), { do: 'drop', as: 'building', ids: [c.id], fit: 'lot', ...o }));
    expect(at({}).P[at({}).made[0]].floors).toBe(1); // as in boards from before
    expect(at({ n: 2 }).P[at({ n: 2 }).made[0]].floors).toBe(2);
    // where the zone has a rule, that one counts
    const t = show(step(step(open(), { do: 'empty' }), { do: 'drop', as: 'building', ids: [id], fit: 'lot', n: 9 }));
    expect(t.P[t.made[0]].floors).toBe(3);
  });

  it('can have a surface lot as the least parking', () => {
    const S = step(open(), { do: 'rule', zone: 'deck', set: { least: 0 } });
    expect(show(S).rules.deck).toEqual({ least: 0, most: null, start: 2 });
    expect(show(step(open(), { do: 'rule', zone: 'deck', set: { most: 1 } })).rules.deck).toEqual({ least: null, most: 1, start: 1 });
    expect(floorsAllowed({ deck: true }, 3, true)).toBe(3);
  });
});

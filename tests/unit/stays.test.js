import { describe, expect, it } from 'vitest';
import START from '../../src/data/start.json';
import { opening, show, step } from '../../src/layout/board.js';
import { overlap } from '../../src/layout/clip.js';
import { staysGone } from '../../src/layout/edits.js';
import { heldIn, touched, without } from '../../src/layout/stays.js';
import { area, board, ground, lots, on } from './helpers.js';

const plan = opening(board),
  S = START.changes.reduce(step, plan),
  at = (is) => board.stays.findIndex((s) => s.is === is),
  held = heldIn(S),
  lotOf = (is) => [...held].find(([, list]) => list.includes(at(is)))?.[0];

describe('the buildings that can not be changed', () => {
  it('hold the lots they stand on, the plain one next to the church does not', () => {
    for (const is of ['school', 'clinic', 'chapel', 'church', 'firehouse', 'library']) expect(lotOf(is), is).toBeDefined();
    expect(lotOf('plain')).toBeUndefined();
    expect(lotOf('chapel')).toBe(lotOf('church'));
    // on both the plan and the layout it opens with
    expect(held.size).toBe(5);
    expect(heldIn(plan).size).toBe(5);
  });

  it('are touched by another zone, a cut, a merge, a moved line, a park, and anything that is built over them', () => {
    const id = lotOf('school'),
      r = S.things[id].foot[0][0],
      [x, y] = [0, 1].map((k) => r.reduce((a, p) => a + p[k], 0) / r.length);
    for (const c of [
      { do: 'zone', ids: [id], to: 'T5' },
      { do: 'cut', ids: [id], line: [[x - 900, y], [x + 900, y]] },
      { do: 'split', id, n: 2 },
      { do: 'makePark', ids: [id] },
    ]) {
      const T = step(S, c);
      expect(T, c.do).not.toBe(S);
      expect(board.stays[touched(S, T)]?.is, c.do).toBe('school');
    }
    // a board from before that gave the churches another zone, and nothing was built there yet: they stand, so nothing is
    const lot = lotOf('chapel'),
      A = step(S, { do: 'zone', ids: [lot], to: 'T5' }),
      B = step(A, { do: 'drop', as: 'building', ids: [lot], fit: 'lot' });
    expect(heldIn(A).has(lot)).toBe(true);
    expect(board.stays[touched(A, B)]?.is).toMatch(/chapel|church/);
  });

  it('are touched by a building of the Blender design that is dragged over them', () => {
    const middle = (polys) => {
      const p = polys.flatMap((q) => q[0]);
      return [0, 1].map((k) => (Math.min(...p.map((v) => v[k])) + Math.max(...p.map((v) => v[k]))) / 2);
    };
    const to = middle(board.stays[at('firehouse')].ground);
    const start = step(plan, { do: 'blender' }),
      all = on(show(start).P),
      far = (b) => Math.hypot(...middle(ground(b)).map((v, k) => v - to[k])),
      { id } = all.filter((b) => !b.deck && !b.lot && area(ground(b)) > 20000).sort((a, b) => far(a) - far(b))[0],
      // with nothing else in its way
      T = all.filter((b) => b.id !== id).reduce((A, b) => step(A, { do: 'erase', id: b.id }), start),
      M = step(T, { do: 'move', id, by: middle(ground(show(T).P[id])).map((v, k) => to[k] - v) });
    expect(staysGone(show(M).P, board.stays).has(at('firehouse'))).toBe(true);
    expect(board.stays[touched(T, M)]?.is).toBe('firehouse');
  });

  it('are not touched by a change to all of the board, or by one on a lot beside them', () => {
    for (const c of [{ do: 'fill' }, { do: 'empty' }, { do: 'plan' }, { do: 'blender' }]) expect([c.do, touched(S, step(S, c), c)]).toEqual([c.do, null]);
    const beside = lots(show(S).P).find((c) => c.zone === 'T4' && overlap(c.foot, board.stays[at('firehouse')].ground) > 100);
    expect(touched(S, step(S, { do: 'zone', ids: [beside.id], to: 'T5' }))).toBe(null);
  });

  it('are left out of a stroke over many lots, so the others still change', () => {
    const id = lotOf('library'),
      other = lots(show(S).P).find((c) => c.zone === 'T4').id;
    expect(without(S, { do: 'zone', ids: [id, other], to: 'T5' })).toEqual({ do: 'zone', ids: [other], to: 'T5' });
    const c = { do: 'zone', ids: [other], to: 'T5' };
    expect(without(S, c)).toBe(c);
  });

  it('do not hold a lot where something was built over them already, in a board from before', () => {
    const id = lotOf('chapel'),
      T = [{ do: 'zone', ids: [id], to: 'T5' }, { do: 'drop', as: 'building', ids: [id], fit: 'lot' }].reduce(step, S);
    expect(heldIn(T).has(id)).toBe(false);
    expect(touched(T, step(T, { do: 'zone', ids: [id], to: 'T4' }))).toBe(null);
  });
});

import { describe, expect, it } from 'vitest';
import START from '../../src/data/start.json';
import { opening, placeOf, show, step, whyNot } from '../../src/layout/board.js';
import { overlap } from '../../src/layout/clip.js';
import { groundOf } from '../../src/layout/edits.js';
import { board, lot, lotAt, lots } from './helpers.js';

const plan = opening(board),
  opened = START.changes.reduce(step, plan),
  P = show(opened).P,
  FIELDS = [450, 1000]; // behind the school: the ball fields and the playground

describe('the board the app opens with', () => {
  it('is the plan with every change of the layout the user laid out on it', () => {
    let S = plan;
    START.changes.forEach((c, i) => {
      const T = step(S, c);
      expect(T, `change ${i}: ${JSON.stringify(c)}`).not.toBe(S);
      S = T;
    });
  });

  it('has the school only around its building, its front and south side in T5, and its fields behind it', () => {
    const school = lots(P).filter((c) => placeOf(c) === 'School');
    expect(school).toHaveLength(1);
    expect(school[0].zone).toBe('public');
    // the building that stays is on it, and the parts around it are T5 with blocks
    expect(lotAt(P, [160, 1000]).id).toBe(school[0].id);
    expect(lotAt(P, [140, 1290]).id).toBe(school[0].id); // its north wing too
    for (const at of [[160, 830], [45, 1000]]) {
      const c = lotAt(P, at);
      expect([c.zone, placeOf(c)]).toEqual(['T5', undefined]);
    }
    expect(lotAt(P, FIELDS)).toMatchObject({ zone: 'public', name: 'School fields', kept: true, build: false });
  });

  it('keeps the marks the user made on the board: the Festival area is a park, and the fire dept is public', () => {
    expect(P[lot(434)]).toMatchObject({ zone: 'park', name: 'Festival area' });
    expect(placeOf(P[lot(434)])).toBe('Festival area');
    expect(placeOf(P[lot(432)])).toBe('Fire dept');
  });
});

describe('the school fields', () => {
  const id = lotAt(P, FIELDS).id,
    beside = lotAt(P, [160, 1000]).id,
    ground = P[id].foot,
    clear = (S) => show(S).P.filter((b) => !b.cell && b.into === undefined).every((b) => overlap(groundOf(b), ground) < 1);

  it('have nothing on them, and nothing can be done to them', () => {
    expect(clear(opened)).toBe(true);
    for (const c of [
      { do: 'drop', as: 'building', ids: [id], fit: 'lot' },
      { do: 'drop', as: 'deck', ids: [id], fit: 'box' },
      { do: 'put', id, as: 'building' },
      { do: 'zone', ids: [id], to: 'T5' },
      { do: 'cut', ids: [id], line: [[450, 700], [450, 1400]] },
      { do: 'split', id, n: 2 },
      { do: 'merge', ids: [id, beside] },
      { do: 'merge', ids: [beside, id] },
      { do: 'line', id, wall: P[id].foot[0][0].slice(0, 2), by: 20 },
    ]) expect(step(opened, c), JSON.stringify(c)).toBe(opened);
    expect(whyNot(opened, beside, id)).toBe('kept');
  });

  it('stay clear whatever is done to the whole board', () => {
    const tall = { do: 'rule', zone: 'public', set: { least: 1, most: 9, start: 4 } };
    for (const list of [[{ do: 'fill' }], [tall, { do: 'fill' }], [{ do: 'empty' }, { do: 'fill' }], [{ do: 'blender' }], [{ do: 'park', on: false }, { do: 'fill' }]]) {
      const S = list.reduce(step, opened);
      expect(clear(S), JSON.stringify(list)).toBe(true);
      expect(show(S).P[id].foot).toEqual(ground);
    }
    // back to the plan the school has one lot again, and it is all protected
    const S = step(opened, { do: 'plan' });
    expect(lotAt(show(S).P, FIELDS)).toMatchObject({ kept: true, name: 'School', zone: 'public' });
    expect(clear(step(step(S, tall), { do: 'fill' }))).toBe(true);
  });

  it('do not lose ground when the lot beside them moves its line', () => {
    const { foot } = P[beside], r = foot[0][0];
    for (let i = 0; i < r.length; i++)
      for (const by of [-15, 15]) expect(overlap(show(step(opened, { do: 'line', id: beside, wall: [r[i], r[(i + 1) % r.length]], by })).P[beside].foot, ground)).toBeLessThan(1);
  });
});

describe('the outlines of the lots and the blocks', () => {
  it('have no spikes that run out along a line and straight back', () => {
    const spikes = (polys) => polys.flatMap((p) => p.flatMap((r) => r.filter((b, i) => {
      const a = r[(i + r.length - 1) % r.length], c = r[(i + 1) % r.length], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]];
      // also one with a tip a hair wide
      const d = r[(i + 2) % r.length], w = [d[0] - c[0], d[1] - c[1]], turn = (p, q) => (p[0] * q[0] + p[1] * q[1]) / (Math.hypot(...p) * Math.hypot(...q) || 1) < -0.995;
      return turn(u, v) || (Math.hypot(...v) < 0.3 && Math.min(Math.hypot(...u), Math.hypot(...w)) > 2 && turn(u, w));
    })));
    for (const Q of [show(plan).P, P]) for (const b of Q) if (b.into === undefined) expect(spikes(b.cell ? b.foot : b.layers.flatMap((l) => l.polys)), `${b.id}`).toEqual([]);
  });
});

describe('the name of a place', () => {
  it('stays with its lot until the lot is given a zone that is built on, and comes back with the zone', () => {
    const police = lot(248),
      T5 = show(step(plan, { do: 'zone', ids: [police], to: 'T5' })).P[police],
      back = show(step(step(plan, { do: 'zone', ids: [police], to: 'T5' }), { do: 'zone', ids: [police], to: 'public' })).P[police];
    expect([placeOf(show(plan).P[police]), placeOf(T5), placeOf(back)]).toEqual(['Police', undefined, 'Police']);
    expect(placeOf(show(plan).P.find((c) => c.cell && c.name === 'Lot'))).toBeUndefined();
  });
});

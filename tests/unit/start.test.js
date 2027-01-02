import { describe, expect, it } from 'vitest';
import START from '../../src/data/start.json';
import { opening, placeOf, show, step, whyNot } from '../../src/layout/board.js';
import { overlap, polyArea } from '../../src/layout/clip.js';
import { groundOf, spacesIn } from '../../src/layout/edits.js';
import { layoutOf } from '../../src/layout/start.js';
import { OPENING } from '../../src/saved.js';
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

  it('has the whole school yard as one lot, up to the sidewalk, with nothing on it but the school', () => {
    const school = lots(P).filter((c) => placeOf(c) === 'School');
    expect(school).toHaveLength(1);
    expect(school[0]).toMatchObject({ zone: 'public', build: false });
    // the building that stays, its north wing, its front lawn on Merrick Ave from one end to the other, and its south side
    for (const at of [[160, 1000], [140, 1290], [45, 1000], [45, 1190], [45, 1290], [45, 830], [160, 830]]) expect(lotAt(P, at)?.id, `${at}`).toBe(school[0].id);
    const on = (list) => list.filter((b) => !b.cell && b.into === undefined && overlap(groundOf(b), school[0].foot) > 1);
    expect(on(P)).toEqual([]);
    // and filling the board puts nothing back there
    expect(on(show([{ do: 'empty' }, { do: 'fill' }].reduce(step, opened)).P)).toEqual([]);
    expect(lotAt(P, FIELDS)).toMatchObject({ zone: 'public', name: 'School fields', kept: true, build: false });
  });

  it('keeps the marks the user made on the board: the Festival area is a park, and the fire dept is public', () => {
    expect(P[lot(434)]).toMatchObject({ zone: 'park', name: 'Festival area' });
    expect(placeOf(P[lot(434)])).toBe('Festival area');
    expect(placeOf(P[lot(432)])).toBe('Fire dept');
  });
});

describe('the parking along Sunrise Hwy', () => {
  const now = START.sunrise.reduce(step, opened),
    Q = show(now).P,
    standing = (R) => R.filter((b) => !b.cell && b.into === undefined),
    parking = standing(Q).filter((b) => b.deck || b.lot),
    middle = (b) => [0, 1].map((k) => (Math.min(...b.foot.flat(2).map((p) => p[k])) + Math.max(...b.foot.flat(2).map((p) => p[k]))) / 2),
    MERRICK = -22,
    HEWLETT = 700;

  it('is every change of it, in turn', () => {
    let S = opened;
    START.sunrise.forEach((c, i) => {
      const T = step(S, c);
      expect(T, `change ${i}: ${JSON.stringify(c)}`).not.toBe(S);
      S = T;
    });
  });

  it('is two decks of five levels by Sunrise Hwy, west of Merrick Ave and east of Hewlett Ave', () => {
    expect(parking.map((b) => [b.deck, b.floors])).toEqual([[true, 5], [true, 5]]);
    const [west, east] = parking.map(middle).sort((a, b) => a[0] - b[0]);
    expect(west[0]).toBeLessThan(MERRICK);
    expect(east[0]).toBeGreaterThan(HEWLETT);
    for (const [, y] of [west, east]) expect(y).toBeLessThan(0);
  });

  it('holds about 1,400 cars', () => {
    const spaces = parking.reduce((a, b) => a + spacesIn(b, board.usual.perSpace).n, 0);
    expect(spaces).toBeGreaterThan(1375);
    expect(spaces).toBeLessThan(1450);
  });

  it('has homes on the ground that the other parking stood on, with courts between the big ones', () => {
    const gone = standing(P).filter((b) => (b.deck || b.lot) && !parking.some((p) => overlap(groundOf(p), groundOf(b)) > 1));
    expect(gone).toHaveLength(4);
    for (const b of gone) {
      const on = standing(Q).filter((c) => !c.deck && !c.lot).reduce((a, c) => a + overlap(groundOf(c), groundOf(b)), 0);
      expect(on, `${b.id}`).toBeGreaterThan(0.7 * b.foot.reduce((a, p) => a + polyArea(p), 0));
    }
  });
});

describe('the layouts the board has opened with', () => {
  it('each stay as they were, as saved boards point at what stands in them', () => {
    const size = (n) => show(layoutOf(n).reduce(step, plan)).P.length;
    expect([1, 2, 3].map((n) => layoutOf(n).length)).toEqual([159, 179, 370]);
    expect([1, 2, 3].map(size)).toEqual([933, 943, 975]);
    expect(layoutOf(1)).toEqual(START.changes);
    expect(layoutOf(OPENING)).toEqual([...START.changes, ...START.board]);
  });
});

describe('the board the user sent on 2027-01-01', () => {
  const now = START.board.reduce(step, opened),
    Q = show(now).P,
    standing = Q.filter((b) => !b.cell && b.into === undefined),
    parking = standing.filter((b) => b.deck || b.lot);

  it('goes on top of the first layout, and every change of it does something', () => {
    let S = opened;
    START.board.forEach((c, i) => {
      const T = step(S, c);
      expect(T, `change ${i}: ${JSON.stringify(c)}`).not.toBe(S);
      S = T;
    });
  });

  it('has the buildings and the parking that they laid out', () => {
    expect(standing.length - parking.length).toBe(148);
    expect(parking.map((b) => (b.lot ? 'lot' : b.floors))).toEqual([2, 2, 2, 2, 'lot', 6, 4, 4, 4, 'lot', 'lot']);
  });

  it('keeps the main park, the school fields and the buildings that stay clear', () => {
    for (const c of Q.filter((c) => c.cell && c.into === undefined && (c.main || c.name === 'School fields'))) expect(standing.every((b) => overlap(groundOf(b), c.foot) < 1), c.name).toBe(true);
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

describe('the second ball field, north of the school', () => {
  const PLACES = [[600, 1330], [530, 1330], [505, 1300], [560, 1240]], // home plate, the infield on both sides of a lot line, and its south end
    ids = PLACES.map((at) => lotAt(P, at).id),
    clear = (S) => show(S).P.filter((b) => !b.cell && b.into === undefined).every((b) => ids.every((i) => overlap(groundOf(b), P[i].foot) < 1));

  it('is protected on all four of its lots, which stay T2 as every house lot does', () => {
    expect(new Set(ids).size).toBe(4);
    for (const i of ids) expect(P[i]).toMatchObject({ zone: 'T2', name: 'School fields', kept: true, build: false });
    // the house lots beside it are as they were
    for (const at of [[400, 1330], [300, 1330]]) expect(lotAt(P, at)).toMatchObject({ zone: 'T2', name: 'Lot', kept: undefined });
  });

  it('stays clear when T2 is given a height, and is not cut, joined or built on', () => {
    const tall = { do: 'rule', zone: 'T2', set: { least: 1, most: 3, start: 2 } },
      S = step(opened, tall),
      beside = lotAt(P, [400, 1330]).id;
    for (const list of [[{ do: 'fill' }], [{ do: 'plan' }, tall, { do: 'fill' }], [{ do: 'blender' }]]) {
      const T = list.reduce(step, S);
      expect(clear(T), JSON.stringify(list)).toBe(true);
      for (const i of ids) expect(show(T).P[i]).toMatchObject({ kept: true, foot: P[i].foot });
    }
    // the lot beside it can be built on then, so the height does work
    expect(step(S, { do: 'drop', as: 'building', ids: [beside], fit: 'lot' })).not.toBe(S);
    for (const id of ids)
      for (const c of [
        { do: 'drop', as: 'building', ids: [id], fit: 'lot' },
        { do: 'zone', ids: [id], to: 'T5' },
        { do: 'split', id, n: 2 },
        { do: 'merge', ids: [beside, id] },
      ]) expect(step(S, c), JSON.stringify(c)).toBe(S);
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

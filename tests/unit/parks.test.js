import { describe, expect, it } from 'vitest';
import START from '../../src/data/start.json';
import { opening, show, step } from '../../src/layout/board.js';
import { polyArea } from '../../src/layout/clip.js';
import { inside } from '../../src/layout/edits.js';
import { drawnFountain, isPark, WALK } from '../../src/layout/garden.js';
import { fromSides } from '../../src/layout/grove.js';
import { BENCH, GAZEBO, fountainSpot, layOut, PARKS, smooth, startsWith, treesIn } from '../../src/layout/parks.js';
import { board, data, lots } from './helpers.js';

const F = drawnFountain(data),
  MAIN = board.lots.find((l) => l.main).id,
  square = board.lots.find((l) => l.stays.includes(F.stay)).id,
  S = START.changes.reduce(step, opening(board)),
  at = (T, i) => show(T).P[i],
  here = { out: [], height: () => 0.8 },
  usual = { spacing: 45, sizes: [[17, 38], [15, 34], [19, 42]] },
  // a park for each size: a house lot, a corner lot and a wide one, a long strip, and one with a corner that is missing
  box = (w, d) => [[[[0, 0], [w, 0], [w, d], [0, d]]]],
  FEET = { small: box(140, 80), middle: box(150, 180), large: box(330, 320), strip: box(1200, 62), corner: [[[[0, 0], [200, 0], [200, 90], [90, 90], [90, 200], [0, 200]]]] },
  laid = (foot, kind, seed, o = {}) => {
    const has = { ...startsWith(kind, foot, seed), ...o },
      fountain = has.fountain ? fountainSpot(foot, { kind, seed, ...has }, F.r, { ...here, out: o.out ?? [] }) : null,
      plan = layOut(foot, { kind, seed, ...has }, { r: F.r, here: { ...here, out: o.out ?? [] }, fountain });
    return { ...plan, has, trees: treesIn(foot, { kind, seed }, { usual, paved: plan.paths, rings: plan.rings, beds: plan.beds, out: o.out ?? [] }) };
  },
  // every kind on every size, worked out once for all the tests
  ALL = Object.entries(FEET).flatMap(([size, foot]) => Object.keys(PARKS).flatMap((kind) => [1, 7, 413].map((seed) => [laid(foot, kind, seed), foot, kind, `${kind} ${size} ${seed}`]))),
  each = (fn) => ALL.forEach((a) => fn(...a));
const on = (polys, p) => polys.some((g) => inside(g, p)),
  apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe('the layout of a park', () => {
  it('is the same every time, and another one with another seed', () => {
    for (const kind of Object.keys(PARKS)) {
      expect(laid(FEET.middle, kind, 5)).toEqual(laid(FEET.middle, kind, 5));
      const [a, b] = [5, 1014].map((seed) => laid(FEET.middle, kind, seed));
      expect(a.paths).not.toEqual(b.paths);
      expect(a.trees).not.toEqual(b.trees);
      expect(a.benches).not.toEqual(b.benches);
    }
  });

  it('keeps its paths on its own ground, and in one piece with a way in', () => {
    each(({ paths }, foot, kind, name) => {
      expect(paths.length, name).toBeGreaterThan(0);
      const own = foot.reduce((a, p) => a + polyArea(p), 0),
        paved = paths.reduce((a, p) => a + polyArea(p), 0);
      for (const [x, y] of paths.flat(2)) expect(on(foot, [x, y]) || fromSides([x, y], foot) < 0.05, name).toBe(true);
      // a plaza is paved nearly all over, and the others are mostly green
      if (kind === 'plaza') expect(paved / own, name).toBeGreaterThan(0.75);
      else expect(paved / own, name).toBeLessThan(0.45);
      expect(paths.some((p) => p[0].some((q) => fromSides(q, foot) < 0.05)), `${name} way in`).toBe(true);
    });
  });

  it('has paths that bend, with no sharp corner along the way', () => {
    // the line itself: no turn of more than 40 degrees from one point to the next
    const line = smooth([[0, 0], [60, 30], [120, -20], [180, 10]]),
      turns = line.slice(1, -1).map((p, i) => {
        const [a, b] = [line[i], line[i + 2]],
          t = Math.atan2(b[1] - p[1], b[0] - p[0]) - Math.atan2(p[1] - a[1], p[0] - a[0]);
        return Math.abs(Math.atan2(Math.sin(t), Math.cos(t)));
      });
    expect(Math.max(...turns)).toBeLessThan(0.35);
    for (const p of [[0, 0], [60, 30], [120, -20], [180, 10]]) expect(line.some((q) => apart(p, q) < 1e-6)).toBe(true);
    // and in a park the side of a path is many short pieces, not a few long ones
    each(({ paths }, foot, kind, name) => {
      if (kind === 'plaza') return;
      const longest = Math.max(...paths.flat().flatMap((r) => r.map((q, i) => [q, r[(i + 1) % r.length]]).filter(([a, b]) => fromSides(a, foot) > 0.1 && fromSides(b, foot) > 0.1).map(([a, b]) => apart(a, b))));
      expect(longest, name).toBeLessThan(30);
    });
  });

  it('keeps the paths off the water and off what stands there', () => {
    const house = [[[60, 70], [100, 70], [100, 110], [60, 110]]];
    for (const kind of Object.keys(PARKS)) {
      const { paths, benches, trees, gazebo, fountain } = laid(FEET.middle, kind, 3, { out: [house] }),
        within = (p) => inside(house, p);
      for (const x of [62, 80, 98]) for (const y of [72, 90, 108]) expect(on(paths, [x, y]), kind).toBe(false);
      expect(benches.some((b) => within(b.at)) || trees.some(within) || (gazebo && within(gazebo.at)) || (fountain && within(fountain.at)), kind).toBeFalsy();
    }
    each(({ paths, fountain }, foot, kind, name) => {
      if (fountain) for (let a = 0; a < 6.28; a += 0.4) expect(on(paths, [fountain.at[0] + Math.cos(a) * F.r * fountain.s * 0.9, fountain.at[1] + Math.sin(a) * F.r * fountain.s * 0.9]), name).toBe(false);
    });
  });

  it('has a fountain and a gazebo with room around each, and a small park has one of them', () => {
    each(({ has, fountain, gazebo }, foot, kind, name) => {
      if (fountain) expect(fromSides(fountain.at, foot), name).toBeGreaterThan(F.r * fountain.s + WALK - 0.11);
      if (gazebo) expect(fromSides(gazebo.at, foot), name).toBeGreaterThan(GAZEBO.r * gazebo.s);
      if (fountain && gazebo) expect(apart(fountain.at, gazebo.at), name).toBeGreaterThan(F.r * fountain.s + GAZEBO.r * gazebo.s + WALK);
      expect(!!has.fountain, name).toBe(kind === 'plaza' || (kind === 'park' && (foot === FEET.small ? !has.gazebo : true)));
    });
    // which one it is comes with the seed
    const one = Array.from({ length: 30 }, (_, i) => startsWith('park', FEET.small, i + 1));
    expect(one.every((h) => !!h.fountain !== !!h.gazebo)).toBe(true);
    expect(new Set(one.map((h) => !!h.fountain)).size).toBe(2);
  });

  it('has benches beside the paths that look at them, and none in the way', () => {
    each(({ paths, benches, beds, rings }, foot, kind, name) => {
      expect(benches.length, name).toBeGreaterThan(2);
      benches.forEach(({ at: b, way }, i) => {
        expect(on(foot, b), name).toBe(true);
        for (const { at: c } of benches.slice(0, i)) expect(apart(b, c), name).toBeGreaterThan(BENCH.long);
        // the ones on a lawn. In a plaza they stand on the paving, and around the water on the paving that belongs to it
        if (beds.length || rings.some(([c, wide]) => apart(b, c) < wide + 3)) return;
        expect(on(paths, b), name).toBe(false);
        expect(on(paths, [b[0] + way[0] * 3, b[1] + way[1] * 3]), name).toBe(true);
      });
    });
  });

  it('has trees that stand off the paths, the water and the gazebo, most of all on the trails', () => {
    each(({ trees, paths, beds, rings }, foot, kind, name) => {
      expect(trees.length, name).toBeGreaterThan(1);
      for (const t of trees) {
        expect(on(foot, t), name).toBe(true);
        if (kind === 'plaza') expect(beds.some((b) => apart(b, t) < 0.1), name).toBe(true);
        expect(on(paths, t), name).toBe(false);
        for (const [c, wide] of rings) expect(apart(c, t), name).toBeGreaterThan(wide);
      }
    });
    for (const seed of [1, 7, 413]) {
      const n = Object.fromEntries(Object.keys(PARKS).map((kind) => [kind, laid(FEET.large, kind, seed).trees.length]));
      expect(n.trails).toBeGreaterThan(n.arboretum);
      expect(n.arboretum).toBeGreaterThan(n.park);
    }
  });

  it('leaves the rest where it is when one part is taken out', () => {
    for (const kind of Object.keys(PARKS)) {
      const all = laid(FEET.middle, kind, 9),
        bare = laid(FEET.middle, kind, 9, { benches: undefined });
      expect([bare.paths, bare.fountain, bare.gazebo, bare.trees]).toEqual([all.paths, all.fountain, all.gazebo, all.trees]);
      expect(bare.benches).toEqual([]);
    }
    const without = laid(FEET.middle, 'park', 9, { gazebo: undefined });
    expect(without.fountain).toEqual(laid(FEET.middle, 'park', 9).fountain);
  });
});

describe('the kind of a park', () => {
  const id = lots(show(S).P).find((c) => c.zone === 'T3' && !c.stays.length).id,
    make = (kind) => step(S, { do: 'makePark', ids: [id], kind });

  it('comes with what belongs to it', () => {
    for (const [kind, { has }] of Object.entries(PARKS)) {
      const c = at(make(kind), id);
      expect(c).toMatchObject({ zone: 'park', bare: true, kind, seed: id + 1, paths: true, benches: true });
      for (const k of ['fountain', 'gazebo']) if (!has.includes(k)) expect(c[k], `${kind} ${k}`).toBeUndefined();
    }
    // a name that is none is a park as before there were kinds
    for (const kind of ['forest', 'constructor', 3, null]) expect(at(make(kind), id).kind).toBeUndefined();
  });

  it('is one at a time: another one starts over with its own things', () => {
    const T = step(make('plaza'), { do: 'garden', id, trees: false }),
      U = step(T, { do: 'garden', id, kind: 'trails' });
    expect(at(U, id)).toEqual(at(make('trails'), id));
    expect(step(U, { do: 'garden', id, kind: 'trails' })).toBe(U);
    expect(step(U, { do: 'garden', id, kind: 'forest' })).toBe(U);
    // and all of it is gone when the park ends
    expect(at(step(U, { do: 'endPark', id }), id)).toEqual(at(step(step(S, { do: 'makePark', ids: [id] }), { do: 'endPark', id }), id));
  });

  it('can have each thing taken out and put back, and another arrangement', () => {
    const T = make('park');
    for (const k of ['paths', 'benches']) {
      const off = step(T, { do: 'garden', id, [k]: false });
      expect(at(off, id)[k]).toBeUndefined();
      expect(at(step(off, { do: 'garden', id, [k]: true }), id)).toEqual(at(T, id));
    }
    const both = step(T, { do: 'garden', id, fountain: true, gazebo: true });
    expect(at(both, id)).toMatchObject({ fountain: true, gazebo: true });
    const other = step(both, { do: 'garden', id, seed: 77 });
    expect(at(other, id)).toEqual({ ...at(both, id), seed: 77 });
    for (const seed of [0, -4, 1.5, '9', null]) expect(step(both, { do: 'garden', id, seed })).toBe(both);
  });

  it('is for the parks of the plan too, which stay as they are until then', () => {
    const plan = lots(show(S).P).filter((c) => isPark(c, false));
    expect(plan.length).toBeGreaterThan(3);
    for (const c of plan) expect([c.kind, c.seed, c.benches, c.gazebo]).toEqual([undefined, undefined, undefined, undefined]);
    const strip = plan.find((c) => c.name === 'Festival area').id;
    expect(at(step(S, { do: 'garden', id: strip, kind: 'arboretum' }), strip)).toMatchObject({ kind: 'arboretum', seed: strip + 1, paths: true });
    // one that has no kind yet gets the plain one with its first arrangement
    expect(at(step(S, { do: 'garden', id: strip, seed: 12 }), strip)).toMatchObject({ kind: 'park', seed: 12 });
  });

  it('is not for the parks that are drawn in the Blender design, which can still get benches and a gazebo', () => {
    for (const i of [MAIN, square]) {
      for (const set of [{ kind: 'plaza' }, { seed: 9 }]) expect(step(S, { do: 'garden', id: i, ...set })).toBe(S);
      expect(at(step(S, { do: 'garden', id: i, gazebo: true, benches: true }), i)).toMatchObject({ gazebo: true, benches: true });
    }
  });

  it('stays with both parts of a park that is cut, with one fountain and one gazebo', () => {
    const strip = lots(show(S).P).find((c) => c.name === 'Festival area').id,
      T = [{ do: 'garden', id: strip, kind: 'park' }, { do: 'split', id: strip, n: 2 }].reduce(step, S),
      parts = lots(show(T).P).filter((c) => c.name === 'Festival area');
    expect(parts).toHaveLength(2);
    for (const c of parts) expect(c).toMatchObject({ kind: 'park', paths: true, benches: true });
    for (const k of ['fountain', 'gazebo']) expect(parts.filter((c) => c[k])).toHaveLength(1);
  });
});

import { describe, expect, it } from 'vitest';
import START from '../../src/data/start.json';
import { opening, show, step } from '../../src/layout/board.js';
import { polyArea } from '../../src/layout/clip.js';
import { inside } from '../../src/layout/edits.js';
import { drawnFountain, WALK } from '../../src/layout/garden.js';
import { fromSides } from '../../src/layout/grove.js';
import { bushesIn, fountainSpot, GAZEBO, layOut, PARKS, startsWith, treesIn } from '../../src/layout/parks.js';
import { along, frameOf, NEXT, turnOf } from '../../src/layout/square.js';
import { board, data, lots } from './helpers.js';

const F = drawnFountain(data),
  here = { out: [], height: () => 0.8 },
  usual = { spacing: 45, sizes: [[17, 38], [15, 34], [19, 42]] },
  box = (w, d, x = 0, y = 0) => [[[[x, y], [x + w, y], [x + w, y + d], [x, y + d]]]],
  turned = (foot, a) => foot.map((p) => p.map((r) => r.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]))),
  FEET = { tiny: box(47, 83), small: box(140, 80), middle: box(150, 180), large: box(330, 320), strip: box(1200, 62), slanted: turned(box(190, 120), 0.5), corner: [[[[0, 0], [200, 0], [200, 90], [90, 90], [90, 200], [0, 200]]]] },
  laid = (foot, kind, turn, o = {}) => {
    const seed = 1 + (turn - 1) * NEXT,
      c = { kind, seed, square: true, ...startsWith(kind, foot, seed), ...o },
      at = { ...here, out: o.out ?? [] },
      fountain = c.fountain ? fountainSpot(foot, c, F.r, at) : null,
      plan = layOut(foot, c, { r: F.r, here: at, fountain });
    return { ...plan, c, trees: treesIn(foot, c, { ...plan, usual, paved: plan.paths, out: at.out }) };
  },
  ALL = Object.entries(FEET).flatMap(([size, foot]) => Object.keys(PARKS).flatMap((kind) => [1, 2, 3, 4].map((n) => [laid(foot, kind, n), foot, kind, `${kind} ${size} ${n}`]))),
  each = (fn) => ALL.forEach((a) => fn(...a)),
  on = (polys, p) => polys.some((g) => inside(g, p)),
  apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe('a park at right angles', () => {
  it('has only straight paths, along the sides of the park and square to each other', () => {
    each(({ paths, rings, beds }, foot, kind, name) => {
      const { a } = frameOf(foot);
      expect(paths.length, name).toBeGreaterThan(0);
      for (const r of paths.flat())
        r.forEach((p, i) => {
          const q = r[(i + 1) % r.length];
          // around the water it is round, and a side of the lot can be slanted
          if (apart(p, q) < 0.5 || rings.some(([c, k]) => apart(p, c) < k + 0.1) || fromSides(p, foot) < 0.1) return;
          const t = (Math.atan2(q[1] - p[1], q[0] - p[0]) - a) / (Math.PI / 2);
          expect(Math.abs(t - Math.round(t)), `${name} ${p}`).toBeLessThan(0.03);
        });
      if (kind === 'plaza') expect(beds.length + rings.length, name).toBeGreaterThan(0);
    });
  });

  it('keeps its paths on its own ground, with a way in, and leaves most of it green', () => {
    each(({ paths }, foot, kind, name) => {
      const own = foot.reduce((s, p) => s + polyArea(p), 0),
        paved = paths.reduce((s, p) => s + polyArea(p), 0);
      for (const p of paths.flat(2)) expect(on(foot, p) || fromSides(p, foot) < 0.05, name).toBe(true);
      expect(paths.some((p) => p[0].some((q) => fromSides(q, foot) < 0.05)), `${name} way in`).toBe(true);
      // the smallest one is a house lot with a fountain or a gazebo on it
      if (kind === 'plaza') expect(paved / own, name).toBeGreaterThan(0.5);
      else expect(paved / own, name).toBeLessThan(0.5);
    });
  });

  it('has its trees in rows, off the paths, the water and the gazebo', () => {
    each(({ trees, paths, rings, beds }, foot, kind, name) => {
      const f = frameOf(foot);
      if (foot !== FEET.tiny) expect(trees.length, name).toBeGreaterThan(1);
      for (const t of trees) {
        expect(on(foot, t), name).toBe(true);
        expect(on(paths, t), name).toBe(false);
        if (kind === 'plaza') expect(beds.some((b) => apart(b, t) < 0.1), name).toBe(true);
        for (const [c, wide] of rings) expect(apart(c, t), name).toBeGreaterThan(wide);
      }
      // so many of them stand in line with others
      const rows = (k) => new Set(trees.map((t) => Math.round(along(f, t)[k])));
      if (trees.length > 11) expect(Math.min(rows(0).size, rows(1).size), name).toBeLessThanOrEqual(trees.length / 2);
    });
  });

  it('has room around the fountain and the gazebo, and benches that stand free', () => {
    each(({ fountain, gazebo, benches, rings }, foot, kind, name) => {
      if (fountain) expect(fromSides(fountain.at, foot), name).toBeGreaterThan(F.r * fountain.s + WALK - 0.11);
      if (gazebo) expect(fromSides(gazebo.at, foot), name).toBeGreaterThan(GAZEBO.r * gazebo.s);
      if (fountain && gazebo) expect(apart(fountain.at, gazebo.at), name).toBeGreaterThan(F.r * fountain.s + GAZEBO.r * gazebo.s + WALK);
      if (foot !== FEET.tiny) expect(benches.length, name).toBeGreaterThan(1);
      for (const b of benches) {
        expect(on(foot, b.at), name).toBe(true);
        for (const [c, wide] of rings) expect(apart(b.at, c), name).toBeGreaterThan(wide);
      }
    });
  });

  it('is the same every time, and the next arrangement is another one', () => {
    for (const [size, foot] of Object.entries(FEET))
      for (const kind of Object.keys(PARKS)) {
        const all = [1, 2, 3, 4].map((n) => laid(foot, kind, n));
        expect(laid(foot, kind, 2)).toEqual(all[1]);
        for (const i of [0, 1, 2]) {
          const [a, b] = [all[i], all[i + 1]].map((p) => JSON.stringify([p.paths, p.trees]));
          expect(a === b, `${kind} ${size} ${i + 1}`).toBe(false);
        }
      }
    expect([8, 8 + NEXT, 8 + 3 * NEXT].map((seed) => turnOf({ id: 7, seed }))).toEqual([1, 2, 4]);
  });

  it('runs on from lot to lot, where lots of the same size are side by side', () => {
    // where a path of a lot is at its side x
    const ends = ({ paths }, x) => paths.flat(2).filter((p) => Math.abs(p[0] - x) < 0.05).map((p) => Math.round(p[1] * 10)).sort((a, b) => a - b),
      has = { paths: true, fountain: undefined, gazebo: undefined, benches: undefined };
    for (const [w, d] of [[47, 83], [60, 130], [90, 70]]) {
      const [a, b] = [0, w].map((x) => laid(box(w, d, x), 'park', 1, has));
      expect(ends(a, w).length, `${w} by ${d}`).toBeGreaterThan(1);
      expect(ends(b, w)).toEqual(ends(a, w));
    }
  });

  it('keeps off a house on the lot', () => {
    const house = [[[60, 70], [100, 70], [100, 110], [60, 110]]];
    for (const kind of Object.keys(PARKS)) {
      const { paths, benches, trees, gazebo, fountain } = laid(FEET.middle, kind, 1, { out: [house] }),
        within = (p) => inside(house, p);
      for (const x of [62, 80, 98]) for (const y of [72, 90, 108]) expect(on(paths, [x, y]), kind).toBe(false);
      expect(benches.some((b) => within(b.at)) || trees.some(within) || (gazebo && within(gazebo.at)) || (fountain && within(fountain.at)), kind).toBeFalsy();
    }
  });

  it('has an even grid of trees with no paths, and hedges for its bushes', () => {
    const bare = laid(FEET.middle, 'park', 1, { paths: undefined, fountain: undefined, gazebo: undefined, benches: undefined });
    expect(bare.paths).toEqual([]);
    expect(bare.trees.length).toBeGreaterThan(5);
    const full = laid(FEET.middle, 'park', 1),
      hedges = bushesIn(FEET.middle, full.c, { ...full, paved: full.paths, lawn: () => 0.8 });
    expect(hedges.length).toBeGreaterThan(20);
    for (const b of hedges) expect(fromSides(b, full.paths)).toBeLessThan(4);
    expect(bushesIn(FEET.middle, bare.c, { ...bare, paved: [], lawn: () => 0.8 }).length).toBeGreaterThan(20);
  });
});

describe('what a new park starts with', () => {
  const S = START.changes.reduce(step, opening(board)),
    at = (T, i) => show(T).P[i],
    id = lots(show(S).P).find((c) => c.zone === 'T3' && !c.stays.length).id,
    make = (o, T = S) => step(T, { do: 'makePark', ids: [id], kind: 'park', ...o });

  it('is only grass, paths, trees, or all of it', () => {
    const has = (c) => ['trees', 'paths', 'benches', 'fountain', 'gazebo'].map((k) => c[k]);
    expect(has(at(make({ start: 'grass' }), id))).toEqual([false, undefined, undefined, undefined, undefined]);
    expect(has(at(make({ start: 'path' }), id))).toEqual([false, true, undefined, undefined, undefined]);
    expect(has(at(make({ start: 'trees' }), id))).toEqual([undefined, undefined, undefined, undefined, undefined]);
    // all of it is what a park had before there was a choice, and so is a name that is none
    for (const start of ['full', 'constructor', 3]) expect(at(make({ start }), id)).toEqual(at(make({}), id));
  });

  it('can be given to a park that is there, and a change from before leaves that one alone', () => {
    const T = make({});
    expect(make({}, T)).toBe(T);
    expect(make({ start: 'full' }, T)).toBe(T);
    const U = make({ start: 'path', square: true }, T);
    expect(at(U, id)).toMatchObject({ kind: 'park', trees: false, paths: true, square: true });
    expect(at(U, id).before).toBe(at(T, id).before);
    expect(at(make({ start: 'full' }, U), id)).toEqual(at(T, id));
  });

  it('can be at right angles, which stays with another type and goes with the park', () => {
    const T = step(make({}), { do: 'garden', id, square: true });
    expect(at(T, id)).toEqual(at(make({ square: true }), id));
    expect(step(T, { do: 'garden', id, square: true })).toBe(T);
    expect(at(step(T, { do: 'garden', id, kind: 'trails' }), id)).toMatchObject({ kind: 'trails', square: true });
    expect(at(step(T, { do: 'garden', id, seed: 77 }), id)).toMatchObject({ seed: 77, square: true });
    expect(at(step(T, { do: 'garden', id, square: false }), id)).toEqual(at(make({}), id));
    expect(at(step(T, { do: 'endPark', id }), id).square).toBeUndefined();
    expect(at(step(T, { do: 'clearPark', id }), id).square).toBeUndefined();
    // a park of the plan gets a type with it, and the drawn ones keep their own
    const strip = lots(show(S).P).find((c) => c.name === 'Festival area').id;
    expect(at(step(S, { do: 'garden', id: strip, square: true }), strip)).toMatchObject({ kind: 'park', seed: strip + 1, square: true });
    for (const own of [board.lots.find((l) => l.main).id, board.lots.find((l) => l.stays.includes(F.stay)).id]) {
      expect(step(S, { do: 'garden', id: own, square: true })).toBe(S);
      expect(step(S, { do: 'makePark', ids: [own], kind: 'park', start: 'path' })).toBe(S);
    }
  });
});

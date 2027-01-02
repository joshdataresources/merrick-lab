// Bushes in a park, which are there once someone asks for them (the user, 2027-01-01).
import { describe, expect, it } from 'vitest';
import { opening, show, step } from '../../src/layout/board.js';
import { layoutOf } from '../../src/layout/start.js';
import { inside } from '../../src/layout/edits.js';
import { fromSides } from '../../src/layout/grove.js';
import { bushesIn, islands, layOut, PARKS, startsWith } from '../../src/layout/parks.js';
import { board } from './helpers.js';

const foot = [[[[0, 0], [240, 0], [240, 180], [0, 180]]]], // prettier-ignore
  here = { out: [], height: () => 0.8 },
  plan = (kind, seed = 11) => layOut(foot, { kind, seed, paths: true, benches: true, gazebo: PARKS[kind].has.includes('gazebo') }, { r: 20, here, fountain: null }),
  grow = (kind, seed = 11, more) => ((p) => bushesIn(foot, { kind, seed }, { ...p, paved: p.paths, lawn: () => 0.8, ...more }))(plan(kind, seed));

describe('bushes', () => {
  it('stand on the lawn of every kind of park, off the paths and inside its outline, and are the same every time', () => {
    for (const kind of ['park', 'arboretum', 'trails'])
      for (const seed of [11, 1020, 2029]) {
        const list = grow(kind, seed),
          { paths, benches } = plan(kind, seed);
        expect(list.length, kind).toBeGreaterThan(15);
        expect(grow(kind, seed)).toEqual(list);
        for (const [x, y, h, wide, tall] of list) {
          expect(inside(foot[0], [x, y]) && fromSides([x, y], foot) >= wide).toBe(true);
          expect(paths.some((p) => inside(p, [x, y]))).toBe(false);
          expect(h).toBe(0.8);
          expect(tall).toBeLessThan(6); // one sees over them
          for (const b of benches) expect(Math.hypot(b.at[0] - x, b.at[1] - y)).toBeGreaterThan(3);
        }
      }
  });

  it('stand on the islands of a plaza and nowhere else', () => {
    const { beds } = plan('plaza'),
      list = grow('plaza');
    expect(beds).toEqual(islands(foot, 11, [], []));
    expect(list.length).toBeGreaterThan(beds.length);
    for (const [x, y, , wide] of list) expect(beds.some(([a, b, r]) => Math.hypot(a - x, b - y) + wide <= r + 0.2)).toBe(true);
  });

  it('only grow where there is grass', () => {
    const list = grow('park', 11, { lawn: ([x]) => (x < 100 ? 2 : null) });
    expect(list.length).toBeGreaterThan(3);
    for (const [x, , h] of list) expect([x < 100, h]).toEqual([true, 2]);
    // and in a park that is drawn, in rows along the edge of it
    const rows = bushesIn(foot, { kind: 'park', seed: 11 }, { edges: true, lawn: ([x, y], wide) => (x + wide < 100 && y > wide ? 2 : null) });
    expect(rows.filter(([x]) => x > 92).length).toBeGreaterThan(4);
  });

  it('are never in a park that nobody asked for them in', () => {
    for (const kind of Object.keys(PARKS)) expect(startsWith(kind, foot, 11)).not.toHaveProperty('bushes');
    const start = layoutOf(3).reduce(step, opening(board)),
      parks = show(start).P.filter((b) => b.cell && b.zone === 'park');
    expect(parks.length).toBeGreaterThan(3);
    for (const c of parks) expect(c.bushes).toBeUndefined();
  });

  it('are switched on and off for any park, also the two that are drawn, and go when the park starts over', () => {
    const start = layoutOf(3).reduce(step, opening(board));
    for (const id of [384, 543, 138]) {
      const on = step(start, { do: 'garden', id, bushes: true });
      expect(show(on).P[id].bushes, id).toBe(true);
      expect(step(on, { do: 'garden', id, bushes: true })).toBe(on);
      expect(step(on, { do: 'garden', id, bushes: false }).things[id]).toEqual(start.things[id]);
    }
    const on = step(start, { do: 'garden', id: 138, bushes: true });
    expect(show(step(on, { do: 'garden', id: 138, kind: 'plaza' })).P[138].bushes).toBeUndefined();
  });
});

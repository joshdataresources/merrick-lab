import { describe, expect, it } from 'vitest';
import known from '../../src/data/streets.json';
import { inside } from '../../src/layout/edits.js';
import { addressOn, facing, nameOf, readStreets } from '../../src/layout/streets.js';
import { board, data, lotAt, lots, opened } from './helpers.js';

const streets = readStreets(data.ways, known),
  { P } = opened(),
  on = (c) => facing(c.foot, board.blocks, streets),
  address = (c) => addressOn(c.foot, on(c), known),
  square = (x0, y0, x1, y1) => [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]];

/** How far p is from the line from a to b. */
function off([x, y], [ax, ay], [bx, by]) {
  const [dx, dy] = [bx - ax, by - ay],
    t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(ax + t * dx - x, ay + t * dy - y);
}

describe('the names of the streets', () => {
  it('has one for each street of the design, or for each of its parts', () => {
    expect(known.ways).toHaveLength(data.ways.length);
    known.ways.forEach((w, i) => {
      if (Array.isArray(w)) expect(w).toHaveLength(data.ways[i][1].length / 2 - 1);
      for (const k of [w].flat()) expect(k === -1 || !!known.names[k], `street ${i}`).toBe(true);
    });
  });

  it('has the two main streets where the board labels them', () => {
    const found = new Set();
    data.ways.forEach(([w, f], i) => {
      const main = nameOf([f[0] / 10, f[1] / 10], f.slice(-2).map((v) => v / 10), w);
      if (main) expect(known.names[known.ways[i]], `street ${i}`).toBe(main);
      found.add(main);
    });
    expect([...found].filter(Boolean).sort()).toEqual(['Merrick Ave', 'Sunrise Hwy']);
  });

  it('gives none to the street along the tracks, as there is none there', () => {
    const tracks = streets.filter(([a, b]) => a[1] === b[1] && Math.abs(a[1] + 303) < 1);
    expect(tracks.length).toBe(4);
    for (const [, , name] of tracks) expect(name).toBeUndefined();
  });
});

describe('the street that a lot faces', () => {
  it('is Merrick Ave on both of its sides', () => {
    expect(on(lotAt(P, [-90, 540]))).toEqual(['Merrick Ave']);
    expect(on(lotAt(P, [60, 540]))).toEqual(['Merrick Ave']);
  });

  it('is one that runs past the lot, for most lots', () => {
    const all = lots(P),
      named = all.filter((c) => on(c).length);
    expect(named.length).toBeGreaterThan(0.85 * all.length);
    for (const c of named)
      for (const name of on(c)) {
        const near = Math.min(...streets.filter((s) => s[2] === name).flatMap(([a, b]) => c.foot.flat(2).map((p) => off(p, a, b))));
        expect(near, `${name} from lot ${c.id}`).toBeLessThan(90);
      }
  });

  it('is both streets at a corner, the longer front first', () => {
    const ways = [[50, [0, -5000, 0, 5000]], [100, [-5000, 0, 5000, 0]], [26, [2000, -5000, 2000, 5000]]],
      two = readStreets(ways, { names: ['North St', 'East Hwy'], ways: [0, 1, -1] }),
      block = square(40, 60, 180, 400);
    expect(facing(square(40, 60, 100, 160), block, two)).toEqual(['North St', 'East Hwy']);
    expect(facing(square(40, 60, 140, 100), block, two)).toEqual(['East Hwy', 'North St']);
    expect(facing(square(100, 60, 140, 100), block, two)).toEqual(['East Hwy']);
    // inside the block, and on the street without a name
    expect(facing(square(80, 160, 120, 200), block, two)).toEqual([]);
    expect(facing(square(120, 160, 180, 200), block, two)).toEqual([]);
  });

  it('can change along one street', () => {
    const bend = readStreets([[26, [0, 0, 1000, 0, 1000, 1000]]], { names: ['South Dr', 'East Dr'], ways: [[0, 1]] });
    expect(bend.map((s) => s[2])).toEqual(['South Dr', 'East Dr']);
  });
});

describe('a main street', () => {
  it('is not a narrow street in line with a wide one', () => {
    const names = [['North St', [0, 90]]];
    expect(nameOf([0, 500], [0, 900], 50, names)).toBe('North St');
    expect(nameOf([0, 500], [0, 900], 26, names)).toBeUndefined();
    expect(nameOf([30, 500], [30, 900], 50, names)).toBeUndefined();
  });
});

describe('the address of a lot', () => {
  it('is always one of the real ones on that lot, never made up', () => {
    const all = lots(P).map((c) => [c, address(c)]).filter(([, a]) => a);
    expect(all.length).toBeGreaterThan(400);
    for (const [c, a] of all) {
      const here = known.addresses.filter((p) => c.foot.some((f) => inside(f, p))).map(([, , no, k]) => `${no} ${known.names[k]}`);
      expect(here, `lot ${c.id}`).toContain(a);
    }
  });

  const some = (names, addresses) => ({ names, addresses }),
    lot = square(0, 0, 100, 100);

  it('is the middle one on the street with the most, from the set of numbers that street has more of', () => {
    const k = some(['North St', 'East Hwy'], [[10, 10, '44', 0], [20, 10, '40', 0], [30, 10, '42', 0], [40, 10, '2171', 0], [50, 10, '9', 1], [500, 10, '50', 0]]);
    expect(addressOn(lot, ['East Hwy', 'North St'], k)).toBe('42 North St');
    expect(addressOn(lot, ['East Hwy'], k)).toBe('9 East Hwy');
    // where only the other set is there, that one is right
    expect(addressOn(lot, ['North St'], some(['North St'], [[10, 10, '2171', 0], [500, 10, '50', 0], [600, 10, '52', 0]]))).toBe('2171 North St');
  });

  it('counts a part of a street, like South Hewlett Ave', () => {
    const k = some(['Hewlett Ave', 'South Hewlett Ave'], [[10, 10, '38', 1]]);
    expect(addressOn(lot, ['Hewlett Ave'], k)).toBe('38 South Hewlett Ave');
  });

  it('is nothing where the lot faces another street, or has more than one to choose from inside a block', () => {
    const k = some(['North St', 'East Hwy'], [[10, 10, '44', 0]]);
    expect(addressOn(lot, ['East Hwy'], k)).toBeNull();
    expect(addressOn(lot, [], k)).toBe('44 North St');
    expect(addressOn(lot, [], some(['North St'], [[10, 10, '44', 0], [20, 10, '46', 0]]))).toBeNull();
    expect(addressOn(square(200, 0, 300, 100), ['North St'], k)).toBeNull();
  });
});

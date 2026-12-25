import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { apart, headingOf, nextUp, onRing, streetsUp, toMap } from '../../src/view/north.js';
import { toLatLon } from '../../src/view/place.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../../src/data/${f}.json`, import.meta.url))),
  { turn, ways } = read('design'),
  { names, ways: known } = read('streets');
/** The west and the east end of a street of the board, in the design's axes, in ft. */
const ends = (name) => {
  const pts = ways.filter((_, i) => names[known[i]] === name).flatMap(([, flat]) => [[flat[0] / 10, flat[1] / 10], [flat.at(-2) / 10, flat.at(-1) / 10]]);
  return [pts.reduce((a, b) => (b[0] < a[0] ? b : a)), pts.reduce((a, b) => (b[0] > a[0] ? b : a))];
};

describe('north', () => {
  it('has Sunrise Hwy end farther north in the east than it starts in the west', () => {
    const drawn = ends('Sunrise Hwy'),
      [west, east] = drawn.map((p) => toMap(turn, p));
    expect(drawn[1][1]).toBe(drawn[0][1]); // the board itself has it straight across
    expect(east[0]).toBeGreaterThan(west[0] + 3000);
    expect(east[1]).toBeGreaterThan(west[1] + 1000);
    expect(toLatLon(east).lat).toBeGreaterThan(toLatLon(west).lat);
    expect((Math.atan2(east[1] - west[1], east[0] - west[0]) * 180) / Math.PI).toBeCloseTo(17.08, 1);
  });

  it('tells the heading of a view, clockwise from true north', () => {
    // a step in the scene is [east, south]
    expect([[0, -1], [1, 0], [0, 1], [-1, 0]].map(headingOf)).toEqual([0, 90, 180, 270]);
    expect(apart(350, 10)).toBe(20);
    expect(apart(10, 350)).toBe(-20);
    expect(Math.abs(apart(0, 180))).toBe(180);
  });

  it('goes to true north first, and from there to the streets', () => {
    const s = streetsUp(turn);
    expect(s).toBeCloseTo(342.92, 2);
    expect(nextUp(45, s)).toBe(0);
    expect(nextUp(0, s)).toBe(s);
    expect(nextUp(359.9, s)).toBe(s);
    expect(nextUp(s, s)).toBe(0);
  });

  it('puts north and the sun on the ring as the view turns', () => {
    expect(onRing(0, 0)).toBe(0);
    expect(onRing(0, 90)).toBe(270); // looking east, north is on the left
    expect(onRing(180, 90)).toBe(90); // and the sun at noon on the right
  });
});

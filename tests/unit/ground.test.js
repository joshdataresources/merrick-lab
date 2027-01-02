import { describe, expect, it } from 'vitest';
import { inside } from '../../src/layout/edits.js';
import { libraryParking } from '../../src/layout/library.js';
import { data, lotAt, opened } from './helpers.js';

const pairs = (r) => Array.from({ length: r.length / 2 }, (_, i) => [r[i * 2] / 10, r[i * 2 + 1] / 10]),
  land = Object.fromEntries(Object.entries(data.land).map(([k, polys]) => [k, polys.map((p) => p.map(pairs))])),
  /** What is on the ground at a place. */
  at = (p) => Object.keys(land).filter((k) => land[k].some((q) => inside(q, p)));

describe('the streets', () => {
  it('meet: Narwood Ave runs into Merrick Ave', () => {
    for (const x of [0, 10, 25, 40, 55]) for (const y of [-850, -836, -822]) expect(at([x, y]), `${x}, ${y}`).toEqual(['road']);
    // no lot is in the way, and the traffic knows
    expect(lotAt(opened().P, [40, -836])).toBeUndefined();
    const on = data.ways.filter(([, l]) => Math.abs(l[1] + 8340) < 60 && Math.abs(l.at(-1) + 8340) < 60).flatMap(([, l]) => [l[0], l.at(-2)]);
    expect(Math.min(...on) / 10).toBeLessThan(-15);
  });

  it('let cars into the drive in front of the school at both ends', () => {
    for (const y of [885, 895, 905, 1142, 1152, 1162]) {
      for (const x of [0, 9, 20, 27]) expect(at([x, y]), `${x}, ${y}`).toEqual(['road']);
      expect(at([y < 1000 ? 34 : 45, y]), `${y}`).toEqual(['drive']);
    }
  });
});

describe('the sidewalks', () => {
  const walked = (p) => at(p).some((k) => ['walk', 'bike', 'ramp'].includes(k));

  it('have no holes where the model has a driveway to nowhere', () => {
    for (const p of [[-61, -612], [-54, -612], [-49, -612], [402, -262], [430, -282], [464, -275], [8, -544], [9.5, -282.5]]) expect(walked(p), `${p}`).toBe(true);
  });

  it('are on both sides of the street by the school fields and of the short one by the tracks', () => {
    // farther north the lots of the plan go over the street
    for (let y = 805; y < 1280; y += 25) expect(walked([724, y]), `${y}`).toBe(true);
    for (let y = -270; y < -185; y += 10) expect(walked([-709, y]), `${y}`).toBe(true);
  });

  it('keep the bike path in one piece past the end of the drive that is not there any more', () => {
    for (const y of [1200, 1243, 1300]) expect(at([9, y]), `${y}`).toEqual(['bike']);
    for (const y of [-650, -612, -590]) expect(at([-54, y]), `${y}`).toEqual(['bike']);
  });
});

describe('the parking of the library', () => {
  const spaces = Array.from({ length: data.parking.at.length / 4 }, (_, i) => data.parking.at.slice(i * 4, i * 4 + 4)).map(([x, y, dx, dy]) => ({ at: [x / 10, y / 10], nose: [dx, dy] }));

  it('has painted spaces on both of its lots, each on asphalt from end to end', () => {
    const [far, near] = [spaces.filter((s) => s.at[1] > -810), spaces.filter((s) => s.at[1] < -860)];
    expect(far.length).toBeGreaterThan(12);
    expect(near.length).toBeGreaterThan(3);
    expect(far.length + near.length).toBe(spaces.length);
    for (const { at: [x, y], nose: [a, b] } of spaces)
      for (const k of [-8.5, 8.5]) for (const s of [-4, 4]) expect(['road', 'drive']).toContain(at([x + a * k - b * s, y + b * k + a * s])[0]);
  });

  it('has room to drive between them, and lines around each', () => {
    for (const a of spaces) for (const b of spaces) if (a !== b) expect(Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1])).toBeGreaterThan(8.9);
    expect(data.parking.p.length).toBeGreaterThan(spaces.length);
  });

  it('is on a lot that can still be built on', () => {
    const lot = lotAt(opened().P, spaces[0].at);
    expect(lot).toMatchObject({ zone: 'public' });
    expect(lot.held).toBeUndefined();
    // then the lines and the cars go with it, and those beside the library stay
    const all = libraryParking(data.parking, opened().P),
      built = opened({ do: 'zone', ids: [lot.id], to: 'T5' }),
      left = libraryParking(data.parking, built.P);
    expect(lotAt(built.P, spaces[0].at).zone).toBe('T5');
    expect(all.spaces).toHaveLength(spaces.length);
    expect(left.spaces.length).toBeGreaterThan(3);
    expect(left.spaces.every((s) => s.at[1] < -860 && !s.lot)).toBe(true);
    expect(left.lines.length).toBeLessThan(all.lines.length);
  });

  it('is there with the Blender design on the board too', () => {
    expect(libraryParking(data.parking, opened({ do: 'blender' }).P).spaces).toHaveLength(spaces.length);
  });
});

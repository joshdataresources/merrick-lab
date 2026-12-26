import { describe, expect, it } from 'vitest';
import { pairs } from '../../src/layout/clip.js';
import { ground, roadsFrom } from '../../src/life/roads.js';
import { feet, wear } from '../../src/look/wear.js';
import { data } from './helpers.js';

const shapes = (k) => data.land[k].map((p) => p.map(pairs)),
  road = ground(shapes('road')),
  walk = ground([...shapes('walk'), ...shapes('bike'), ...shapes('brick')]),
  frame = data.base.map((v) => v / 10),
  roads = roadsFrom(data.ways, frame, road),
  marks = wear(roads, shapes('road'), { road, walk, frame }),
  of = (...kinds) => marks.filter((m) => kinds.includes(m.kind)),
  /** The corners of a mark: both sides at both ends. */
  corners = ({ strip }) => [strip[0], strip[strip.length - 1]].flatMap(([a, b, c, d]) => [[a, b], [c, d]]);

describe('the wear of the streets', () => {
  it('is the same every time', () => {
    expect(wear(roads, shapes('road'), { road, walk, frame })).toEqual(marks);
  });

  it('has every kind, and only faintly: a patch every few hundred feet, not at every step', () => {
    for (const k of ['track', 'patch', 'crack', 'cover', 'gutter', 'curb']) expect(of(k).length, k).toBeGreaterThan(20);
    const long = roads.lanes.reduce((a, l) => a + l.len, 0);
    expect(long / of('patch').length).toBeGreaterThan(120);
    expect(long / of('patch').length).toBeLessThan(500);
  });

  it('keeps patches, cracks and covers on the asphalt', () => {
    for (const m of of('patch', 'crack', 'cover')) for (const p of corners(m)) expect(road(p), `${m.kind} at ${p.map(Math.round)}`).toBe(true);
  });

  it('runs the tracks of the tires down the lanes', () => {
    expect(of('track').length).toBeGreaterThanOrEqual(roads.lanes.length);
    for (const l of roads.lanes) expect(of('track').some(({ strip: [s] }) => Math.hypot((s[0] + s[2]) / 2 - l.pts[0][0], (s[1] + s[3]) / 2 - l.pts[0][1]) < 0.1)).toBe(true);
  });

  it('puts the curb on the sidewalk side of the edge, and the dirt on the other', () => {
    const inside = (m, k) => {
      const [a, b] = m.strip.slice(0, 2),
        at = [0, 1].map((i) => (a[i + k] + b[i + k]) / 2);
      return at;
    };
    const curbs = of('curb'),
      right = curbs.filter((m) => walk(inside(m, 2)) && !road(inside(m, 2)));
    expect(right.length / curbs.length).toBeGreaterThan(0.97);
    const dirt = of('gutter');
    expect(dirt.filter((m) => road(inside(m, 2))).length / dirt.length).toBeGreaterThan(0.97);
  });

  it('is half a foot of curb, and no wider at a corner than a sharp one makes it', () => {
    for (const { strip } of of('curb')) for (const [a, b, c, d] of strip) {
      expect(Math.hypot(a - c, b - d)).toBeGreaterThan(0.5);
      expect(Math.hypot(a - c, b - d)).toBeLessThan(1.5);
    }
  });

  it('stays light enough to draw', () => {
    expect(marks.reduce((a, m) => a + (m.strip.length - 1) * 2, 0)).toBeLessThan(40000);
  });
});

describe('the foot of a tree', () => {
  const paved = ([x, y]) => x > 0 && x < 7 && y > -40 && y < 40,
    street = ([x]) => x < 0 && x > -40,
    on = { paved, street };
  it('is soil in a sidewalk, no wider than there is room for', () => {
    const [wide, near] = feet([[3.5, 0, 0.8, 12], [1.9, 20, 0.8, 12]], on);
    expect([wide.kind, near.kind]).toEqual(['pit', 'pit']);
    for (const m of [wide, near]) for (const p of corners(m)) expect(paved(p)).toBe(true);
    // it is narrower where the tree is close to the curb, and as long as the others
    const across = ({ strip: [a] }) => a[0] - a[2];
    expect(across(near)).toBeLessThan(across(wide));
    expect(near.strip[1][4]).toBeCloseTo(wide.strip[1][4], 0);
    expect(wide.h).toBe(0.8);
  });
  it('is not there where the sidewalk is too narrow', () => {
    expect(feet([[0.9, 0, 0.8, 12]], { paved: ([x]) => x > 0 && x < 1.8, street })).toEqual([]);
  });
  it('finds room in the real sidewalks for most of the trees in them', () => {
    const real = ground(['walk', 'brick', 'paving'].flatMap(shapes)),
      trees = Array.from({ length: data.trees.length / 5 }, (_, i) => data.trees.slice(i * 5, i * 5 + 4)).filter(real);
    expect(trees.length).toBeGreaterThan(100);
    expect(feet(trees, { paved: real, street }).length / trees.length).toBeGreaterThan(0.8);
  });
  it('is not there on asphalt, where the design has a tree at the edge of a street', () => {
    expect(feet([[-2, 0, 0, 12]], on)).toEqual([]);
  });
  it('is a ring of mulch on grass, bigger under a bigger tree', () => {
    const [a, b] = feet([[50, 0, 0, 12], [80, 0, 0, 22]], on);
    expect([a.kind, b.kind]).toEqual(['mulch', 'mulch']);
    expect(b.strip[1][4]).toBeGreaterThan(a.strip[1][4]);
  });
});

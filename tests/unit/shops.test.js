import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

vi.mock('../../src/three-global.js', () => ({ default: THREE }));
vi.mock('../../src/scene/materials.js', () => ({ C: {} }));
vi.mock('../../src/scene/grain.js', () => ({ textured: (m) => m }));
vi.mock('../../src/look/trees.js', () => ({ leafyTrees: () => null }));
const { STYLES } = await import('../../src/look/facade.js');
const { acc } = await import('../../src/scene/geometry.js');
const { pushShops } = await import('../../src/scene/shops.js');

const { shop } = STYLES.common,
  WALK = 0.8,
  HIGH = 14;
const poly = [[[0, 0], [90, 0], [90, 60], [0, 60]], [[30, 20], [30, 40], [60, 40], [60, 20]]]; // prettier-ignore
const build = (id = 7, p = poly, style = STYLES.common) => {
  const by = {};
  pushShops((k) => (by[k] = by[k] || acc()), p, 0, HIGH, { id, style, wall: 'wall', glass: 'glass', walk: WALK, roof: true });
  return by;
};
/** Each window and door: whether it is a door, and how high its glass starts. */
const panes = (A) => Array.from({ length: A.p.length / 12 }, (_, i) => ({ door: A.bay[i * 8] < 0, low: A.p[i * 12 + 1] }));
/** The triangles of a material: their corners, and which way they face, from the corners and as they were told. */
const triangles = (A) =>
  Array.from({ length: A.ix.length / 3 }, (_, t) => {
    const c = A.ix.slice(t * 3, t * 3 + 3).map((i) => new THREE.Vector3(...A.p.slice(i * 3, i * 3 + 3)));
    return { c, turn: c[1].clone().sub(c[0]).cross(c[2].clone().sub(c[0])).normalize(), n: new THREE.Vector3(...A.n.slice(A.ix[t * 3] * 3, A.ix[t * 3] * 3 + 3)) };
  });

describe('the ground floor with shops', () => {
  const by = build();

  it('stays inside its block: not past the outline, not into the courtyard, not above the floor', () => {
    for (const A of Object.values(by))
      for (let i = 0; i < A.p.length; i += 3) {
        const [x, y, z] = [A.p[i], A.p[i + 1], -A.p[i + 2]];
        expect(x > -0.001 && x < 90.001 && z > -0.001 && z < 60.001).toBe(true);
        expect(x > 30.001 && x < 59.999 && z > 20.001 && z < 39.999).toBe(false);
        expect(y > -0.001 && y < HIGH + 0.001).toBe(true);
      }
  });

  it('shows every face to the outside', () => {
    for (const A of Object.values(by)) for (const { turn, n } of triangles(A)) expect(turn.dot(n)).toBeGreaterThan(0.99);
  });

  it('has a ledge to sit on under every window, and a door that goes down to the sidewalk', () => {
    const flat = triangles(by.stone).filter((t) => t.n.y > 0.99),
      glass = panes(by.glass),
      doors = glass.filter((g) => g.door),
      windows = glass.filter((g) => !g.door);
    expect(doors.length).toBeGreaterThan(5);
    expect(windows.length).toBeGreaterThan(doors.length);
    for (const g of glass) expect(g.low).toBeCloseTo(g.door ? WALK : WALK + shop.seat, 6);
    expect(flat).toHaveLength(windows.length * 2);
    for (const t of flat) for (const c of t.c) expect(c.y).toBeCloseTo(WALK + shop.seat, 6);
  });

  it('is found by a tap on any part of it, also when it was made before for another number', () => {
    const again = build(12);
    for (const k in by) {
      expect(by[k].own).toEqual(Array(by[k].ix.length / 3).fill(7));
      expect(again[k].own).toEqual(Array(by[k].ix.length / 3).fill(12));
      expect(again[k].p).toEqual(by[k].p);
    }
  });
});

describe('a ground floor of glass, with no ledge', () => {
  const by = build(7, poly, STYLES.office),
    glass = panes(by.glass);

  it('has glass from the sidewalk up, no stone to sit on, and a floor in front of every opening', () => {
    expect(glass.filter((g) => g.door).length).toBeGreaterThan(3);
    expect(glass.filter((g) => !g.door).length).toBeGreaterThan(10);
    for (const g of glass) expect(g.low).toBeCloseTo(WALK, 6);
    expect(triangles(by.stone).filter((t) => t.n.y > 0.99)).toHaveLength(0);
    const floor = triangles(by.paving).filter((t) => t.n.y > 0.99);
    expect(floor).toHaveLength(glass.length * 2);
    for (const t of floor) for (const c of t.c) expect(c.y).toBeCloseTo(WALK, 6);
  });

  it('shows every face to the outside', () => {
    for (const A of Object.values(by)) for (const { turn, n } of triangles(A)) expect(turn.dot(n)).toBeGreaterThan(0.99);
  });
});

it('counts its walls in windows, the sides of the openings too, so each house front keeps its color', () => {
  const { wall } = build(7, poly, STYLES.townhouses),
    upright = Array.from({ length: wall.bay.length / 2 }, (_, i) => i).filter((i) => wall.n[i * 3 + 1] === 0),
    spacing = new Set(upright.map((i) => -wall.bay[i * 2]));
  // the outline is 90 by 60 ft and the courtyard 30 by 20: 10, 6, 4 and 2 windows
  expect([...spacing].sort()).toEqual([10, 7.5, 9]);
});

describe('a floor of shops above the ground', () => {
  const by = {};
  pushShops((k) => (by[k] = by[k] || acc()), poly, 25, 37, { id: 3, style: STYLES.common, wall: 'wall', glass: 'glass', walk: 25, roof: false, doors: false });

  it('has shop windows, no doors, and stays in its floor', () => {
    expect(by.glass.ix.length).toBeGreaterThan(0);
    expect(panes(by.glass).some((g) => g.door)).toBe(false);
    for (const g of panes(by.glass)) expect(g.low).toBeCloseTo(25 + shop.seat, 6);
    for (const A of Object.values(by)) for (let i = 1; i < A.p.length; i += 3) expect(A.p[i] > 24.999 && A.p[i] < 37.001).toBe(true);
  });

  it('leaves the ground floor on the same outline as it was', () => {
    const again = build();
    expect(panes(again.glass).some((g) => g.door)).toBe(true);
    for (const k in again) for (let i = 1; i < again[k].p.length; i += 3) expect(again[k].p[i]).toBeLessThan(HIGH + 0.001);
  });
});

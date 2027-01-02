// Parking that looks like the building it is in, and a deck that looks like its neighbor (the user, 2026-12-25).
import { describe, expect, it } from 'vitest';
import START from '../../src/data/start.json';
import { opening, show, step } from '../../src/layout/board.js';
import { inside } from '../../src/layout/edits.js';
import { GATE } from '../../src/layout/gate.js';
import { dressing, frameOf } from '../../src/look/decks.js';
import { airOf, FACADES, parkWindow, shopStyle, SLATS, STYLES } from '../../src/look/facade.js';
import { lookOf, neighborOf } from '../../src/look/match.js';
import { board, on, solid, written } from './helpers.js';

const start = START.changes.reduce(step, opening(board)),
  town = (S) => ({ P: show(S).P, blocks: board.blocks }),
  look = (S, id, floor = 0) => {
    const { P } = show(S);
    return lookOf(P[id], P[id].layers[floor], town(S));
  },
  P0 = show(start).P,
  tall = on(P0).filter((x) => !x.deck && !x.lot && !x.up && x.cells.length && x.floors > 3),
  decks = on(P0).filter((x) => x.deck);
const { base, slab } = STYLES.common.deck;

describe('the frame around the opening for cars in a matching wall', () => {
  it('stands out from the wall, as wide as the opening leaves for it, with a stone beam where the shops have one', () => {
    const poly = [[[0, 0], [100, 0], [100, 60], [0, 60]]],
      gate = { line: [[38, 0], [62, 0]], n: [0, -1], wide: 24 },
      { deep, out } = FACADES.windows;
    expect(out).toBeGreaterThan(0.2);
    for (const name of Object.keys(STYLES)) {
      const { lintel } = shopStyle(name).shop,
        made = frameOf(poly, gate, 8.4, { name: 'wall', deep, set: -out, lintel }),
        front = made.filter((b) => b.name !== 'inside'),
        xs = front.flatMap((b) => b.ring.map((p) => p[0]));
      expect(new Set(front.map((b) => b.name)), name).toEqual(new Set(lintel ? ['wall', 'deckstone'] : ['wall']));
      expect(Math.min(...front.flatMap((b) => b.ring.map((p) => p[1]))), name).toBeLessThanOrEqual(-out);
      expect(Math.min(...front.flatMap((b) => b.ring.map((p) => p[1]))), name).toBeGreaterThan(-1);
      expect(Math.min(...xs), name).toBeGreaterThan(38 - GATE.jamb - 0.5);
      // it never reaches down into the way in, and stays under the windows of the next floor
      for (const b of front) if (b.ring.some((p) => p[0] > 38.1 && p[0] < 61.9)) expect(b.y0, name).toBeGreaterThanOrEqual(8.4);
      expect(Math.max(...front.map((b) => b.y1)), name).toBeLessThan(11.4);
    }
  });
});

describe('the earlier look of a parking floor that matches its building', () => {
  it('stand where the windows above are, as wide, with the same top and no higher', () => {
    for (const [name, s] of Object.entries(STYLES))
      for (const high of [10, 11.4, 14]) {
        const { w, low, top } = parkWindow(s, high);
        expect(w, name).toBe(Math.min(s.window.w, s.bay));
        expect(top, name).toBe(Math.min(s.window.sill + s.window.h, high - 1));
        // solid up to the height of a headlight, inside the opening too
        expect(low, name).toBe(Math.max(base, s.window.sill));
        expect(top - low, name).toBeGreaterThan(4);
      }
  });

  it('are filled the way their style is, and the card can say how open that is', () => {
    expect(Object.fromEntries(Object.entries(STYLES).map(([k, s]) => [k, s.park.fill]))).toEqual(Object.fromEntries(Object.keys(STYLES).map((k) => [k, { townhouses: 'screen', office: 'glass', apartments: 'louvers' }[k] ?? (k.startsWith('glass') ? 'glass' : 'grille')])));
    for (const [name, s] of Object.entries(STYLES)) {
      const air = airOf('windows', 11.4, s),
        { w, low, top } = parkWindow(s, 11.4);
      expect(s.park.free, name).toBeGreaterThan(0.3);
      expect(air, name).toBeCloseTo(((w === s.bay ? w - 2 * s.window.frame : w) * (top - low) * s.park.free) / (s.bay * 11.4), 6);
      expect(air, name).toBeGreaterThan(0.08);
    }
    // only the glass one has room for enough air at the size of its windows
    expect(airOf('windows', 11.4, STYLES.office)).toBeGreaterThanOrEqual(0.2);
    for (const k of ['common', 'townhouses', 'apartments']) expect(airOf('windows', 11.4, STYLES[k]), k).toBeLessThan(0.2);
  });

  it('take no more room inside than the wall is thick', () => {
    expect(FACADES.windows.deep).toBeLessThan(1);
    expect(slab).toBeGreaterThan(1);
  });
});

describe('parking that matches its building', () => {
  const HIGH = 11.4,
    box = [[[0, 0], [200, 0], [200, 120], [0, 120]]],
    two = [{ y0: 0, y1: HIGH }, { y0: HIGH, y1: 2 * HIGH }],
    made = (style, slats = 'horizontal') => dressing(box, two, 'match', { street: true, style, slats }),
    // what stands along the front, from left to right
    front = (d) => d.boxes.filter((b) => b.ring.every(([, y]) => y < FACADES.match.deep + 0.01)).map((b) => ({ ...b, x0: Math.min(...b.ring.map((p) => p[0])), x1: Math.max(...b.ring.map((p) => p[0])) }));

  it('has columns and beams of the wall of the building, and only the slats and the sills are of anything else', () => {
    for (const [name, s] of Object.entries(STYLES)) {
      const d = made(name);
      expect(new Set(d.boxes.map((b) => b.name)), name).toEqual(new Set(s.window.sills ? ['wall', 'deckstone'] : ['wall']));
      expect(new Set(d.slats.map((b) => b.name)), name).toEqual(new Set(['deckslat']));
    }
  });

  it('has openings much wider than a window, and none of them has a window in it', () => {
    for (const [name, s] of Object.entries(STYLES)) {
      const cols = front(made(name)).filter((b) => b.y1 - b.y0 > HIGH && b.x1 - b.x0 < 10).sort((a, b) => a.x0 - b.x0),
        gaps = cols.slice(1).map((b, i) => b.x0 - cols[i].x1).filter((g) => g > 0.5);
      expect(gaps.length, name).toBeGreaterThan(5);
      expect(Math.min(...gaps), name).toBeGreaterThan(1.5 * Math.min(s.window.w, s.bay));
      expect(Math.min(...gaps), name).toBeGreaterThan(9);
      // all of them as wide as each other, and in line on both floors
      expect(Math.max(...gaps) - Math.min(...gaps), name).toBeLessThan(2);
    }
  });

  it('fills every opening with slats, from the base to the beam and from column to column', () => {
    for (const slats of Object.keys(SLATS)) {
      const d = made('common', slats),
        at = d.slats.filter(({ pts }) => pts.every(([, y]) => y < FACADES.match.deep));
      for (const { y0, y1 } of two) {
        const some = at.filter(({ pts }) => pts.every((p) => p[2] >= y0 && p[2] <= y1)).flatMap((b) => b.pts);
        expect(Math.min(...some.map((p) => p[2])), slats).toBeCloseTo(y0 + base, 6);
        expect(Math.max(...some.map((p) => p[2])), slats).toBeCloseTo(y1 - FACADES.match.head, 6);
      }
      // each piece is flat, and says which way it looks
      for (const { pts, n } of at) {
        expect(Math.hypot(...n)).toBeCloseTo(1, 6);
        for (const p of pts) expect(Math.abs(p.reduce((t, v, i) => t + (v - pts[0][i]) * n[i], 0))).toBeLessThan(1e-6);
      }
      // the ones that lie flat go along the wall, the ones that stand go up, and the others go both ways
      const edge = at.filter(({ n }) => Math.abs(n[1]) > 0.99),
        span = (k) => Math.max(...edge.map(({ pts }) => Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k]))));
      expect([span(0) > 9, span(2) > 5], slats).toEqual({ horizontal: [true, false], vertical: [false, true], angled: [false, true] }[slats]);
    }
  });

  it('takes no more room than there is in front of the posts inside', () => {
    const { deep, set, slat } = FACADES.match,
      { post } = STYLES.common.deck;
    expect(set + slat.deep).toBeCloseTo(deep, 6);
    // their middle is as far from the outline as they are wide
    expect(deep).toBeLessThan(post / 2);
  });

  it('goes down to the ground on the street, and is in line with the wall under it higher up', () => {
    const d = made('common');
    expect(Math.min(...d.boxes.map((b) => b.y0))).toBe(0);
    const up = dressing(box, two.slice(1), 'match', { street: false, style: 'common' }),
      low = front(up).filter((b) => b.y0 === HIGH);
    expect(low.length).toBeGreaterThan(0);
    for (const b of low) expect(Math.min(...b.ring.map((p) => p[1]))).toBe(0);
  });
});

describe('what is around the parking', () => {
  const [b] = tall,
    SLAT = { slats: 'horizontal' },
    park = { do: 'stack', id: b.id, shops: false, parking: 1 };

  it('is the wall of the building itself, in its own style and colors, until another one is picked', () => {
    const S = step(start, { ...park, ...SLAT }),
      own = (style) => ({ kind: 'match', style, seed: b.id, slats: 'horizontal' });
    expect(look(S, b.id)).toEqual(own('common'));
    for (const to of ['townhouses', 'office', 'apartments']) expect(look(step(S, { do: 'style', id: b.id, to }), b.id)).toEqual(own(to));
    expect(look(step(S, { do: 'slats', id: b.id, to: 'angled' }), b.id)).toEqual({ ...own('common'), slats: 'angled' });
    expect(look(step(S, { do: 'front', id: b.id, to: 'plants' }), b.id)).toEqual({ kind: 'plants' });
    // as it was drawn before there were slats
    expect(look(step(start, park), b.id)).toEqual({ kind: 'windows', style: 'common', seed: b.id });
  });

  it('can be another one on each parking floor', () => {
    const S = [{ do: 'stack', id: b.id, shops: true, parking: 2, ...SLAT }, { do: 'front', id: b.id, to: 'fins', at: 1 }].reduce(step, start);
    expect([1, 2].map((l) => look(S, b.id, l).kind)).toEqual(['match', 'fins']);
    // parts of one floor have the same one
    const { layers, ...rest } = show(S).P[b.id],
      parts = { ...rest, layers: layers.flatMap((l) => (l.use === 'parking' ? [l, { ...l }] : [l])) };
    expect(parts.layers.filter((l) => l.use === 'parking').map((l) => lookOf(parts, l, town(S)).kind)).toEqual(['match', 'match', 'fins', 'fins']);
  });

  it('leaves every height, footprint, floor and space as it was', () => {
    const S = step(start, park);
    for (const to of ['brick', 'fins', 'plants', 'panels']) {
      const T = step(S, { do: 'front', id: b.id, to });
      expect(written(show(T).P)).toEqual(written(show(S).P));
      expect(solid(show(T).P[b.id])).toBe(true);
    }
  });

  it('is the own facade of a deck, or the front of the closest building on its block', () => {
    for (const d of decks) {
      expect(look(start, d.id)).toEqual({ kind: 'brick' });
      const S = step(start, { do: 'facade', id: d.id, to: 'neighbors' }),
        n = neighborOf(P0[d.id], town(start));
      expect(look(S, d.id)).toEqual(n ? { kind: 'windows', style: n.style ?? 'common', seed: n.id } : { kind: 'brick' });
      const T = step(start, { do: 'facade', id: d.id, to: 'neighbors', ...SLAT });
      expect(look(T, d.id)).toEqual(n ? { kind: 'match', style: n.style ?? 'common', seed: n.id, slats: 'horizontal' } : { kind: 'brick' });
    }
    expect(decks.some((d) => neighborOf(d, town(start)))).toBe(true);
  });

  it('never takes a building from over the street, another deck or a paved lot', () => {
    const block = (o) => board.blocks.findIndex((r) => inside(r, o.foot[0][0].reduce(([a, c], [x, y], _, r2) => [a + x / r2.length, c + y / r2.length], [0, 0])));
    let some = 0;
    for (const d of decks) {
      const n = neighborOf(d, town(start));
      if (!n) continue;
      some++;
      expect([n.deck, n.lot, n.cell].some(Boolean)).toBe(false);
      expect(block(n)).toBe(block(d));
    }
    expect(some).toBeGreaterThan(0);
  });

  it('follows a neighbor that changes its style, and goes back to brick when nothing is left on the block', () => {
    const d = decks.find((x) => neighborOf(x, town(start))),
      n = neighborOf(d, town(start)),
      S = [{ do: 'facade', id: d.id, to: 'neighbors', ...SLAT }, { do: 'style', id: n.id, to: 'office' }].reduce(step, start);
    expect(look(S, d.id)).toEqual({ kind: 'match', style: 'office', seed: n.id, slats: 'horizontal' });
    let T = S;
    for (let i = 0; i < 60 && neighborOf(show(T).P[d.id], town(T)); i++) T = step(T, { do: 'erase', id: neighborOf(show(T).P[d.id], town(T)).id });
    expect(neighborOf(show(T).P[d.id], town(T))).toBe(null);
    expect(look(T, d.id)).toEqual({ kind: 'brick' });
  });
});

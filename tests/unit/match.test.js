// Parking that looks like the building it is in, and a deck that looks like its neighbor (the user, 2026-12-25).
import { describe, expect, it } from 'vitest';
import START from '../../src/data/start.json';
import { opening, show, step } from '../../src/layout/board.js';
import { inside } from '../../src/layout/edits.js';
import { GATE } from '../../src/layout/gate.js';
import { frameOf } from '../../src/look/decks.js';
import { airOf, FACADES, parkWindow, shopStyle, STYLES } from '../../src/look/facade.js';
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
      { deep, out } = FACADES.match;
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

describe('the openings of a parking floor that matches its building', () => {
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
    expect(Object.fromEntries(Object.entries(STYLES).map(([k, s]) => [k, s.park.fill]))).toEqual({ common: 'grille', townhouses: 'screen', office: 'glass', apartments: 'louvers' });
    for (const [name, s] of Object.entries(STYLES)) {
      const air = airOf('match', 11.4, s),
        { w, low, top } = parkWindow(s, 11.4);
      expect(s.park.free, name).toBeGreaterThan(0.3);
      expect(air, name).toBeCloseTo(((w === s.bay ? w - 2 * s.window.frame : w) * (top - low) * s.park.free) / (s.bay * 11.4), 6);
      expect(air, name).toBeGreaterThan(0.08);
    }
    // only the glass one has room for enough air at the size of its windows
    expect(airOf('match', 11.4, STYLES.office)).toBeGreaterThanOrEqual(0.2);
    for (const k of ['common', 'townhouses', 'apartments']) expect(airOf('match', 11.4, STYLES[k]), k).toBeLessThan(0.2);
  });

  it('take no more room inside than the wall is thick', () => {
    expect(FACADES.match.deep).toBeLessThan(1);
    expect(slab).toBeGreaterThan(1);
  });
});

describe('what is around the parking', () => {
  const [b] = tall,
    park = { do: 'stack', id: b.id, shops: false, parking: 1 };

  it('is the front of the building itself, in its own style and colors, until another one is picked', () => {
    const S = step(start, park);
    expect(look(S, b.id)).toEqual({ kind: 'match', style: 'common', seed: b.id });
    for (const to of ['townhouses', 'office', 'apartments']) expect(look(step(S, { do: 'style', id: b.id, to }), b.id)).toEqual({ kind: 'match', style: to, seed: b.id });
    expect(look(step(S, { do: 'front', id: b.id, to: 'plants' }), b.id)).toEqual({ kind: 'plants' });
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
      expect(look(S, d.id)).toEqual(n ? { kind: 'match', style: n.style ?? 'common', seed: n.id } : { kind: 'brick' });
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
      S = [{ do: 'facade', id: d.id, to: 'neighbors' }, { do: 'style', id: n.id, to: 'office' }].reduce(step, start);
    expect(look(S, d.id)).toEqual({ kind: 'match', style: 'office', seed: n.id });
    let T = S;
    for (let i = 0; i < 60 && neighborOf(show(T).P[d.id], town(T)); i++) T = step(T, { do: 'erase', id: neighborOf(show(T).P[d.id], town(T)).id });
    expect(neighborOf(show(T).P[d.id], town(T))).toBe(null);
    expect(look(T, d.id)).toEqual({ kind: 'brick' });
  });
});

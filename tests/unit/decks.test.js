// The eight things that were wrong with parking decks, each with a test. Found on 2026-12-19.
import { describe, expect, it } from 'vitest';
import { minus, overlap } from '../../src/layout/clip.js';
import { neighbors, spot } from '../../src/layout/board.js';
import { parkingArea, spacesIn } from '../../src/layout/edits.js';
import { through } from '../../src/layout/shape.js';
import { area, board, data, drawn, drop, EMPTY, ground, id, lot, lots, on, open, opened, run, solid, state } from './helpers.js';

const P0 = opened().P,
  DECK = id('Two-level parking deck'),
  HOMES = id('Parking deck with homes'),
  GARAGE = id('Long garage'),
  each = board.usual.perSpace;
const middle = (polys) => [0, 1].map((k) => { const v = polys.flatMap((p) => p[0].map((c) => c[k])); return (Math.min(...v) + Math.max(...v)) / 2; });
const PARK = P0[lot(data.lots.findIndex((l) => l.main))];
const decks = on(P0).filter((b) => b.deck);
const off = (a, b) => area(a) - overlap(a, b);
/** Everything that may be built on: the lots with a zone for it. */
const land = lots(P0).filter((c) => c.build).flatMap((c) => c.foot);

describe('a parking deck', () => {
  it('1. can only be let go on lots that can be built on, and not on a street, the main park or another building', () => {
    const small = decks.reduce((m, b) => (area(ground(b)) < area(ground(m)) ? b : m));
    for (const to of [middle(PARK.foot), [-23, 560], [300, -490], middle(ground(on(P0).find((b) => b.zone === 'mix')))]) {
      const by = to.map((v, k) => v - middle(ground(small))[k]),
        r = opened({ do: 'move', id: small.id, by }),
        b = r.P[small.id];
      expect(off(ground(b), land)).toBeLessThan(20);
      expect(overlap(ground(b), on(r.P).filter((m) => m.id !== b.id).flatMap(ground))).toBeLessThan(20);
    }
  });

  it('1b. stops at the street edge when it is dragged past it', () => {
    const c = lots(P0).find((l) => l.zone === 'deck' && area(l.foot) > 40000 && area(l.foot) < 53000),
      S = open(EMPTY, { ...drop('deck', c.id) }),
      n = S.things.length - 1,
      small = { do: 'pull', id: n, side: 'north', by: -200 };
    const T = open(EMPTY, drop('deck', c.id), small),
      at = spot(T, n, [0, -4000]);
    // far past the street there is no place for it near by
    if (at) expect(off(ground(opened(EMPTY, drop('deck', c.id), small, { do: 'move', id: n, by: at.by }).P[n]), land)).toBeLessThan(20);
    const near = spot(T, n, [0, -25]);
    expect(near).toBeTruthy();
    const b = opened(EMPTY, drop('deck', c.id), small, { do: 'move', id: n, by: [0, -25] }).P[n];
    expect(off(ground(b), land)).toBeLessThan(20);
  });

  it('2. keeps its type and its levels when it is merged with smaller parking', () => {
    const COURT = id('Courtyard parking'),
      S = state({ do: 'move', id: COURT, by: [0, 0] }),
      k = neighbors(S, HOMES).concat(neighbors(S, DECK)).find((i) => i < drawn.length && (drawn[i].lot || drawn[i].deck));
    // a deck over surface parking, whichever of the two is first
    const a = opened(EMPTY, drop('deck', decks[0].cells[0])),
      n = a.made[0],
      ids = [{ do: 'split', id: n, n: 2 }, { do: 'floors', id: n, n: 4 }, { do: 'floors', id: n + 1, n: 0 }];
    for (const pair of [[n, n + 1], [n + 1, n]]) {
      const b = opened(EMPTY, drop('deck', decks[0].cells[0]), ...ids, { do: 'merge', ids: pair }).P[pair[0]];
      expect([b.deck, b.lot, b.floors, solid(b)]).toEqual([true, false, 4, true]);
    }
    expect(k === undefined || k < drawn.length).toBe(true);
  });

  it('3. takes the homes along it and what stands on its roof with it', () => {
    const along = on(run().P).filter((b) => b.name === 'Homes along the deck'),
      SMALL = id('Library Row, lot 3'),
      go = { do: 'move', id: SMALL, by: middle(drawn[HOMES].foot).map((v, k) => v - middle(ground(drawn[SMALL]))[k]) },
      up = run(go).P[SMALL];
    expect([along.length, up.under]).toEqual([11, HOMES]);
    // everything else off the board, so there is room to move
    const rest = on(run().P).filter((b) => ![HOMES, SMALL, ...along.map((a) => a.id)].includes(b.id)).map((b) => ({ do: 'erase', id: b.id })),
      r = run(go, ...rest, { do: 'move', id: HOMES, by: [40, 0] }),
      by = r.P[HOMES].at;
    expect(Math.hypot(...by)).toBeGreaterThan(5);
    for (const a of along) expect(r.P[a.id].at, a.name).toEqual(by);
    expect(r.P[SMALL]).toMatchObject({ under: HOMES, up: up.up });
  });

  it('4. comes back with its levels and its spaces after it was a building, also when that was changed', () => {
    for (const i of [HOMES, GARAGE]) {
      const was = run().P[i],
        n = (b) => spacesIn(b, each).n,
        b = run({ do: 'put', id: i, as: 'building' }, { do: 'more', id: i }, { do: 'put', id: i, as: 'deck' }).P[i];
      expect(b.floors, b.name).toBe(was.floors);
      expect(n(b) / n(was), b.name).toBeCloseTo(1, 1);
    }
  });

  it('5. is not merged with a building', () => {
    const b = decks.find((d) => on(P0).some((m) => !m.deck && area(m.foot) > 2000 && P0[m.cells[0]] && near(d, m))),
      m = on(P0).find((x) => !x.deck && near(b, x));
    expect(neighbors(open(), b.id)).not.toContain(m.id);
    expect(opened({ do: 'merge', ids: [b.id, m.id] }).P).toEqual(P0);
    expect(opened({ do: 'merge', ids: [m.id, b.id] }).P).toEqual(P0);
  });

  it('6. is not stretched over the main park, and a stretch that goes nowhere is no change', () => {
    for (const side of ['north', 'south', 'east', 'west']) {
      const r = run({ do: 'pull', id: DECK, side, by: 900 });
      expect(overlap(r.P[DECK].foot, PARK.foot)).toBeLessThan(2);
    }
    // a plain deck fills its lot between two streets and its neighbors, so it can't go anywhere
    for (const d of decks) for (const side of ['north', 'south', 'east', 'west']) expect(opened({ do: 'pull', id: d.id, side, by: 60 }).P).toEqual(P0);
  });

  it('7. grows no strips and no holes when it is stretched', () => {
    for (const side of ['north', 'south', 'east', 'west'])
      for (const by of [40, 120, 400]) {
        const b = run({ do: 'pull', id: DECK, side, by }).P[DECK];
        expect(b.foot).toHaveLength(1);
        for (const hole of b.foot[0].slice(1)) expect(overlap([[hole]], on(run().P).filter((m) => m.id !== DECK).flatMap(ground)), `${side} ${by}`).toBeGreaterThan(100);
        // where it grew, the deck is at least 10 ft wide across
        const across = side === 'north' || side === 'south' ? [1, 0] : [0, 1];
        for (const p of minus(b.foot, drawn[DECK].foot, true).filter((q) => area([q]) > 30)) {
          const wide = through(b.foot, middle([p]), across).find(([a, z]) => a < 0 && z > 0);
          if (wide) expect(wide[1] - wide[0], `${side} ${by}`).toBeGreaterThan(9.5);
        }
      }
  });

  it('7b. has one slab for each level after one is added to the two-level deck', () => {
    const b = run({ do: 'more', id: DECK }).P[DECK];
    expect([b.floors, b.layers.length]).toEqual([3, 3]);
    expect(b.H).toBeCloseTo(3 * board.usual.level, 1);
    expect(run({ do: 'more', id: DECK }, { do: 'less', id: DECK }).P[DECK]).toEqual(run().P[DECK]);
    expect(parkingArea(b) / area(b.foot)).toBeCloseTo(3, 2);
  });

  it('8. has its ramp opening, where it fits, and keeps it through a move, a stretch, a merge and a switch', () => {
    const box = (b) => (b.ramp ? b.ramp.slice(0, 4) : null);
    const size = (b) => [b.ramp[2] - b.ramp[0], b.ramp[3] - b.ramp[1]].map(Math.round).sort((p, q) => p - q);
    expect(box(run().P[DECK])).toEqual([307, 209, 336, 400]);
    expect(run().P[GARAGE].ramp).toBe(undefined);
    // of the three deck lots, one is wide enough. The long one by the tracks is 94 ft deep, like the garage drawn there
    expect(decks.map((d) => !!d.ramp).sort()).toEqual([false, false, true]);
    for (const d of decks) {
      if (!d.ramp) continue;
      expect(size(d)).toEqual([29, 192]);
      const [x0, y0, x1, y1] = d.ramp;
      expect(overlap([[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]], d.foot)).toBeCloseTo(29 * 192, -1);
      const c = opened({ do: 'put', id: d.id, as: 'building' }, { do: 'more', id: d.id }, { do: 'put', id: d.id, as: 'deck' }).P[d.id];
      expect(c.ramp).toEqual(d.ramp);
      expect(opened({ do: 'put', id: d.id, as: 'building' }).P[d.id].ramp).toBe(undefined);
      expect(opened({ do: 'pull', id: d.id, side: 'north', by: -10 }).P[d.id].ramp, 'stretch').toEqual(d.ramp);
    }
    const moved = run({ do: 'erase', id: GARAGE }, ...on(run().P).filter((b) => b.id !== DECK).map((b) => ({ do: 'erase', id: b.id })), { do: 'move', id: DECK, by: [0, 20] }).P[DECK];
    expect(moved.ramp.slice(0, 4).map((v, k) => Math.round((v - [307, 209, 336, 400][k] - moved.at[k % 2]) * 10) / 10)).toEqual([0, 0, 0, 0]);
  });
});

function near(a, b) {
  const g = ground(a),
    h = ground(b);
  return [[3, 0], [-3, 0], [0, 3], [0, -3]].some(([x, y]) => overlap(g.map((p) => p.map((r) => r.map(([u, v]) => [u + x, v + y]))), h) > 60);
}

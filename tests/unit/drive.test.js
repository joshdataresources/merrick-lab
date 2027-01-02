// A way in for cars on a building with shops on the ground and parking over them (the user, 2027-01-02): it takes a piece of the shop front.
import { describe, expect, it } from 'vitest';
import { layoutOf } from '../../src/layout/start.js';
import known from '../../src/data/streets.json';
import { opening, show, step } from '../../src/layout/board.js';
import { canDrive, GATE, gateOf, hasGate } from '../../src/layout/gate.js';
import { readStreets } from '../../src/layout/streets.js';
import { usesIn } from '../../src/layout/uses.js';
import { shopGrid, shopsOf, shopStyle, STYLES } from '../../src/look/facade.js';
import { board, data, on, written } from './helpers.js';

const streets = readStreets(data.ways, known),
  start = layoutOf(3).reduce(step, opening(board)),
  P = show(start).P,
  town = (S) => ({ P: show(S).P, blocks: board.blocks, streets }),
  mixed = on(P).filter(canDrive),
  drive = (id, on = true) => ({ do: 'drive', id, on });

describe('a car opening in a building', () => {
  it('is possible where parking is over the ground floor, and there on none of the saved board', () => {
    expect(mixed.length).toBeGreaterThan(5);
    expect(mixed.some(hasGate)).toBe(false);
    for (const b of on(P)) if (b.deck || b.lot || b.home) expect(canDrive(b)).toBe(false);
  });

  it('comes and goes, and changes no floor, height or area', () => {
    for (const { id } of mixed) {
      const S = step(start, drive(id)),
        b = show(S).P[id];
      expect(hasGate(b)).toBe(true);
      expect(written(show(S).P)).toEqual(written(P));
      expect(usesIn([b], 300)).toEqual(usesIn([P[id]], 300));
      const back = show(step(S, drive(id, false))).P[id];
      expect(hasGate(back)).toBe(false);
      expect(back.drive).toBeUndefined();
    }
  });

  it('is only for a building with parking, and the way in stays where it is dragged', () => {
    const plain = on(P).find((b) => !b.deck && !b.lot && !b.home && !canDrive(b) && !hasGate(b)).id;
    expect(step(start, drive(plain))).toBe(start);
    const { id } = mixed[0],
      S = step(start, drive(id)),
      g = gateOf(show(S).P[id], town(S)),
      at = [(g.line[0][0] + g.line[1][0]) / 2, (g.line[0][1] + g.line[1][1]) / 2],
      T = step(S, { do: 'gate', id, at });
    expect(step(start, { do: 'gate', id, at })).toBe(start);
    expect(show(T).P[id].gate.map(Math.round)).toEqual(at.map(Math.round));
  });

  it('can come with new parking, which an older change does not say', () => {
    const shop = on(P).find((b) => !b.deck && !b.lot && !b.home && !b.up && b.floors >= 4 && !canDrive(b) && !hasGate(b)),
      stack = { do: 'stack', id: shop.id, shops: true, parking: 1, slats: 'horizontal' };
    expect(hasGate(show(step(start, stack)).P[shop.id])).toBe(false);
    expect(hasGate(show(step(start, { ...stack, drive: true })).P[shop.id])).toBe(true);
  });

  it('keeps its frame clear of the shops, and no shop front narrower than a window is left beside it', () => {
    for (const name of Object.keys(STYLES)) {
      const style = shopStyle(name),
        ring = [[0, 0], [200, 0], [200, 90], [0, 90]],
        line = [[70, 0], [94, 0]],
        wide = GATE.jamb,
        walls = shopsOf(ring, style, true, false, { line, wide }),
        before = shopsOf(ring, style);
      expect(walls.slice(1).map((w) => w.openings)).toEqual(before.slice(1).map((w) => w.openings));
      for (const { from, to } of walls[0].openings) {
        expect(to <= 70 - wide || from >= 94 + wide, `${name} ${from} ${to}`).toBe(true);
        expect(to - from).toBeGreaterThan(2.9);
      }
      expect(walls[0].openings.length).toBeLessThan(before[0].openings.length);
      expect(walls[0].openings.some((o) => o.door)).toBe(true);
      expect(shopGrid(name)).toBe(shopGrid(name));
    }
  });
});

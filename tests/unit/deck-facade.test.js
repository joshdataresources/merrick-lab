// The facades of the parking decks (the user, 2026-12-25): one for each deck, open enough for air, and never past its outline.
import { describe, expect, it } from 'vitest';
import START from '../../src/data/start.json';
import { neighbors, opening, show, step } from '../../src/layout/board.js';
import { minus, overlap, polyArea } from '../../src/layout/clip.js';
import { dressing } from '../../src/look/decks.js';
import { FACADES, facadeOf, STYLES } from '../../src/look/facade.js';
import { area, board, on, written } from './helpers.js';

const start = START.changes.reduce(step, opening(board)),
  decks = on(show(start).P).filter((b) => b.deck),
  id = decks.find((b) => b.ramp).id,
  pick = (to, i = id) => ({ do: 'facade', id: i, to }),
  after = (...ops) => ops.reduce(step, start),
  has = (S, i = id) => facadeOf(show(S).P[i]);

describe('picking a facade for a deck', () => {
  it('starts with brick on every deck, and brings back brick by leaving nothing behind', () => {
    expect(Object.keys(FACADES)).toEqual(['brick', 'fins', 'plants', 'panels']);
    for (const b of decks) expect(facadeOf(b)).toBe('brick');
    expect(step(start, pick('brick'))).toBe(start);
    const S = after(pick('fins'), pick('brick'));
    expect(S.things[id]).toEqual(start.things[id]);
  });

  it('changes that deck and no other, and no height, footprint, level or space', () => {
    for (const to of ['fins', 'plants', 'panels']) {
      const S = after(pick(to));
      expect(has(S)).toBe(to);
      for (const b of decks) if (b.id !== id) expect(has(S, b.id)).toBe('brick');
      expect(written(show(S).P)).toEqual(written(show(start).P));
      expect(S.made).toEqual([id]);
    }
  });

  it('does nothing for a name there is not, for a building, for a lot, or twice', () => {
    const house = on(show(start).P).find((b) => !b.deck && !b.lot).id,
      cell = show(start).P.find((b) => b.cell).id;
    for (const bad of [pick('castle'), pick('constructor'), pick(undefined), pick('fins', house), pick('fins', cell), pick('fins', 99999)]) expect(step(start, bad), JSON.stringify(bad)).toBe(start);
    const S = after(pick('fins'));
    expect(step(S, pick('fins'))).toBe(S);
  });

  it('stays when levels are added and taken out, also the ones from before it was picked', () => {
    const more = { do: 'more', id },
      less = { do: 'less', id };
    for (const ops of [[pick('fins'), more], [pick('fins'), more, less], [more, pick('fins'), less], [less, pick('fins'), more], [more, more, pick('fins'), less, less, less, more], [pick('fins'), { do: 'floors', id, n: 0 }, more]]) {
      const S = after({ do: 'hold', on: false }, ...ops);
      expect(has(S), JSON.stringify(ops)).toBe('fins');
    }
    // picking one is not a change to the levels
    const S = after(more, pick('fins'), less);
    expect(written(show(S).P)).toEqual(written(show(start).P));
  });

  it('comes back when a deck was a building in between, which never shows one', () => {
    const [building, deck] = ['building', 'deck'].map((as) => ({ do: 'put', id, as }));
    for (const ops of [[pick('panels'), building], [pick('panels'), building, { do: 'more', id }]]) {
      const S = after(...ops);
      expect(has(S)).toBe('brick');
      expect(has(step(S, deck))).toBe('panels');
    }
    // and one that was picked after a building became parking
    const b = on(show(start).P).find((x) => !x.deck && !x.lot && !x.up && x.cells.length).id;
    const S = after({ do: 'put', id: b, as: 'deck' }, pick('plants', b), { do: 'put', id: b, as: 'building' });
    expect(written(show(S).P)).toEqual(written(show(start).P));
    expect(has(step(S, { do: 'put', id: b, as: 'deck' }), b)).toBe('plants');
  });

  it('goes to every part of a cut, and a merge keeps the one of the first deck', () => {
    const S = after(pick('fins'), { do: 'split', id, n: 2 });
    expect(S.made).toHaveLength(2);
    for (const i of S.made) expect(has(S, i)).toBe('fins');
    const [a, b] = S.made,
      T = step(S, pick('plants', b));
    expect(neighbors(T, a)).toContain(b);
    expect(has(step(T, { do: 'merge', ids: [a, b] }), a)).toBe('fins');
    expect(has(step(T, { do: 'merge', ids: [b, a] }), b)).toBe('plants');
  });

  it('stays on a plain deck that is drawn again when its lot or its rule changes', () => {
    const plain = opening(board),
      d = on(show(plain).P).find((b) => b.deck && b.fill !== undefined),
      S = [pick('panels', d.id), { do: 'rule', zone: 'deck', set: { start: 3 } }].reduce(step, plain),
      now = S.things[d.id];
    expect([now.floors, now.fill, facadeOf(now)]).toEqual([3, d.fill, 'panels']);
  });
});

const box = (w, d) => [[[0, 0], [w, 0], [w, d], [0, d]]];
const { slab, wall } = STYLES.common.deck;
/** Two upper levels of a deck and its ground level, as high as a new level is. */
const LEVELS = [0, 1, 2].map((i) => ({ y0: i * 11.4, y1: (i + 1) * 11.4 }));
const SHAPES = {
  'a box': box(200, 124),
  'a corner that goes in': [[[0, 0], [160, 0], [160, 60], [70, 60], [70, 130], [0, 130]]],
  'a slanted side': [[[0, 0], [150, 0], [190, 90], [0, 110]]],
  'a courtyard': [box(200, 160)[0], [[60, 50], [60, 100], [140, 100], [140, 50]]],
  'the other way round': [[...box(200, 124)[0]].reverse()],
  ...Object.fromEntries(decks.map((b) => [`deck ${b.id}`, b.foot[0]])),
};

/**
 * How much of the outside wall of a level is open, from the slab it stands on to the next one, looking straight at the long
 * side of a box. The slab is closed, and so is the low wall behind the facade. Leaves count as solid, as plants fill in.
 */
function openShare(kind, level) {
  const w = 200,
    { boxes, panels, vines } = dressing(box(w, 124), LEVELS, kind, { street: true }),
    front = ({ ring }) => ring.every(([, y]) => y < 5),
    span = ({ ring, y0, y1 }) => [Math.min(...ring.map((p) => p[0])), Math.max(...ring.map((p) => p[0])), y0, y1],
    solid = [...boxes, ...vines].filter(front).map(span),
    metal = panels.filter(front).map(span),
    { hole } = FACADES.panels,
    // the holes get bigger and smaller along the wall, and there are none along the edges of a panel
    holes = Math.PI * (hole.size ** 2 + hole.more ** 2 / 4) * 0.87,
    { y0, y1 } = LEVELS[level],
    over = (list, x, y) => list.some(([a, b, c, d]) => x >= a && x <= b && y >= c && y <= d);
  let open = 0,
    all = 0;
  for (let x = 0.05; x < w; x += 0.1)
    for (let y = y0 + 0.05; y < y1; y += 0.1) {
      all++;
      if (y > y1 - slab || (kind !== 'brick' && y < y0 + wall) || over(solid, x, y)) continue;
      open += over(metal, x, y) ? holes : 1;
    }
  return open / all;
}

describe('the facade of a deck', () => {
  it('stays inside the outline and between the ground and the top, on decks of every shape', () => {
    for (const [name, poly] of Object.entries(SHAPES))
      for (const kind of Object.keys(FACADES)) {
        const d = dressing(poly, LEVELS, kind, { street: true });
        expect(d.boxes.length, `${name} ${kind}`).toBeGreaterThan(10);
        for (const { ring, y0, y1 } of [...d.boxes, ...d.panels, ...d.vines]) {
          expect(y0, `${name} ${kind}`).toBeGreaterThanOrEqual(0);
          expect(y1, `${name} ${kind}`).toBeLessThanOrEqual(LEVELS[2].y1 + 1e-6);
          expect(y1).toBeGreaterThan(y0);
          expect(ring.every((p) => p.every(Number.isFinite))).toBe(true);
        }
        const out = minus(d.boxes.map((b) => [b.ring]), [poly], true);
        expect(area(out) / d.boxes.length, `${name} ${kind}`).toBeLessThan(0.05);
      }
  });

  it('leaves the ground level open, where the cars go in', () => {
    for (const kind of Object.keys(FACADES)) {
      const { boxes, panels, vines } = dressing(box(200, 124), LEVELS, kind, { street: true }),
        low = [...boxes, ...panels, ...vines].filter((b) => b.y0 < 11.4 - slab - 0.5),
        // only the piers of the brick one stand there
        front = low.filter((b) => b.ring.every(([, y]) => y < 5)).map((b) => b.ring.map((p) => p[0])),
        wide = front.reduce((s, x) => s + Math.max(...x) - Math.min(...x), 0);
      expect(wide / 200, kind).toBeLessThan(0.25);
      if (kind !== 'brick') expect(low, kind).toEqual([]);
    }
  });

  it('has posts that stand on the curb, so their fronts are not in one plane with it', () => {
    const posts = dressing(box(200, 124), LEVELS, 'brick', { street: true }).boxes.filter((b) => b.name === 'deckbrick' && b.y0 < 5);
    expect(posts.length).toBeGreaterThan(20);
    for (const b of posts) expect(b.y0).toBe(STYLES.common.deck.curb);
  });

  // Codes that follow the national model code count a deck as open when at least 20% of the outside wall of each level is
  it('leaves at least 20% of every level open for air, also with the plants fully grown', () => {
    const share = Object.fromEntries(Object.keys(FACADES).map((k) => [k, openShare(k, 1)]));
    for (const [k, v] of Object.entries(share)) expect(v, k).toBeGreaterThan(0.2);
    expect(share.brick).toBeGreaterThan(0.5);
    // the most open one is the one that every deck starts with
    expect(Math.max(...Object.values(share))).toBe(share.brick);
  });

  it('closes a level that has none under it with a curb, so nobody looks under the floor', () => {
    const poly = box(200, 124),
      [l] = LEVELS.slice(1),
      { boxes } = dressing(poly, [l], 'brick', { street: false }),
      curb = boxes.filter((b) => b.y0 === l.y0 && b.name === 'deckstone');
    expect(curb.reduce((s, b) => s + polyArea([b.ring]), 0) / (2 * (200 + 124))).toBeGreaterThan(1.3);
    expect(overlap(curb.map((b) => [b.ring]), [poly])).toBeGreaterThan(0);
  });

  it('is simpler in a line drawing, with one box where there are many fins, and no rails or leaves', () => {
    const poly = box(200, 124),
      [full, plain] = [false, true].map((coarse) => dressing(poly, LEVELS, 'fins', { street: true, coarse }));
    expect(plain.boxes.length).toBeLessThan(full.boxes.length / 5);
    expect(dressing(poly, LEVELS, 'brick', { street: true, coarse: true }).boxes.some((b) => b.name === 'deckrail')).toBe(false);
    expect(dressing(poly, LEVELS, 'plants', { street: true, coarse: true }).vines).toEqual([]);
  });
});

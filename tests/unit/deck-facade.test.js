// What goes around parking (the user, 2026-12-25): it hides the cars, lets air in, and never goes past the outline.
import { describe, expect, it } from 'vitest';
import START from '../../src/data/start.json';
import { neighbors, opening, show, step } from '../../src/layout/board.js';
import { common, minus, overlap, polyArea } from '../../src/layout/clip.js';
import { dressing, frameOf } from '../../src/look/decks.js';
import { airOf, DECK_FACADES, FACADES, facadeOf, frontsOf, PARKING_FRONTS, SLATS, STYLES } from '../../src/look/facade.js';
import { inside } from '../../src/layout/edits.js';
import { area, board, on, written } from './helpers.js';
import { hidden, seen } from './see.js';

const start = START.changes.reduce(step, opening(board)),
  decks = on(show(start).P).filter((b) => b.deck),
  id = decks.find((b) => b.ramp).id,
  pick = (to, i = id) => ({ do: 'facade', id: i, to }),
  after = (...ops) => ops.reduce(step, start),
  looks = (b) => (b.deck ? facadeOf(b) : frontsOf(b)[0]),
  has = (S, i = id) => looks(show(S).P[i]);

describe('picking a facade for a deck', () => {
  it('starts with brick on every deck, and brings back brick by leaving nothing behind', () => {
    expect(DECK_FACADES).toEqual(['brick', 'slats', 'fins', 'plants', 'panels', 'neighbors']);
    for (const b of decks) expect(facadeOf(b)).toBe('brick');
    expect(step(start, pick('brick'))).toBe(start);
    const S = after(pick('fins'), pick('brick'));
    expect(S.things[id]).toEqual(start.things[id]);
  });

  it('changes that deck and no other, and no height, footprint, level or space', () => {
    for (const to of ['slats', 'fins', 'plants', 'panels', 'neighbors']) {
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
    for (const bad of [pick('match'), pick('castle'), pick('constructor'), pick(undefined), pick('fins', house), pick('fins', cell), pick('fins', 99999)]) expect(step(start, bad), JSON.stringify(bad)).toBe(start);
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

  it('comes back when a deck was a building in between, which never shows it', () => {
    const [building, deck] = ['building', 'deck'].map((as) => ({ do: 'put', id, as }));
    for (const ops of [[pick('panels'), building], [pick('panels'), building, { do: 'more', id }]]) {
      const S = after(...ops);
      expect(has(S)).toBe('windows');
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

describe('picking a front for the parking in a building', () => {
  const b = on(show(start).P).find((x) => !x.deck && !x.lot && !x.up && x.cells.length && x.floors > 3),
    SLAT = { slats: 'horizontal' },
    park = (parking, shops = false, more = SLAT) => ({ do: 'stack', id: b.id, shops, parking, ...more }),
    front = (to, at, more = SLAT) => ({ do: 'front', id: b.id, to, ...(at !== undefined && { at }), ...more }),
    fronts = (S) => frontsOf(show(S).P[b.id]);

  it('matches the building until another one is picked, and brings that back by leaving nothing behind', () => {
    expect(PARKING_FRONTS).toEqual(['match', 'slats', 'panels', 'plants', 'brick', 'fins']);
    const S = after(park(1));
    expect(has(S, b.id)).toBe('match');
    expect(step(S, front('match'))).toBe(S);
    const T = step(S, front('fins'));
    expect(has(T, b.id)).toBe('fins');
    expect(T.made).toEqual([b.id]);
    expect(written(show(T).P)).toEqual(written(show(S).P));
    expect(step(T, front('match')).things[b.id]).toEqual(S.things[b.id]);
  });

  it('is its own for each parking floor, or one for all of them', () => {
    const S = after(park(2), front('fins', 1));
    expect(fronts(S)).toEqual(['match', 'fins']);
    expect(written(show(S).P)).toEqual(written(show(after(park(2))).P));
    expect(fronts(step(S, front('plants', 0)))).toEqual(['plants', 'fins']);
    expect(step(S, front('fins', 1))).toBe(S);
    for (const to of PARKING_FRONTS) expect(fronts(step(S, front(to)))).toEqual([to, to]);
    // the same one on both leaves nothing behind
    expect(step(S, front('match', 1)).things[b.id]).toEqual(after(park(2)).things[b.id]);
    // Parking F1 keeps its own when the second one goes, and the second one has its own again when it comes back
    const T = step(S, park(1));
    expect(fronts(T)[0]).toBe('match');
    expect(fronts(step(T, park(2)))).toEqual(['match', 'fins']);
  });

  it('counts parking floors from the ground, also over shops, and no more than there are', () => {
    const S = after(park(2, true), front('brick', 0));
    expect(fronts(S)).toEqual(['brick', 'match']);
    for (const at of [2, -1, 0.5, '0', null]) expect(step(S, front('fins', at)), `${at}`).toBe(S);
    expect(step(after(park(1)), front('fins', 1))).toEqual(after(park(1)));
  });

  it('does nothing for a building without parking, for a deck, or for a name there is not', () => {
    expect(step(start, front('fins'))).toBe(start);
    expect(step(start, { do: 'front', id, to: 'fins' })).toBe(start);
    const S = after(park(2, true));
    for (const bad of ['neighbors', 'windows', 'mixed', 'castle', 'constructor', undefined]) expect(step(S, front(bad)), bad).toBe(S);
  });

  it('stays when floors are added, taken out or given another use', () => {
    const S = after({ do: 'hold', on: false }, park(1), front('plants'));
    for (const op of [{ do: 'more', id: b.id }, { do: 'less', id: b.id }, park(2), park(1, true), { do: 'style', id: b.id, to: 'office' }]) expect(has(step(S, op), b.id), JSON.stringify(op)).toBe('plants');
    // also when parking goes and comes back
    expect(has([park(0), park(1)].reduce(step, S), b.id)).toBe('plants');
  });

  it('looks the way it did on a board from before there were slats, until a style is picked there', () => {
    const old = after(park(2, false, {}));
    expect(fronts(old)).toEqual(['windows', 'windows']);
    expect(old.things[b.id].slats).toBe(undefined);
    // what else is done to it, and what was picked then, keeps that look
    for (const op of [{ do: 'more', id: b.id }, { do: 'style', id: b.id, to: 'office' }, park(1), park(2, true)]) expect(fronts(step(old, op))[0], JSON.stringify(op)).toBe('windows');
    expect(fronts([front('fins', undefined, {}), front('match', undefined, {})].reduce(step, old))).toEqual(['windows', 'windows']);
    // a pick on one floor leaves the other one alone
    const one = step(old, front('match', 0));
    expect(fronts(one)).toEqual(['match', 'windows']);
    expect(fronts(step(old, front('fins', 0)))).toEqual(['fins', 'windows']);
    expect(fronts(step(one, front('match', 1)))).toEqual(['match', 'match']);
    expect(fronts(step(old, front('match')))).toEqual(['match', 'match']);
    expect(written(show(one).P)).toEqual(written(show(old).P));
  });

  it('has slats of one kind, which can be changed and never move anything else', () => {
    expect(Object.keys(SLATS)).toEqual(['horizontal', 'vertical', 'angled']);
    const S = after(park(2)),
      slats = (to, i = b.id) => ({ do: 'slats', id: i, to });
    expect(S.things[b.id].slats).toBe('horizontal');
    for (const to of ['vertical', 'angled']) {
      const T = step(S, slats(to));
      expect(T.things[b.id].slats).toBe(to);
      expect(written(show(T).P)).toEqual(written(show(S).P));
      expect(step(T, slats(to))).toBe(T);
      // it goes with the parking, and picking a style again keeps it
      expect([front('fins'), front('match')].reduce(step, T).things[b.id].slats).toBe(to);
      expect([park(0), park(1)].reduce(step, T).things[b.id].slats).toBe(to);
    }
    for (const bad of [slats('diagonal'), slats('constructor'), slats(undefined), slats('vertical', id), slats('vertical', 99999)]) expect(step(S, bad), JSON.stringify(bad)).toBe(S);
    expect(step(start, slats('vertical'))).toBe(start);
    // a deck has them when it matches its neighbors
    const D = after({ ...pick('neighbors'), ...SLAT });
    expect(D.things[id].slats).toBe('horizontal');
    expect(step(D, slats('angled', id)).things[id].slats).toBe('angled');
    expect(after(pick('neighbors')).things[id].slats).toBe(undefined);
    expect(after({ ...pick('fins'), ...SLAT }).things[id].slats).toBe(undefined);
  });

  it('comes along when a building is cut, or joined to one with no parking', () => {
    const P = show(start).P,
      a = on(P).find((x) => !x.deck && !x.lot && !x.up && x.cells.length && x.floors > 3 && neighbors(start, x.id).some((n) => !P[n].deck && !P[n].lot && !P[n].cell && !P[n].up)),
      n = neighbors(start, a.id).find((i) => !P[i].deck && !P[i].lot && !P[i].cell && !P[i].up),
      S = [{ do: 'stack', id: n, shops: false, parking: 1, ...SLAT }, { do: 'front', id: n, to: 'plants' }, { do: 'slats', id: n, to: 'angled' }].reduce(step, start),
      T = step(S, { do: 'merge', ids: [a.id, n] });
    expect(show(T).P[a.id].layers.some((l) => l.use === 'parking')).toBe(true);
    expect([has(T, a.id), T.things[a.id].slats]).toEqual(['plants', 'angled']);
    const C = step(S, { do: 'split', id: n, n: 2 });
    expect(C.made.map((i) => [has(C, i), C.things[i].slats])).toEqual([['plants', 'angled'], ['plants', 'angled']]);
  });
});

const box = (w, d) => [[[0, 0], [w, 0], [w, d], [0, d]]];
const { slab, base } = STYLES.common.deck,
  // the ones with a shape of their own, and the slats of matching parking
  MADE = ['brick', 'fins', 'plants', 'panels', 'match horizontal', 'match vertical', 'match angled'],
  dress = (poly, floors, name, o) => (([kind, slats]) => dressing(poly, floors, kind, { ...o, ...(slats && { slats }) }))(name.split(' ')),
  deepOf = (name) => FACADES[name.split(' ')[0]].deep,
  HIGH = 11.4;
/** A deck of two levels, or more: as high as a new level is. */
const levels = (n) => Array.from({ length: n }, (_, i) => ({ y0: i * HIGH, y1: (i + 1) * HIGH }));
const LEVELS = levels(3);
const SHAPES = {
  'a box': box(200, 124),
  'a corner that goes in': [[[0, 0], [160, 0], [160, 60], [70, 60], [70, 130], [0, 130]]],
  'a slanted side': [[[0, 0], [150, 0], [190, 90], [0, 110]]],
  'a courtyard': [box(200, 160)[0], [[60, 50], [60, 100], [140, 100], [140, 50]]],
  'the other way round': [[...box(200, 124)[0]].reverse()],
  ...Object.fromEntries(decks.map((b) => [`deck ${b.id}`, b.foot[0]])),
};
/** What cars stand on: the ground of a deck is as high as its curb. */
const floorOf = (y) => y || STYLES.common.deck.curb;
const DOOR = { line: [[88, 0], [112, 0]], n: [0, -1], wide: 24 };
/** With the floors themselves, which scene/decks.js draws behind the facade. */
const built = (d, kind) => {
  const deep = deepOf(kind),
    [a, b, c, e] = [deep, 200 - deep, deep, 124 - deep];
  return { ...d, boxes: [...d.boxes, ...LEVELS.map(({ y1 }) => ({ name: 'deck', ring: [[a, c], [b, c], [b, e], [a, e]], y0: y1 - slab, y1 }))] };
};
const flat = ({ name, pts }) => ({ name, ring: pts.map(([x, y]) => [x, y]), y0: Math.min(...pts.map((p) => p[2])), y1: Math.max(...pts.map((p) => p[2])) });
const everything = (d) => [...d.boxes, ...d.blades, ...d.slats.map(flat), ...d.panels, ...d.vines];

describe('the facade of parking', () => {
  it('stays inside the outline, and goes up to the wall around the cars on the roof', () => {
    for (const [name, poly] of Object.entries(SHAPES))
      for (const kind of MADE)
        for (const roof of [true, false]) {
          const d = dress(poly, LEVELS, kind, { street: true, roof }),
            high = Math.max(...everything(d).map((b) => b.y1 ?? b.y0 + b.rise + b.thick));
          expect(d.boxes.length, `${name} ${kind}`).toBeGreaterThan(10);
          expect(high, `${name} ${kind}`).toBeLessThanOrEqual(LEVELS[2].y1 + (roof ? base : 0) + 1e-6);
          if (roof) expect(high).toBeGreaterThan(LEVELS[2].y1 + base - 0.01);
          expect(everything(d).filter(({ ring, y0, y1 }) => !(y0 >= 0) || (y1 !== undefined && !(y1 > y0)) || !ring.every((p) => p.every(Number.isFinite))), `${name} ${kind}`).toEqual([]);
          expect(d.slats.filter(({ pts }) => !pts.every((p) => inside(poly, p))), `${name} ${kind}`).toEqual([]);
          // the other slats have the same walls around them
          if (/vertical|angled/.test(kind)) continue;
          // the levels have the same shapes over each other, so each is looked at once
          const rings = [...new Map([...d.boxes, ...d.blades].map((b) => [String(b.ring), [b.ring]])).values()],
            out = minus(rings, [poly], true);
          expect(area(out) / d.boxes.length, `${name} ${kind}`).toBeLessThan(0.05);
        }
  });

  it('hides the cars on every level from the other side of the street, also the ones on the ground and on the roof', () => {
    const poly = box(200, 124);
    for (const kind of MADE) {
      const deep = deepOf(kind),
        made = built(dress(poly, LEVELS, kind, { street: true, roof: true }), kind),
        open = { boxes: [], blades: [], panels: [] };
      LEVELS.forEach(({ y0 }, i) => {
        expect(seen(open, floorOf(y0), { deep })).toBe(1);
        expect(seen(made, floorOf(y0), { deep }), `${kind} level ${i + 1}`).toBeLessThan(kind === 'panels' ? 0.03 : 0.01);
      });
      expect(seen(made, LEVELS[2].y1, { deep }), `${kind} roof`).toBe(0);
    }
  });

  it('has a solid base around every level and the roof, so no headlight shines out', () => {
    for (const kind of MADE) {
      const poly = box(200, 124),
        made = dress(poly, LEVELS, kind, { street: true, roof: true }),
        deep = deepOf(kind);
      for (const y of [...LEVELS.map((l) => l.y0), LEVELS[2].y1])
        for (let x = 12.3; x < 190; x += 7.7)
          for (const lamp of [1.6, 2.4, 3.3])
            for (const turn of [-25, 0, 25])
              for (const drop of [0, -1.5]) expect(hidden({ ...made, blades: [], slats: [], panels: [] }, [x, deep + 2, y + lamp], [x + turn, -60, y + lamp + drop * 2]), `${kind} at ${y}`).toBe(true);
    }
  });

  // Codes that follow the national model code count a deck as open when at least 20% of the outside wall of each level is. Air
  // has to go around the blades, so the narrowest gap counts, not what one sees straight through
  it('leaves at least 20% of every level open for air', () => {
    for (const kind of MADE) for (const s of Object.values(STYLES)) expect(airOf(kind.split(' ')[0], HIGH, s), `${kind} ${s.name}`).toBeGreaterThanOrEqual(0.2);
    // the same from the shapes themselves
    const poly = box(200, 124),
      front = (r) => r.every(([, y]) => y < 5),
      { blades, boxes } = dressing(poly, LEVELS, 'brick', { street: true }),
      rows = blades.filter((b) => front(b.ring) && b.y0 > HIGH + 1 && b.y0 < 2 * HIGH).sort((a, b) => a.y0 - b.y0),
      gap = rows.slice(1).reduce((s, b, i) => s + ((b.y0 - rows[i].y0 - b.thick) * Math.abs(b.ring[3][1] - b.ring[0][1])) / Math.hypot(b.rise, b.ring[3][1] - b.ring[0][1]), 0),
      last = 2 * HIGH - slab - rows[rows.length - 1].y0 - rows[0].rise - rows[0].thick,
      piers = boxes.filter((b) => b.name === 'deckbrick' && b.y0 < 2 && b.y1 > 2 * HIGH && front(b.ring)).reduce((s, b) => s + Math.max(...b.ring.map((p) => p[0])) - Math.min(...b.ring.map((p) => p[0])), 0);
    expect(rows.length).toBeGreaterThan(4);
    expect(((gap + last) * (200 - piers)) / (200 * HIGH)).toBeGreaterThan(0.2);
    // the fins: the gap between two of them, square to the wood
    const fins = dressing(poly, LEVELS, 'fins', { street: true }).boxes.filter((b) => /fin/.test(b.name) && b.ring.length === 6 && front(b.ring) && b.y0 > HIGH && b.y0 < 2 * HIGH).map((b) => b.ring).sort((a, b) => a[0][0] - b[0][0]),
      [a, b] = fins.slice(60),
      side = Math.atan2(Math.abs(a[5][0] - a[0][0]), Math.abs(a[5][1] - a[0][1])),
      wood = Math.abs(a[1][0] - a[0][0]);
    expect(((Math.abs(b[0][0] - a[0][0]) - wood) * Math.cos(side) * (HIGH - slab - base)) / (Math.abs(b[0][0] - a[0][0]) * HIGH)).toBeGreaterThan(0.2);
    // the leaves cover some of the gaps, but never so much
    const { vines } = dressing(poly, LEVELS, 'plants', { street: true }),
      band = [box(200, 1)].map(() => [[[0, HIGH + base], [200, HIGH + base], [200, 2 * HIGH - slab], [0, 2 * HIGH - slab]]]),
      green = vines.filter((v) => front(v.ring)).map((v) => [[[Math.min(...v.ring.map((p) => p[0])), v.y0], [Math.max(...v.ring.map((p) => p[0])), v.y0], [Math.max(...v.ring.map((p) => p[0])), v.y1], [Math.min(...v.ring.map((p) => p[0])), v.y1]]]);
    expect(area(common(band, green)) / area(band)).toBeLessThanOrEqual(FACADES.plants.grown + 0.02);
  });

  it('leaves one opening on the ground, with a frame, and keeps everything else closed', () => {
    const poly = box(200, 124);
    for (const kind of MADE) {
      const deep = deepOf(kind),
        made = dress(poly, LEVELS, kind, { street: true, roof: true, gate: DOOR }),
        inWay = everything(made).filter((b) => b.y0 < HIGH - slab - 0.5 && b.name !== 'inside' && overlap([b.ring.length > 2 ? b.ring : [...b.ring, [b.ring[0][0] + 0.01, b.ring[0][1] + 0.01]]].map((r) => [r]), [[[[88.05, -1], [111.95, -1], [111.95, 60], [88.05, 60]]]]) > 0.02);
      expect(inWay.map((b) => b.name), kind).toEqual([]);
      // straight in, one sees the dark
      const dark = { boxes: made.boxes.filter((b) => b.name === 'inside'), blades: [], panels: [] };
      for (const x of [89, 100, 111]) for (const y of [2, 5, 7.5]) expect(hidden(dark, [x, -50, 5.5], [x, 100, y]), `${kind} ${x} ${y}`).toBe(true);
      // the frame stands on both sides, and nothing on the ground shows beside it
      for (const x of [87, 113]) expect(hidden({ ...made, blades: [], slats: [], panels: [] }, [x, -30, 5], [x, 40, 5]), `${kind} ${x}`).toBe(true);
      for (const x of [[10, 84], [116, 190]]) expect(seen(made, floorOf(0), { deep, x }), kind).toBeLessThan(0.03);
      // and over it the next level is as closed as before
      expect(seen(made, HIGH, { deep, x: [85, 115] }), kind).toBeLessThan(0.01);
    }
  });

  it('has the opening on a slanted wall, and on the board, inside the outline', () => {
    for (const [name, poly] of Object.entries(SHAPES)) {
      const [p, q] = poly[0],
        l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l < 40) continue;
      const at = (s) => [0, 1].map((k) => p[k] + ((q[k] - p[k]) * s) / l),
        turn = poly[0].reduce((a, [x, y], i, r) => a + x * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * y, 0) > 0 ? 1 : -1,
        n = [((q[1] - p[1]) / l) * turn, (-(q[0] - p[0]) / l) * turn],
        line = turn > 0 ? [at(l / 2 - 12), at(l / 2 + 12)] : [at(l / 2 + 12), at(l / 2 - 12)];
      for (const kind of MADE) {
        const d = dress(poly, LEVELS, kind, { street: true, gate: { line, n, wide: 24 } });
        // the frame around the way in stands out from the wall of a building, and nothing else does
        const own = kind.startsWith('match') ? d.boxes.filter((b) => !frameOf(poly, { line, n, wide: 24 }, HIGH - slab, { name: 'wall', deep: deepOf(kind), set: -FACADES.match.out, lintel: true }).some((f) => `${f.ring}` === `${b.ring}`)) : d.boxes;
        expect(own.length, `${name} ${kind}`).toBeGreaterThan(d.boxes.length - 12);
        expect(area(minus(own.map((b) => [b.ring]), [poly], true)) / d.boxes.length, `${name} ${kind}`).toBeLessThan(0.05);
        const m = at(l / 2);
        expect(hidden({ ...d, boxes: d.boxes.filter((b) => b.name !== 'inside') }, [m[0] + n[0] * 20, m[1] + n[1] * 20, 5], [m[0] - n[0] * 15, m[1] - n[1] * 15, 4]), `${name} ${kind}`).toBe(false);
      }
    }
  });

  it('leaves the wall on the roof out where a building stands on it', () => {
    const poly = box(200, 124),
      built = [box(200, 60)],
      over = (d) => d.boxes.filter((b) => b.y0 >= LEVELS[2].y1 - 0.01 || b.y1 > LEVELS[2].y1 + 0.01);
    for (const kind of MADE) {
      const d = dress(poly, LEVELS, kind, { street: true, roof: true, built });
      expect(overlap(over(d).map((b) => [b.ring]), [[[[5, 1], [195, 1], [195, 50], [5, 50]]]]), kind).toBeLessThan(1);
      expect(over(d).some((b) => b.ring.every(([, y]) => y > 100)), kind).toBe(true);
    }
  });

  it('has posts that stand on the curb, so their fronts are not in one plane with it', () => {
    const posts = dressing(box(200, 124), LEVELS, 'brick', { street: true }).boxes.filter((b) => b.name === 'deckbrick' && b.y0 < 5);
    expect(posts.length).toBeGreaterThan(20);
    for (const b of posts) expect(b.y0).toBe(STYLES.common.deck.curb);
  });

  it('closes a level that has none under it with a curb, so nobody looks under the floor', () => {
    const poly = box(200, 124),
      [l] = LEVELS.slice(1),
      { boxes } = dressing(poly, [l], 'brick', { street: false }),
      curb = boxes.filter((b) => b.y0 === l.y0 && b.name === 'deckstone');
    expect(curb.reduce((s, b) => s + polyArea([b.ring]), 0) / (2 * (200 + 124))).toBeGreaterThan(1.3);
    expect(overlap(curb.map((b) => [b.ring]), [poly])).toBeGreaterThan(0);
  });

  it('is simpler in a line drawing, with nothing over the top, no blades and no leaves', () => {
    const poly = box(200, 124);
    for (const kind of MADE) {
      const [full, plain] = [false, true].map((coarse) => dress(poly, LEVELS, kind, { street: true, roof: true, coarse, gate: DOOR })),
        high = Math.max(...everything(plain).map((b) => b.y1));
      expect(high, kind).toBeLessThanOrEqual(LEVELS[2].y1 + 1e-6);
      expect([plain.vines, plain.blades, plain.slats], kind).toEqual([[], [], []]);
      expect(everything(plain).length, kind).toBeLessThan(everything(full).length);
    }
    const fins = [false, true].map((coarse) => dressing(poly, LEVELS, 'fins', { street: true, coarse }).boxes.length);
    expect(fins[1]).toBeLessThan(fins[0] / 5);
  });
});

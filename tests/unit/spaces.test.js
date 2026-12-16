import { describe, expect, it } from 'vitest';
import data from '../../src/data/design.json';
import { readDesign, readRoom, readSites } from '../../src/layout/design.js';
import { parkingArea, replay, spacesIn, usualFloors } from '../../src/layout/edits.js';
import { spacesText } from '../../src/ui/spaces.js';

const plan = [...readDesign(data), ...readSites(data)],
  each = usualFloors(plan).perSpace;
const run = (...ops) => replay(plan, [...data.links, ...data.siteLinks], ops, data.lots, readRoom(data));
const id = (name) => plan.findIndex((b) => b.name === name);
const n = (b) => spacesIn(b, each);
const DECK = id('Two-level parking deck'),
  HOMES = id('Parking deck with homes'),
  GARAGE = id('Long garage'),
  COURT = id('Courtyard parking'),
  GROCERY = id('Grocery building');
const brown = plan.findIndex((b) => b.site && b.on[0] === 498); // the big lot in the middle of T5

describe('parking spaces', () => {
  it('are the stalls in the model for parking as it was drawn', () => {
    expect(n(run()[DECK])).toEqual({ n: 367, about: false });
    expect(n(run()[HOMES])).toEqual({ n: 4 * 3 * 21, about: false }); // four levels, three rows of 21
    expect(n(run()[COURT])).toEqual({ n: 94, about: false });
  });

  it('use the rate of the two-level deck where the model has no stalls', () => {
    expect(each).toBeCloseTo(parkingArea(plan[DECK]) / 367, 5);
    expect(Math.round(each)).toBe(681);
    expect(n(run()[GARAGE])).toEqual({ n: parkingArea(plan[GARAGE]) / each, about: true });
    const P = run({ do: 'empty' }, { do: 'drop', as: 'deck', ids: [brown] });
    expect(n(P[brown])).toEqual({ n: parkingArea(P[brown]) / each, about: true });
  });

  it('follow the levels at the rate of the parking itself, and come back as drawn', () => {
    const more = run({ do: 'more', id: COURT })[COURT];
    expect([more.deck, more.floors]).toEqual([true, 1]);
    expect(n(more).n).toBeCloseTo(94, 0); // the same ground, so a level does not lose spaces
    expect(n(run({ do: 'more', id: COURT }, { do: 'more', id: COURT })[COURT]).n).toBeCloseTo(188, 0);
    const three = n(run({ do: 'more', id: DECK })[DECK]);
    expect([three.about, Math.round(three.n)]).toEqual([true, 551]);
    expect(n(run({ do: 'more', id: DECK }, { do: 'less', id: DECK })[DECK])).toEqual({ n: 367, about: false });
  });

  it('stay the same when the parking is only moved', () => {
    expect(n(run({ do: 'move', id: DECK, by: [10, 0] })[DECK])).toEqual({ n: 367, about: false });
  });

  it('shrink with a side that is pushed in', () => {
    const b = run({ do: 'pull', id: DECK, side: 'east', by: -60 })[DECK];
    expect(n(b).about).toBe(true);
    expect(n(b).n).toBeCloseTo((367 * parkingArea(b)) / parkingArea(plan[DECK]), 5);
    expect(n(b).n).toBeLessThan(367);
  });

  it('are the same again when the same parking goes back', () => {
    expect(n(run({ do: 'erase', id: DECK }, { do: 'put', id: DECK, as: 'deck' })[DECK]).n).toBeCloseTo(367, 0);
  });

  it('do not drop when lots with different rates are combined', () => {
    const i = data.links.find((l) => l[1] === COURT)[0], // a building next to the courtyard
      alone = n(run({ do: 'put', id: i, as: 'deck' })[i]).n,
      P = run({ do: 'put', id: i, as: 'deck' }, { do: 'combine', id: i, with: COURT });
    expect(P[COURT].into).toBe(i);
    expect(n(P[i]).n).toBeGreaterThan(alone + 2 * 94 - 1);
  });

  it('are counted as removed when parking becomes a building', () => {
    expect(run({ do: 'put', id: DECK, as: 'building' })[DECK].lost).toEqual({ n: 367, about: false });
    expect(run({ do: 'put', id: GARAGE, as: 'building' })[GARAGE].lost).toEqual({ n: parkingArea(plan[GARAGE]) / each, about: true });
    expect(run({ do: 'put', id: GROCERY, as: 'building' })[GROCERY].lost).toBeUndefined();
  });
});

describe('spaces in words', () => {
  const some = (k, about = false) => ({ n: k, about });
  it('gives a count as it is, and a rough number to the nearest 5', () => {
    expect(spacesText([some(367)])).toBe('367 spaces');
    expect(spacesText([some(612.6, true)])).toBe('about 615 spaces');
    expect(spacesText([some(1)])).toBe('1 space');
    expect(spacesText([some(1.9, true)])).toBe('about 2 spaces');
  });

  it('says about for a total with one rough number in it', () => {
    expect(spacesText([some(367), some(612.6, true)])).toBe('about 980 spaces');
    expect(spacesText([])).toBe('0 spaces');
  });
});

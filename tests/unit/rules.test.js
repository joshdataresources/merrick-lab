import { describe, expect, it } from 'vitest';
import { changeRule, DECK_LEVELS, planRules, ruleIn, ZONES } from '../../src/rules/zones.js';
import { data } from './helpers.js';

describe('the rules in the plan', () => {
  it('have the floors in the transect slide, and nothing where the plan has no number', () => {
    const r = planRules();
    expect(['T5', 'mix', 'T4', 'T3'].map((z) => [r[z].least, r[z].most, r[z].start])).toEqual([[6, 8, 6], [6, 8, 6], [4, 6, 4], [2, 3, 3]]);
    expect([r.T2, r.commercial].map((x) => Object.values(x))).toEqual([[null, null, null], [null, null, null]]);
    expect([r.deck.start, DECK_LEVELS]).toEqual([2, 2]);
    expect([ruleIn(r, 'T2'), ruleIn(r, 'deck'), ruleIn(r, undefined)]).toEqual([undefined, undefined, undefined]);
  });

  it('name every zone that is in the plan', () => {
    for (const l of data.lots) expect(ZONES, l.z).toHaveProperty(l.z);
  });
});

describe('changing a rule', () => {
  const r = { least: 4, most: 6, start: 4 };
  it('moves the other numbers out of the way', () => {
    expect(changeRule(r, { least: 7 })).toEqual({ least: 7, most: 7, start: 7 });
    expect(changeRule(r, { most: 3 })).toEqual({ least: 3, most: 3, start: 3 });
    expect(changeRule(r, { start: 9 })).toEqual({ least: 4, most: 9, start: 9 });
    expect(changeRule(r, { start: 5 })).toEqual({ least: 4, most: 6, start: 5 });
  });

  it('takes whole floors, at least one, or nothing', () => {
    expect(changeRule(r, { least: 0.2 })).toEqual({ least: 1, most: 6, start: 4 });
    expect(changeRule(r, { most: null })).toEqual({ least: 4, most: null, start: 4 });
    expect(changeRule(r, { most: 'six', least: NaN })).toEqual(r);
    expect(ruleIn({ T2: changeRule({ least: null, most: null, start: null }, { start: 2 }) }, 'T2')).toEqual({ least: 1, most: 99, start: 2 });
  });
});

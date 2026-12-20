import { describe, expect, it } from 'vitest';
import { againstToday, spacesText } from '../../src/ui/spaces.js';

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

describe('the parking near the train today', () => {
  it('is compared with the board in plain words', () => {
    expect(againstToday([{ n: 1394.6, about: true }])).toBe('about 205 fewer');
    expect(againstToday([{ n: 1701, about: true }])).toBe('about 100 more');
    expect(againstToday([])).toBe('1,600 fewer');
    expect(againstToday([{ n: 1601, about: true }])).toBe('about the same');
    expect(againstToday([{ n: 1600, about: false }])).toBe('the same');
  });
});

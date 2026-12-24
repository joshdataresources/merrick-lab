import { beforeEach, describe, expect, it, vi } from 'vitest';
import START from '../../src/data/start.json';
import { opening, show, step } from '../../src/layout/board.js';
import { load } from '../../src/saved.js';
import { board, data, written } from './helpers.js';
import OLD from './old-board.json';

// Both were written down with the version of 2026-12-23, before a floor could have a use.
describe('boards from before floors had uses', () => {
  const start = START.changes.reduce(step, opening(board));
  beforeEach(() => {
    const box = new Map([['merrick-lab-one-board-3', JSON.stringify(OLD.saved)]]);
    vi.stubGlobal('localStorage', { getItem: (k) => box.get(k) ?? null });
  });

  it('open the layout the app starts with exactly as it was', () => {
    expect(written(show(start).P)).toEqual(OLD.opening);
  });

  it('open a saved board with merges, cuts, windows and balconies exactly as it was', () => {
    const changes = load(data);
    expect(changes).toHaveLength(OLD.saved.changes.length);
    const S = changes.reduce((T, c) => {
      const U = step(T, c);
      expect(U, JSON.stringify(c)).not.toBe(T);
      return U;
    }, start);
    expect(written(show(S).P)).toEqual(OLD.board);
  });
});

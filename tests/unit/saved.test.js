import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dropLayout, earlier, forget, freeName, layouts, load, OPENING, openingOf, save, saveLayout } from '../../src/saved.js';

beforeEach(() => {
  const box = new Map();
  vi.stubGlobal('localStorage', { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: (k) => box.delete(k) });
});
const data = { buildings: [{ n: 'A', h: 100 }, { n: 'B', h: 200 }], lots: [{ z: 'T5', p: [0, 0, 9, 0, 9, 9] }] };

describe('changes kept between visits', () => {
  it('come back for the same design', () => {
    save(data, [{ do: 'more', id: 1 }, 'junk']);
    expect(load(data)).toEqual([{ do: 'more', id: 1 }]);
    forget();
    expect(load(data)).toEqual([]);
  });

  it('are left out when the buildings or the lots are not the same any more', () => {
    save(data, [{ do: 'more', id: 1 }]);
    expect(load({ ...data, buildings: [{ n: 'A', h: 100 }, { n: 'C', h: 200 }] })).toEqual([]);
    expect(load({ ...data, lots: [{ z: 'T4', p: [0, 0, 9, 0, 9, 9] }] })).toEqual([]);
  });

  it('leave a layout from an earlier version alone, and say where it opens', () => {
    expect(earlier()).toBe(undefined);
    const old = JSON.stringify({ mark: 1, changes: [{ do: 'more', id: 1 }] });
    localStorage.setItem('merrick-lab-changes', old);
    expect([earlier(), load(data)]).toEqual(['before/', []]);
    // the latest one comes first
    localStorage.setItem('merrick-lab-board', old);
    save(data, [{ do: 'more', id: 0 }]);
    forget();
    expect([earlier(), localStorage.getItem('merrick-lab-board')]).toEqual(['two-views/', old]);
    // the one board before the school kept to its lot, when the blocks were numbered another way
    localStorage.setItem('merrick-lab-one-board', JSON.stringify({ mark: 1, changes: [{ do: 'erase', id: 800 }] }));
    expect([earlier(), load(data)]).toEqual(['one-board/', []]);
    save(data, [{ do: 'more', id: 0 }]);
    expect(JSON.parse(localStorage.getItem('merrick-lab-one-board')).changes).toEqual([{ do: 'erase', id: 800 }]);
    // a board made on the plain blocks, before the board opened with the user's layout
    localStorage.setItem('merrick-lab-one-board-2', JSON.stringify({ mark: 1, changes: [{ do: 'erase', id: 783 }] }));
    forget();
    expect([earlier(), load(data)]).toEqual(['plain-blocks/', []]);
  });

  it('still open when they were made before the School lot grew or Narwood Ave was opened, as every lot kept its number', () => {
    const changes = [{ do: 'erase', id: 783 }];
    for (const mark of [1867040183, 2143025377]) {
      localStorage.setItem('merrick-lab-one-board-3', JSON.stringify({ mark, changes }));
      expect(load(data)).toEqual(changes);
    }
    localStorage.setItem('merrick-lab-one-board-3', JSON.stringify({ mark: 5, changes }));
    expect(load(data)).toEqual([]);
  });

  it('say which layout they were made on, and the ones from before there were two say the first', () => {
    expect(openingOf(data)).toBe(OPENING);
    localStorage.setItem('merrick-lab-one-board-3', JSON.stringify({ mark: 2143025377, changes: [{ do: 'erase', id: 783 }] }));
    expect(openingOf(data)).toBe(1);
    // it stays on it when it is changed again
    save(data, load(data), openingOf(data));
    expect(openingOf(data)).toBe(1);
    save(data, [{ do: 'erase', id: 783 }], OPENING);
    expect(openingOf(data)).toBe(OPENING);
    // a saved board that does not fit any more is no saved board
    localStorage.setItem('merrick-lab-one-board-3', JSON.stringify({ mark: 5, changes: [{ do: 'erase', id: 783 }] }));
    expect(openingOf(data)).toBe(OPENING);
  });

  it('are empty when the browser blocks storage or holds something broken', () => {
    localStorage.setItem('merrick-lab-one-board-3', '{nope');
    expect(load(data)).toEqual([]);
    vi.stubGlobal('localStorage', undefined);
    expect([load(data), earlier()]).toEqual([[], undefined]);
    expect(() => save(data, [])).not.toThrow();
  });
});

describe('layouts that are saved under a name', () => {
  const one = [{ do: 'floors', id: 3, n: 4 }];
  it('are kept with the layout they were made on, the last one first', () => {
    expect(layouts(data)).toEqual([]);
    expect(freeName(data)).toBe('Layout 1');
    saveLayout(data, 'Layout 1', one, 3);
    saveLayout(data, 'Empty', [], 1);
    expect(layouts(data)).toEqual([{ name: 'Empty', opening: 1, changes: [] }, { name: 'Layout 1', opening: 3, changes: one }]);
    expect(freeName(data)).toBe('Layout 2');
  });
  it('take the place of one with the same name, and can be deleted', () => {
    saveLayout(data, 'A', one, 3);
    saveLayout(data, 'A', [], 3);
    expect(layouts(data)).toEqual([{ name: 'A', opening: 3, changes: [] }]);
    dropLayout('A');
    expect(layouts(data)).toEqual([]);
  });
  it('do not show when they were made on another design, and are not lost by saving one', () => {
    saveLayout(data, 'Here', one, 3);
    const other = { ...data, lots: data.lots.slice(1) };
    expect(layouts(other)).toEqual([]);
    saveLayout(other, 'There', one, 3);
    expect(layouts(data).map((s) => s.name)).toEqual(['Here']);
  });
});

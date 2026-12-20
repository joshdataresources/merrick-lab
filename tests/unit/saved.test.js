import { beforeEach, describe, expect, it, vi } from 'vitest';
import { earlier, forget, load, save } from '../../src/saved.js';

describe('changes kept between visits', () => {
  beforeEach(() => {
    const box = new Map();
    vi.stubGlobal('localStorage', { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: (k) => box.delete(k) });
  });
  const data = { buildings: [{ n: 'A', h: 100 }, { n: 'B', h: 200 }], lots: [{ z: 'T5', p: [0, 0, 9, 0, 9, 9] }] };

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

  it('leave a layout from the earlier version alone, and say that it is there', () => {
    expect(earlier()).toBe(false);
    localStorage.setItem('merrick-lab-changes', JSON.stringify({ mark: 1, changes: [{ do: 'more', id: 1 }] }));
    expect([earlier(), load(data)]).toEqual([true, []]);
    save(data, [{ do: 'more', id: 0 }]);
    forget();
    expect(earlier()).toBe(true);
  });

  it('are empty when the browser blocks storage or holds something broken', () => {
    localStorage.setItem('merrick-lab-board', '{nope');
    expect(load(data)).toEqual([]);
    vi.stubGlobal('localStorage', undefined);
    expect([load(data), earlier()]).toEqual([[], false]);
    expect(() => save(data, [])).not.toThrow();
  });
});

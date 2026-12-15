import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forget, load, save } from '../../src/saved.js';

describe('changes kept between visits', () => {
  beforeEach(() => {
    const box = new Map();
    vi.stubGlobal('localStorage', { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: (k) => box.delete(k) });
  });
  const data = { buildings: [{ n: 'A', h: 100 }, { n: 'B', h: 200 }] };

  it('come back for the same design', () => {
    save(data, [{ do: 'add', id: 1 }]);
    expect(load(data)).toEqual([{ do: 'add', id: 1 }]);
    forget();
    expect(load(data)).toEqual([]);
  });

  it('are dropped when the design itself has changed', () => {
    save(data, [{ do: 'add', id: 1 }]);
    expect(load({ buildings: [{ n: 'A', h: 100 }, { n: 'C', h: 200 }] })).toEqual([]);
  });

  it('are empty when the browser blocks storage or holds something broken', () => {
    localStorage.setItem('merrick-lab-changes', '{nope');
    expect(load(data)).toEqual([]);
    vi.stubGlobal('localStorage', undefined);
    expect(load(data)).toEqual([]);
    expect(() => save(data, [])).not.toThrow();
  });
});

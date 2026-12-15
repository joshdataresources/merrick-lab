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

  it('are dropped when the open lots have changed, unless they were saved before there were any', () => {
    const lots = (...k) => ({ buildings: [...data.buildings, ...k.map((on) => ({ n: 'Original lot', open: 1, h: 0, on: [on] }))] });
    save(lots(4, 9), [{ do: 'build', id: 2, as: 'building' }]);
    expect(load(lots(4, 9))).toHaveLength(1);
    expect(load(lots(5, 9))).toEqual([]);
    save(data, [{ do: 'add', id: 1 }]);
    const old = JSON.parse(localStorage.getItem('merrick-lab-changes'));
    delete old.lots;
    localStorage.setItem('merrick-lab-changes', JSON.stringify(old));
    expect(load(lots(4, 9))).toHaveLength(1);
  });

  it('are empty when the browser blocks storage or holds something broken', () => {
    localStorage.setItem('merrick-lab-changes', '{nope');
    expect(load(data)).toEqual([]);
    vi.stubGlobal('localStorage', undefined);
    expect(load(data)).toEqual([]);
    expect(() => save(data, [])).not.toThrow();
  });
});

import { describe, expect, it } from 'vitest';
import data from '../../src/data/design.json';
import { facing } from '../../src/scene/facing.js';

const near = (n, to) => n.forEach((v, i) => expect(v).toBeCloseTo(to[i], 6));

describe('the direction of a face', () => {
  it('is right when the first three corners are in a line', () => {
    const flat = [[0, 0, 5], [4, 0, 5], [10, 0, 5], [10, 10, 5]]; // prettier-ignore
    near(facing(flat), [0, 0, 1]);
    near(facing([...flat].reverse()), [0, 0, -1]);
    near(facing([[0, 0, 0], [5, 0, 0], [10, 0, 0], [10, 0, 8], [0, 0, 8]]), [0, -1, 0]); // prettier-ignore
  });

  it('is there for every face of the park and the buildings that stay, unless the face has no size', () => {
    for (const { f: faces } of data.stays)
      for (const [, f] of faces) {
        const c = Array.from({ length: f.length / 3 }, (_, i) => f.slice(i * 3, i * 3 + 3)),
          n = facing(c),
          size = Math.hypot(...n);
        if (size) expect(size).toBeCloseTo(1, 6);
        // with no size, all its corners are in one line
        else for (let i = 1; i < c.length - 1; i++) expect(Math.hypot(...facing([c[0], c[i], c[i + 1]]))).toBe(0);
      }
  });
});

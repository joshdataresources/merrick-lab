import { describe, expect, it } from 'vitest';
import { BODY } from '../../src/life/gait.js';
import { bodyOf, CLOTHES, FIGURES, LEVELS, ON, outfit, TONE } from '../../src/life/figures.js';

const xyz = (list, i) => list.slice(i * 3, i * 3 + 3),
  minus = (a, b) => a.map((v, i) => v - b[i]),
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0),
  /** How wide a body is from the front and from the side, at some heights. */
  outline = ({ position: p }) => [0.6, 1.5, 2.2, 2.8, 3.6, 4.4, 5.2].flatMap((y) => {
    const at = Array.from({ length: p.length / 3 }, (_, i) => xyz(p, i)).filter((q) => Math.abs(q[1] - y) < 0.28);
    return [0, 2].map((k) => Math.max(0, ...at.map((q) => q[k])) - Math.min(0, ...at.map((q) => q[k])));
  });

describe('the people', () => {
  it('come in at least six outlines that can be told apart', () => {
    expect(FIGURES.length).toBeGreaterThanOrEqual(6);
    expect(FIGURES.reduce((a, f) => a + f.share, 0)).toBe(100);
    const all = FIGURES.map((_, k) => outline(bodyOf(k, LEVELS.near)));
    for (let a = 0; a < all.length; a++) for (let b = 0; b < a; b++) expect(Math.max(...all[a].map((v, i) => Math.abs(v - all[b][i]))), `${FIGURES[a].name} and ${FIGURES[b].name}`).toBeGreaterThan(0.12);
  });

  for (const [level, most] of [['near', 2400], ['far', 700], ['map', 360]])
    for (const [k, { name }] of FIGURES.entries())
      it(`${name}, ${level}: stands on the ground, is as tall as the others and has a skin that looks outward`, () => {
        const { position, normal, part, index } = bodyOf(k, LEVELS[level]),
          y = position.filter((_, i) => i % 3 === 1);
        expect(position.every(Number.isFinite)).toBe(true);
        expect(Math.min(...y)).toBeGreaterThan(-0.05);
        expect(Math.min(...y)).toBeLessThan(0.1);
        expect(Math.max(...y)).toBeGreaterThan(BODY.tall - 0.05);
        expect(Math.max(...y)).toBeLessThan(BODY.tall + 0.25);
        let volume = 0,
          against = 0;
        for (let i = 0; i < index.length; i += 3) {
          const [a, b, c] = index.slice(i, i + 3).map((j) => xyz(position, j)),
            n = cross(minus(b, a), minus(c, a));
          volume += dot(a, n) / 6;
          if (index.slice(i, i + 3).some((j) => dot(n, xyz(normal, j)) < -1e-9)) against++;
        }
        expect(volume).toBeGreaterThan(1.5);
        // a limb with three sides has corners that are shared by faces which look apart
        expect(against / (index.length / 3)).toBeLessThan(level === 'map' ? 0.2 : 0.02);
        for (let i = 0; i < part.length; i += 3) {
          expect(Object.values(TONE)).toContain(part[i]);
          expect(Object.values(ON)).toContain(Math.abs(part[i + 1]));
        }
        expect(index.length / 3).toBeLessThan(most);
      });

  it('are dressed in quiet colors, a few of them warm, and always the same for one person', () => {
    const vivid = (h) => {
        const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
        return (Math.max(...c) - Math.min(...c)) / 255;
      },
      warm = (h) => vivid(h) > 0.24;
    for (const h of Object.values(CLOTHES).flat()) expect(vivid(h), h).toBeLessThan(0.45);
    const all = Array.from({ length: 420 }, (_, i) => outfit(i)),
      few = all.filter((o) => warm(o.colors[TONE.top])).length / all.length;
    expect(few).toBeGreaterThan(0.04);
    expect(few).toBeLessThan(0.25);
    expect(outfit(37)).toEqual(outfit(37));
    for (let k = 0; k < FIGURES.length; k++) expect(Math.abs(all.filter((o) => o.figure === k).length / 4.2 - FIGURES[k].share)).toBeLessThan(3);
  });
});

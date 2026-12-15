// Seeded hash: the same seed and keys always give the same number between 0 and 1.
export function hash(seed, a, b, c, d, e) {
  let h = Math.imul((seed | 0) + 1, 0x9e3779b1);
  for (const v of [a, b, c, d, e]) {
    h = Math.imul(h ^ ((v | 0) + 0x7f4a7c15), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return (h >>> 0) / 4294967296;
}

/**
 * A block's column and row as seeds see them. When the board grows north or west its blocks are
 * renumbered, so seeds count from the block that was first, and each building keeps its draw.
 */
export const seedIK = (cfg, i, k) => [i - ((cfg.grow && cfg.grow.w) || 0), k - ((cfg.grow && cfg.grow.n) || 0)];

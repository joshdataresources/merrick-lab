// Pure: whose look the parking has. In a building it is the building's own, and a deck can have the one of its neighbor.
import { overlap, polyArea } from '../layout/clip.js';
import { groundOf } from '../layout/edits.js';
import { facadeOf, styleOf } from './facade.js';

const off = ([x, y], [ax, ay], [bx, by]) => {
  const [dx, dy] = [bx - ax, by - ay],
    t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(ax + t * dx - x, ay + t * dy - y);
};
/** Ft from the corners of one outline to the closest side of the other. */
const reach = (A, B) => Math.min(...A.flatMap(([r]) => r.flatMap((p) => B.flatMap(([q]) => q.map((a, i) => off(p, a, q[(i + 1) % q.length]))))));
const apart = (A, B) => (overlap(A, B) > 0.1 ? 0 : Math.min(reach(A, B), reach(B, A)));

const known = new WeakMap();
/** The closest building on the same block as a deck, or nothing. town: { P: all there is, blocks: the ground up to the street edge }. */
export function neighborOf(b, { P, blocks }) {
  if (!known.has(P)) known.set(P, new Map());
  const mine = known.get(P);
  if (mine.has(b)) return mine.get(b);
  const ground = groundOf(b),
    block = blocks.reduce((m, r) => ((r = { r, a: overlap([r], ground) }), r.a > (m?.a ?? 1) ? r : m), null)?.r,
    of = (o) => ({ o, d: apart(ground, groundOf(o)) }),
    here = (o) => overlap([block], groundOf(o)) > 0.5 * groundOf(o).reduce((a, p) => a + polyArea(p), 0),
    best = block && P.filter((o) => !o.cell && !o.deck && !o.lot && !o.open && o.into === undefined && o.layers?.length && here(o)).map(of).reduce((m, x) => (!m || x.d < m.d - 1e-6 ? x : m), null);
  mine.set(b, best?.o ?? null);
  return mine.get(b);
}

/**
 * What is around the parking of a deck, or on one parking floor of a building: { kind } for one of the facades with a shape of
 * its own, or { kind: 'match', style, seed }: drawn like a floor of a building in that style, with the colors of the building of that number.
 */
export function lookOf(b, l, town) {
  const kind = facadeOf(b);
  if (kind === 'match') return { kind, style: styleOf(b, l), seed: b.id };
  if (kind !== 'neighbors') return { kind };
  const n = neighborOf(b, town);
  return n ? { kind: 'match', style: styleOf(n), seed: n.id } : { kind: 'brick' };
}

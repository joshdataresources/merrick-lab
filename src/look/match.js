// Pure: whose look the parking has. In a building it is the building's own, and a deck can have the one of its neighbor.
import { overlap, polyArea } from '../layout/clip.js';
import { groundOf } from '../layout/edits.js';
import { facadeOf, frontsOf, SLAT, slatSize, styleOf } from './facade.js';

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

/** Which parking floor of a building this is, counted from the lowest one. */
const nth = (b, l) => new Set(b.layers.filter((m) => m.use === 'parking' && m.y0 < l.y0 - 0.01).map((m) => m.y0)).size;
/**
 * What is around the parking of a deck, or on one parking floor of a building: { kind } for one of the facades with materials of
 * its own, or { kind: 'match', style, seed, slats }: the walls of a building in that style, in the colors of the building of that
 * number. of: what its slats are made of, when that was picked. show: how many ft of each floor show between them. kind is 'windows' in place of 'match' for the earlier look, which has no slats.
 */
export function lookOf(b, l, town) {
  const of = b.slatOf && { of: b.slatOf },
    like = (kind, style, seed) => ({ kind, style, seed, ...(kind === 'match' && { slats: b.slats ?? SLAT, size: slatSize(b), ...of }) }),
    plain = (kind) => ({ kind, ...(kind === 'slats' && { slats: b.slats ?? SLAT, size: slatSize(b, true), ...of, ...(b.slatShow && { show: b.slatShow }) }) });
  if (!b.deck) {
    const kind = frontsOf(b)[nth(b, l)];
    return kind === 'match' || kind === 'windows' ? like(kind, styleOf(b, l), b.id) : plain(kind);
  }
  const kind = facadeOf(b),
    n = kind === 'neighbors' && neighborOf(b, town);
  return n ? like(b.slats ? 'match' : 'windows', styleOf(n), n.id) : plain(kind === 'neighbors' ? 'brick' : kind);
}

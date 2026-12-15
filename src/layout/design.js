/* Pure: the proposed design in, each floor checked against the height rules. */
import { pairs } from './clip.js';

/** Points floors are 10 ft each, as in Hub Massing Lab. */
const POINTS_FLOOR = 10;

/** Building records from design.json in feet, in the design's own axes. */
export const readDesign = (data) =>
  data.buildings.map((b, id) => ({
    id,
    name: b.n,
    min: b.min,
    ring: b.ring,
    H: b.h / 10,
    floors: b.fl,
    deck: !!b.deck,
    stalls: b.stalls,
    transect: b.t,
    layers: b.s.map(([y0, y1, polys, roof]) => ({ y0: y0 / 10, y1: y1 / 10, polys: polys.map((p) => p.map(pairs)), roof: !!roof })),
  }));

/**
 * One building under the rules. A floor is judged by its top: under the cap, under the cap plus the ring's
 * points floors, or above both. Parking decks are judged the same way but keep their own color.
 */
export function checkBuilding(S, b) {
  const cap = S.cap[b.ring - 1],
    limit = cap + S.pts[b.ring - 1] * POINTS_FLOOR,
    kind = (top) => (top <= cap ? 'g' + (b.ring - 1) : top <= limit ? 'pts' : 'over');
  const layers = b.layers.map((l) => ({ ...l, kind: b.deck ? 'deck' : kind(l.y1) }));
  // a floor also shows its top where the floor above it changes color, since those floors are drawn as glass
  for (const l of layers) l.roof ||= layers.some((m) => Math.abs(m.y0 - l.y1) < 0.5 && m.kind !== l.kind);
  return {
    ...b,
    cap,
    limit,
    verdict: b.H <= cap ? 'fits' : b.H <= limit ? 'points' : 'over',
    needs: Math.max(0, Math.ceil((b.H - cap) / POINTS_FLOOR)),
    layers,
  };
}

export const checkDesign = (S, design) => design.map((b) => checkBuilding(S, b));

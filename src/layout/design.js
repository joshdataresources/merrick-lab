/* Pure: design.json in, building records out. */
import { pairs } from './clip.js';

/**
 * Records in feet, in the design's own axes: buildings, parking decks, surface parking (lot) and the original lots
 * with no new building (open). foot is the ground that parking covers, or that can be built on. on lists the
 * original lots it stands on, and houses the ones that have to go before an open lot is built on.
 */
export const readDesign = (data) =>
  data.buildings.map((b, id) => ({
    id,
    name: b.n,
    min: b.min,
    H: b.h / 10,
    floors: b.fl,
    deck: !!b.deck,
    lot: !!b.lot,
    open: !!b.open,
    houses: b.houses,
    stalls: b.stalls,
    on: b.on,
    foot: b.foot && b.foot.map((p) => p.map(pairs)),
    zone: b.z, // in the regulating plan
    transect: b.t, // in the Blender model
    layers: b.s.map(([y0, y1, polys, roof]) => ({ y0: y0 / 10, y1: y1 / 10, polys: polys.map((p) => p.map(pairs)), roof: !!roof })),
  }));

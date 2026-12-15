/* Pure: design.json in, building records out. */
import { pairs } from './clip.js';

/** Building, parking deck and surface lot records in feet, in the design's own axes. foot is the ground parking covers, on the original lots it stands on. */
export const readDesign = (data) =>
  data.buildings.map((b, id) => ({
    id,
    name: b.n,
    min: b.min,
    H: b.h / 10,
    floors: b.fl,
    deck: !!b.deck,
    lot: !!b.lot,
    stalls: b.stalls,
    on: b.on,
    foot: b.foot && b.foot.map((p) => p.map(pairs)),
    transect: b.t,
    layers: b.s.map(([y0, y1, polys, roof]) => ({ y0: y0 / 10, y1: y1 / 10, polys: polys.map((p) => p.map(pairs)), roof: !!roof })),
  }));

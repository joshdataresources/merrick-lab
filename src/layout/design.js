/* Pure: design.json in, building records out. */
import { pairs } from './clip.js';

/** Building records in feet, in the design's own axes. */
export const readDesign = (data) =>
  data.buildings.map((b, id) => ({
    id,
    name: b.n,
    min: b.min,
    H: b.h / 10,
    floors: b.fl,
    deck: !!b.deck,
    stalls: b.stalls,
    transect: b.t,
    layers: b.s.map(([y0, y1, polys, roof]) => ({ y0: y0 / 10, y1: y1 / 10, polys: polys.map((p) => p.map(pairs)), roof: !!roof })),
  }));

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
    park: !!b.park || undefined, // one of the parks along Sunrise
    houses: b.houses,
    stalls: b.stalls,
    on: b.on,
    foot: b.foot && b.foot.map((p) => p.map(pairs)),
    zone: b.z, // in the regulating plan
    transect: b.t, // in the Blender model
    layers: b.s.map(([y0, y1, polys, roof]) => ({ y0: y0 / 10, y1: y1 / 10, polys: polys.map((p) => p.map(pairs)), roof: !!roof })),
  }));

const shapes = (list) => list.map((p) => p.map(pairs));

/** The original lots under the proposed buildings. They follow the records above, and are on the board once it is cleared. */
export const readSites = (data) =>
  data.sites.map((s, k) => ({
    id: data.buildings.length + k,
    name: 'Original lot',
    min: s.min,
    H: 0,
    floors: 0,
    deck: false,
    lot: false,
    open: false,
    site: true,
    houses: s.houses,
    on: s.on,
    foot: shapes(s.foot),
    zone: s.z,
    layers: [],
  }));

/** Where a building or parking can be stretched to: every lot and the alleys between them, up to the streets and sidewalks. */
export const readRoom = (data) => shapes(data.room);

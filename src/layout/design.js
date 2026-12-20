/* Pure: design.json in, building and lot records out. */
import { pairs } from './clip.js';
import { usualFloors } from './edits.js';

const shapes = (list) => list.map((p) => p.map(pairs));

/**
 * The proposed buildings, parking decks and surface parking (lot), in feet and in the design's own axes. foot is the
 * ground that parking covers. on lists the lots it stands on.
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
    open: false,
    stalls: b.stalls,
    on: b.on,
    foot: b.foot && shapes(b.foot),
    zone: b.z, // in the regulating plan
    transect: b.t, // in the Blender model
    layers: b.s.map(([y0, y1, polys, roof]) => ({ y0: y0 / 10, y1: y1 / 10, polys: shapes(polys), roof: !!roof })),
  }));

/** The lots in the regulating plan, fitted to the design's streets. They are numbered after the buildings. */
export const readGrid = (data) =>
  data.lots.map((l, k) => ({
    id: data.buildings.length + k,
    cell: true,
    open: true,
    name: l.n || 'Lot',
    min: l.min,
    H: 0,
    floors: 0,
    deck: false,
    lot: false,
    park: !!l.park || undefined, // one of the parks along Sunrise, which can be built on
    houses: l.h || [],
    stays: l.s || [],
    on: [k],
    foot: [[pairs(l.p)]],
    zone: l.z,
    layers: [],
  }));

/** The buildings that stay: the ground they cover, and whether it is the park. */
export const readStays = (data) => data.stays.map((s) => ({ ground: shapes(s.p), park: !!s.park }));

/** Everything that the changes are made to. room is where something can be stretched to: every lot and the alleys between them. */
export function readBoard(data) {
  const plan = readDesign(data);
  return { plan, lots: readGrid(data), room: shapes(data.room), stays: readStays(data), usual: usualFloors(plan) };
}

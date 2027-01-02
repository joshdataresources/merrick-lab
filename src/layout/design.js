/* Pure: design.json in, building and lot records out. */
import { noSpikes, pairs } from './clip.js';
import { usualFloors } from './edits.js';
import { drawnFountain } from './garden.js';

const shapes = (list) => list.map((p) => p.map(pairs));

/**
 * The proposed buildings, parking decks and surface parking (lot), in feet and in the design's own axes. foot is the
 * ground that parking covers. on lists the lots it stands on.
 */
export function readDesign(data) {
  const homes = data.buildings.findIndex((b) => b.deck && /with homes/.test(b.n));
  return data.buildings.map((b, id) => ({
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
    along: /^Homes along the deck/.test(b.n) ? homes : undefined, // they go along when that deck is moved
    ramp: b.ramp, // the opening for the cars: [x0, y0, x1, y1, 1 when the top level has it too]
    zone: b.z, // in the regulating plan
    transect: b.t, // in the Blender model
    layers: b.s.map(([y0, y1, polys, roof]) => ({ y0: y0 / 10, y1: y1 / 10, polys: shapes(polys), roof: !!roof })),
  }));
}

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
    main: !!l.main || undefined, // the main park, which is protected until it is cleared
    houses: l.h || [],
    stays: l.s || [],
    on: [k],
    // a few outlines in the plan run out along a line and back, which would stand there as a thin wall
    foot: [[noSpikes(pairs(l.p))]],
    zone: l.z,
    layers: [],
  }));

/** Whether a paved shape is the bare ground of a ball field. In the model that is paving too: around a patch of lawn, and larger than the plaza that also has one. */
export const isInfield = ([out, lawn]) => !!lawn && [0, 1].every((k) => Math.max(...out.map((p) => p[k])) - Math.min(...out.map((p) => p[k])) > 120);

/** The room for parking under the main park: { foot, h: its roof, low: the top of its lower level, door: the way in, as in gateOf() }. */
function readUnder({ p, h, low, door: [x0, x1, y] }) {
  return { foot: shapes(p), h: h / 10, low: low / 10, door: { line: [[x0 / 10, y / 10], [x1 / 10, y / 10]], wide: (x1 - x0) / 10, n: [0, -1] } };
}
/** A line with heights, as [[x, y, z], …]. */
const readLine = (l) => Array.from({ length: l.length / 3 }, (_, i) => l.slice(i * 3, i * 3 + 3).map((v) => v / 10));
/** The buildings that stay, and the two drawn parks: the ground they cover, and what is under the main one. */
export const readStays = (data) => data.stays.map((s) => ({ ground: shapes(s.p), park: !!s.park, main: !!s.main, ...(s.is && { is: s.is }), ...(s.under && { under: readUnder(s.under) }), ...(s.rails && { rails: s.rails.map(readLine) }) }));

/** The houses that are there today: [x0, y0, x1, y1] of each. */
export const readHouses = (data) => Array.from({ length: (data.houses?.length ?? 0) / 15 }, (_, i) => data.houses.slice(i * 15, i * 15 + 4).map((v) => v / 10));

/** Everything that the changes are made to. blocks: the back of the sidewalk around each block, which no lot and no building crosses. */
export function readBoard(data) {
  const plan = readDesign(data),
    fountain = drawnFountain(data);
  return {
    plan,
    // the square that the fountain is drawn in has it from the start
    lots: readGrid(data).map((l) => (l.stays.includes(fountain.stay) ? { ...l, fountain: true } : l)),
    blocks: shapes(data.blocks),
    stays: readStays(data),
    houses: readHouses(data),
    usual: usualFloors(plan),
    fountain,
  };
}

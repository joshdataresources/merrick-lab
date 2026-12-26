/*
 * Pure: what the floors of a building are for. A use is one more value on a floor, next to its windows and its balconies. A
 * floor without one goes with the type of the building (useOf in look/facade.js), so every floor is for something. A building
 * with a parking floor is still a building, and a whole parking deck has no uses.
 */
import { MAIN, useOf } from '../look/facade.js';
import { MOST_PARKING } from '../rules/zones.js';
import { polyArea } from './clip.js';
import { withUses } from './edits.js';
import { floorsOf } from './form.js';

/** In the order they are shown in. */
export const USES = { shops: 'Shops', homes: 'Homes', offices: 'Offices', parking: 'Parking' };

const area = (l) => l.polys.reduce((a, p) => a + polyArea(p), 0);
const isBuilding = (b) => !b.deck && !b.lot && !b.cell && !b.open;
const parkingIn = (uses) => uses.filter((u) => u === 'parking').length;

/** A building with a use for each floor from the ground up. The same building when they are its uses already. */
function setUses(b, uses, usual) {
  const floors = floorsOf(b);
  if (floors.every((l, i) => l.use === uses[i])) return b;
  const layers = withUses(floors, uses, usual);
  return { ...b, layers, H: layers[layers.length - 1].y1, was: undefined, base: undefined, turned: undefined };
}

/** Some floors with another use, or with the one of the type again. The same building when it would have too many parking floors. */
export function useOn(b, from, to, use, usual) {
  const uses = floorsOf(b).map((l, i) => (i >= from && i <= to ? use : l.use));
  return use === 'parking' && parkingIn(uses) > MOST_PARKING ? b : setUses(b, uses, usual);
}

/** The shops on the ground floor and the parking floors of a building: { shops, parking }. Nothing for parking itself. */
export function stackOf(b) {
  if (!isBuilding(b)) return null;
  const uses = floorsOf(b).map((l) => useOf(b, l));
  return { shops: uses[0] === 'shops', parking: parkingIn(uses) };
}
/** Whether a building has the floors for shops or not, and some levels of parking, with one floor left over the parking. */
export const stackFits = (b, { shops, parking }) =>
  isBuilding(b) && typeof shops === 'boolean' && Number.isInteger(parking) && parking >= 0 && parking <= MOST_PARKING && b.floors >= shops + parking + (parking > 0);
/**
 * From the ground up: shops or not, and some levels of parking. What was picked for the floors above stays, and the others go
 * with the type of the building.
 */
export function stacked(b, { shops, parking }, usual) {
  const low = +shops,
    top = low + parking,
    uses = floorsOf(b).map((l, i) => {
      if (i < top) return i < low ? 'shops' : 'parking';
      // without this the ground floor would have the shops of its type again
      if (!i) return ['shops', 'parking'].includes(useOf(b, l)) ? MAIN : l.use;
      return l.use === 'parking' ? undefined : l.use;
    });
  return setUses(b, uses, usual);
}

/**
 * What some buildings add up to: { area, total, spaces }. area has the sq ft of each use, which add up to the total. spaces is
 * a rough number of parking spaces, at each sq ft for one, or nothing without parking floors. Decks and surface parking are
 * not in it.
 */
export function usesIn(list, each) {
  const out = { shops: 0, homes: 0, offices: 0, parking: 0 };
  let total = 0;
  for (const b of list.filter(isBuilding))
    for (const l of floorsOf(b)) {
      out[useOf(b, l)] += area(l);
      total += area(l);
    }
  return { area: out, total, spaces: out.parking ? { n: out.parking / each, about: true } : undefined };
}

/** The sq ft of each use in whole numbers, and what these add up to, so a list always adds up and reads the same everywhere. */
export function wholeUses(area) {
  const whole = Object.fromEntries(Object.entries(area).map(([k, v]) => [k, Math.round(v)]));
  return { area: whole, total: Object.values(whole).reduce((a, v) => a + v, 0) };
}

/** How many homes of an average size fit in some buildings, in whole homes for each one. Nothing without a size. */
export const homesIn = (list, size) => (size ? list.reduce((n, b) => n + Math.floor(usesIn([b], 1).area.homes / size), 0) : undefined);

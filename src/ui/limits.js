// How many floors or levels something can have, and what a new building starts with, as the board stands now.
import { app } from '../app.js';
import { floorsAllowed } from '../layout/board.js';
import { HOME } from '../layout/homes.js';
import { limitsIn, startIn } from '../rules/zones.js';

const isParking = (b) => !!(b.deck || b.lot);
/** The numbers that hold for a building or parking: { least, most }, or nothing. */
export const limitsOf = (b) => (b.home ? { least: 1, most: HOME.most } : isParking(b) ? limitsIn(app.rules, 'deck') : b.rule || limitsIn(app.rules, b.zone));
/** The closest number of floors it can have. Something outside the numbers only goes toward them. */
export function allowed(b, n) {
  const to = floorsAllowed(b, n, app.hold),
    l = app.hold && limitsOf(b);
  return l ? Math.min(Math.max(l.most, b.floors), Math.max(Math.min(l.least, b.floors), to)) : to;
}
/** The floors for a new building on a lot, to go along with the change that puts it there. Nothing where the zone's rule says it. */
export function floorsAt(id, as) {
  const z = app.P[id]?.zone,
    n = as === 'building' && z !== 'deck' ? startIn(app.rules, z) : undefined;
  return n ? { n } : {};
}

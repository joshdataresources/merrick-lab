// What the floors of buildings are for: the checkboxes for the lower floors, the lists on the card and on the Build tab, and
// the legend.
import { app } from '../app.js';
import { floorsOf } from '../layout/form.js';
import { homesIn, stackFits, stackOf, USES, usesIn, wholeUses } from '../layout/uses.js';
import { SLAT, useOf } from '../look/facade.js';
import { spacesText } from './spaces.js';
import { help } from './tip.js';

const fmt = (n) => Math.round(n).toLocaleString('en-US');

/** The colors, for the legend: [the name of the color, what it means]. A use has the same color in every list and on the board. */
export const USE_KEYS = Object.entries(USES).map(([k, l]) => [`u${k}`, l]);

/** What a checkbox makes of a building, by its id: { shops, parking }. The second floor of parking brings the first one along. */
const after = (id, on, { shops, parking }) => ({ shops: id === 'useShops' ? on : shops, parking: id === 'usePark1' ? +on : id === 'usePark2' ? 1 + on : parking });
/** The change that a checkbox makes. New parking gets slats. */
export function boxed(id, on, b) {
  const now = stackOf(b),
    next = after(id, on, now);
  return { do: 'stack', id: b.id, ...next, ...(next.parking > now.parking && { slats: SLAT }) };
}
/**
 * Shops and two floors of parking, as checkboxes that always show. They are on the card and up close. more: where to set the
 * other floors, for the explanation. short: with the note on parking in the explanation too.
 */
export function useBoxes(b, more, short = false) {
  const now = stackOf(b),
    parks = floorsOf(b).some((l) => useOf(b, l) === 'parking'),
    note = 'Ramp not drawn. Spaces are approximate.',
    box = (id, label, on) => {
      const next = after(id, !on, now),
        off = !on && !stackFits(b, next);
      return `<label${off ? ` class="off" title="This needs ${next.shops + next.parking + (next.parking > 0)} floors."` : ''}><input type="checkbox" id="${id}" data-key="${id}" ${on ? 'checked' : ''} ${off ? 'disabled' : ''} />${label}</label>`;
    };
  return `<h3 class="next">Ground floor uses${help(`Shops take the ground floor and parking the next ones, two at most. Without shops, parking starts on the ground. The rest is homes or offices, as in Use on the card. ${more}${short && parks ? ` ${note}` : ''}`, 'ground floor uses')}</h3>
    <div class="boxes" role="group" aria-label="Ground floor uses">${box('useShops', 'Shops', now.shops)}${box('usePark1', 'Parking F1', now.parking > 0)}${box('usePark2', 'Parking F2', now.parking > 1)}</div>
    ${parks && !short ? `<p class="note">${note}</p>` : ''}`;
}

/** The floor area of some buildings for each use there is, and all of it, as [name, text]. */
export function useAreas(list) {
  const { area, total } = wholeUses(usesIn(list, app.perSpace).area);
  return [...Object.keys(USES).filter((k) => area[k]).map((k) => [USES[k], `${fmt(area[k])} sq ft`]), ['Floor area', `${fmt(total)} sq ft`]];
}
/** What the floors hold: parking spaces, and homes once their average size is typed. */
export function useCounts(list) {
  const { area, spaces } = usesIn(list, app.perSpace),
    homes = homesIn(list, app.homeSize);
  return [spaces && ['Parking spaces', `About ${spacesText([spaces]).replace(/[^\d,]/g, '')}`], area.homes > 0 && homes !== undefined && ['Number of homes', `About ${fmt(homes)}`]].filter(Boolean);
}

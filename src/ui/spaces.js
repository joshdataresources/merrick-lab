/* Parking spaces in words. */
import { TODAY_SPACES } from '../rules/zones.js';

/** A rough number is given to the nearest 5. */
const rough = (n) => Math.round(n / 5) * 5 || Math.round(n);

/**
 * The spaces of some parking together: { n, about } for each. One rough number makes the total rough too, and a rough
 * total is given to the nearest 5.
 */
export function spacesText(list) {
  const n = list.reduce((a, s) => a + s.n, 0),
    about = list.some((s) => s.about),
    k = about ? rough(n) : n;
  return `${about ? 'about ' : ''}${k.toLocaleString('en-US')} ${k === 1 ? 'space' : 'spaces'}`;
}

/** How the same list compares with the spaces near the train today. */
export function againstToday(list) {
  const n = list.reduce((a, s) => a + s.n, 0),
    about = list.some((s) => s.about),
    d = (about ? rough(n) : n) - TODAY_SPACES;
  return `${about ? 'about ' : ''}${d ? `${Math.abs(d).toLocaleString('en-US')} ${d < 0 ? 'fewer' : 'more'}` : 'the same'}`;
}

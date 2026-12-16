/* Parking spaces in words. */

/**
 * The spaces of some parking together: { n, about } for each. One rough number makes the total rough too, and a rough
 * total is given to the nearest 5.
 */
export function spacesText(list) {
  const n = list.reduce((a, s) => a + s.n, 0),
    about = list.some((s) => s.about),
    k = about ? Math.round(n / 5) * 5 || Math.round(n) : n;
  return `${about ? 'about ' : ''}${k.toLocaleString('en-US')} ${k === 1 ? 'space' : 'spaces'}`;
}

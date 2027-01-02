// The icons that came with the user's layouts of 2026-12-23 and 2026-12-27, as they are in the file. They take the color of the text around them.
import park from '../icons/park.svg?raw';
import label from '../icons/label.svg?raw';
import cut from '../icons/cut.svg?raw';
import cutTurn from '../icons/cut-turn.svg?raw';
import cutAngle from '../icons/cut-angle.svg?raw';

const own = (svg) => svg.trim().replace(/#0F172A/gi, 'currentColor').replace('<svg', '<svg class="own" aria-hidden="true"');
/** What a drag does. They are drawn for the smaller buttons of the view. */
const way = (art) => `<svg class="way" viewBox="0 0 24 24" aria-hidden="true">${art}</svg>`;
const line = (art) => `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${art}</svg>`;
const small = (art) => `<svg class="own" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${art}</svg>`;
export const ICONS = {
  select: way('<path d="M7 3.500l11 9.500-5.300.900 3 5.900-2.600 1.300-3-5.900-3.100 3.700z"/>'),
  move: way('<path d="M8 12.500V6.300a1.400 1.400 0 012.800 0V11 4.700a1.400 1.400 0 012.800 0V11 5.900a1.400 1.400 0 012.800 0V12 8.300a1.400 1.400 0 012.800 0V14.500c0 3.700-2.400 6.200-5.900 6.200-2.700 0-4.200-1-5.500-3.100L4.500 13.200c-.900-1.500 1-2.900 2.200-1.700z"/>'),
  orbit: way('<path d="M20.300 9.200C18.900 7.300 15.700 6 12 6c-5 0-9 2.500-9 5.500S7 17 12 17c1 0 1.900-.100 2.800-.300"/><path d="M12.300 13.700l2.900 2.900-2.700 3.100M12 3v5.500"/>'),
  park: own(park),
  label: own(label),
  cut: own(cut),
  cutTurn: own(cutTurn),
  cutAngle: own(cutAngle),
  undo: line('<path d="M6.500 4L3 7.500l3.500 3.500"/><path d="M3.500 7.500H11a4 4 0 010 8H7.500"/>'),
  redo: line('<path d="M11.500 4L15 7.500L11.500 11"/><path d="M14.500 7.500H7a4 4 0 000 8h3.500"/>'),
  // the same lines as the three for cutting: a lot, and how much of it a block covers
  fillLot: `<svg class="own" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 5.5L15.5 3V15H2.5Z" fill="currentColor" fill-opacity=".45"/></svg>`,
  // what a park starts with
  grass: small('<path d="M2 15.200H16M9 15V6.500M8.300 15C8.300 11.200 6.800 9 4 8M9.700 15C9.700 11.200 11.200 9 14 8"/>'),
  path: small('<path d="M3.500 15.500C3.500 10.500 10 9.500 8.500 2.500M9.500 15.500C9.500 12 14.500 9 12 2.500"/>'),
  trees: small('<circle cx="9" cy="6.500" r="4.300"/><path d="M9 8V15.500M6 15.500H12"/>'),
  fullPark: small('<circle cx="5.300" cy="5.800" r="3.200"/><path d="M5.300 7.500V15.500M10 15.500C10 11.500 14 11 12.600 3M14.200 15.500C14.200 13 17 10.500 15.600 3"/>'),
  straight: `<svg class="own" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 5.5L15.5 3V15H2.5Z"/><path d="M5.500 7.500H12.500V12.500H5.500Z" fill="currentColor" stroke="none"/></svg>`,
};

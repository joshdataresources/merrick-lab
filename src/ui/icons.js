// The icons that came with the user's layout of 2026-12-23, as they are in the file. They take the color of the text around them.
import park from '../icons/park.svg?raw';
import label from '../icons/label.svg?raw';
import path from '../icons/path.svg?raw';
import fountain from '../icons/fountain.svg?raw';
import cut from '../icons/cut.svg?raw';
import cutTurn from '../icons/cut-turn.svg?raw';

const own = (svg) => svg.trim().replace(/#0F172A/gi, 'currentColor').replace('<svg', '<svg class="own" aria-hidden="true"');
/** What a drag does. They are drawn for the smaller buttons of the view. */
const way = (art) => `<svg class="way" viewBox="0 0 24 24" aria-hidden="true">${art}</svg>`;
export const ICONS = {
  select: way('<path d="M7 3.500l11 9.500-5.300.900 3 5.900-2.600 1.300-3-5.900-3.100 3.700z"/>'),
  move: way('<path d="M8 12.500V6.300a1.400 1.400 0 012.800 0V11 4.700a1.400 1.400 0 012.800 0V11 5.900a1.400 1.400 0 012.800 0V12 8.300a1.400 1.400 0 012.800 0V14.500c0 3.700-2.400 6.200-5.900 6.200-2.700 0-4.200-1-5.500-3.100L4.500 13.200c-.900-1.500 1-2.900 2.200-1.700z"/>'),
  orbit: way('<path d="M20.300 9.200C18.900 7.300 15.700 6 12 6c-5 0-9 2.500-9 5.500S7 17 12 17c1 0 1.900-.100 2.800-.300"/><path d="M12.300 13.700l2.900 2.900-2.700 3.100M12 3v5.500"/>'),
  park: own(park),
  label: own(label),
  path: own(path),
  fountain: own(fountain),
  cut: own(cut),
  cutTurn: own(cutTurn),
};

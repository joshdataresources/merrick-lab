// The icons that came with the user's layout of 2026-12-23, as they are in the file. They take the color of the text around them.
import park from '../icons/park.svg?raw';
import label from '../icons/label.svg?raw';
import path from '../icons/path.svg?raw';
import fountain from '../icons/fountain.svg?raw';
import cut from '../icons/cut.svg?raw';
import cutTurn from '../icons/cut-turn.svg?raw';

const own = (svg) => svg.trim().replace(/#0F172A/gi, 'currentColor').replace('<svg', '<svg class="own" aria-hidden="true"');
export const ICONS = { park: own(park), label: own(label), path: own(path), fountain: own(fountain), cut: own(cut), cutTurn: own(cutTurn) };

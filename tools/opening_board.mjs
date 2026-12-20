// Prints what stands on the board when the app opens, as JSON, for tools/check_fit.py. It uses the app's own code.
import { readFileSync } from 'node:fs';
import { opening, show } from '../src/layout/board.js';
import { readBoard } from '../src/layout/design.js';
import { groundOf } from '../src/layout/edits.js';

const data = JSON.parse(readFileSync(new URL('../src/data/design.json', import.meta.url), 'utf8')),
  { P } = show(opening(readBoard(data))),
  first = data.buildings.length; // lots are numbered after the buildings
console.log(
  JSON.stringify({
    built: P.filter((b) => !b.cell && b.into === undefined).map((b) => ({ i: b.id, name: b.name, type: b.deck ? 'deck' : 'building', floors: b.floors, on: b.cells.map((c) => c - first), foot: groundOf(b) })),
    lines: P.filter((b) => b.cell && b.into === undefined).map((c) => c.lines),
  }),
);

import data from '../../src/data/design.json';
import { polyArea } from '../../src/layout/clip.js';
import { readBoard } from '../../src/layout/design.js';
import { start, step, show } from '../../src/layout/board.js';

export { data };
export const board = readBoard(data);
export const drawn = board.plan;
const first = start(board);
export const state = (...ops) => ops.reduce(step, first);
/** What is on the board after some changes: { P, rules, hold, made }. */
export const run = (...ops) => show(state(...ops));
export const id = (name) => drawn.findIndex((b) => b.name === name);
/** The lots, by their number in the plan's list. */
export const lot = (k) => drawn.length + k;
export const area = (polys) => polys.reduce((a, p) => a + polyArea(p), 0);
export const ground = (b) => (b.deck || b.lot ? b.foot : b.layers.filter((l) => l.y0 === 0).flatMap((l) => l.polys));
export const on = (P) => P.filter((b) => b.into === undefined && !b.cell);
export const lots = (P) => P.filter((b) => b.into === undefined && b.cell);
/** The lot that a point is on. */
export const lotAt = (P, [x, y]) =>
  lots(P).find((c) =>
    c.foot.some(([r]) => r.reduce((odd, [x0, y0], i) => {
      const [x1, y1] = r[(i + r.length - 1) % r.length];
      return y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0 ? !odd : odd;
    }, false)),
  );
export const drop = (as, ...ids) => ({ do: 'drop', as, ids });
export const EMPTY = { do: 'empty' };
/** No gaps between the floors, nothing hanging, and the height is the top one. */
export const solid = (b) => {
  if (b.lot) return true;
  const top = Math.max(...b.layers.map((l) => l.y1)),
    low = Math.min(...b.layers.map((l) => l.y0));
  return Math.abs(top - b.H) < 0.01 && low === 0 && b.layers.every((l) => l.y0 === 0 || b.layers.some((m) => Math.abs(m.y1 - l.y0) < 0.5));
};

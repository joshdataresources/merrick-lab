import data from '../../src/data/design.json';
import { polyArea } from '../../src/layout/clip.js';
import { readBoard } from '../../src/layout/design.js';
import { opening, step, show } from '../../src/layout/board.js';

export { data };
export const board = readBoard(data);
export const drawn = board.plan;
const plain = opening(board);
/** The board as it opens, after some changes. */
export const open = (...ops) => ops.reduce(step, plain);
export const opened = (...ops) => show(open(...ops));
// the same with the Blender design on it, which has buildings of every shape. The main park is cleared, so they are all whole
const loaded = open({ do: 'park', on: false }, { do: 'blender' });
export const state = (...ops) => ops.reduce(step, loaded);
/** The number that the first new lot or mass gets in state() and run(). */
export const NEW = loaded.things.length;
/** What is on the board after some changes: { P, rules, hold, made }. */
export const run = (...ops) => show(state(...ops));
export const id = (name) => drawn.findIndex((b) => b.name === name);
/** The lots, by their number in the plan's list. */
export const lot = (k) => drawn.length + k;
/** What a rounded corner can put over an edge, in sq ft: shapes are in tenths of a foot. */
export const hair = (polys) => 1 + 0.05 * polys.reduce((a, p) => a + p[0].reduce((s, [x, y], i) => s + Math.hypot(x - p[0][(i + 1) % p[0].length][0], y - p[0][(i + 1) % p[0].length][1]), 0), 0);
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
/** Takes everything off the board but some, so those have room. */
export const only = (...keep) => drawn.filter((b) => !keep.includes(b.id)).map((b) => ({ do: 'erase', id: b.id }));
/** What can be built on. */
export const land = (P) => lots(P).filter((c) => c.build).flatMap((c) => c.foot);
/** No gaps between the floors, nothing hanging, and the height is the top one. */
export const solid = (b) => {
  if (b.lot) return true;
  const top = Math.max(...b.layers.map((l) => l.y1)),
    low = Math.min(...b.layers.map((l) => l.y0));
  return Math.abs(top - b.H) < 0.01 && low === 0 && b.layers.every((l) => l.y0 === 0 || b.layers.some((m) => Math.abs(m.y1 - l.y0) < 0.5));
};
/** What stands on the board as text, one line for each mass: its size, its floors and the look of each. For comparing two boards. */
export const written = (P) =>
  on(P).map((b) => {
    const kind = b.lot ? 'surface parking' : b.deck ? `deck${b.ramp ? ' with a ramp' : ''}` : `building${b.style ? ` ${b.style}` : ''}`,
      floor = (l) => [`${+l.y0.toFixed(1)}-${+l.y1.toFixed(1)}`, Math.round(area(l.polys)), l.roof ? 'roof' : '', l.face ?? '', l.balcony === undefined ? '' : `balcony ${l.balcony}`].filter((x) => x !== '').join(' ');
    return [b.id, b.zone, kind, `${b.floors} fl`, `${+b.H.toFixed(1)} ft`, Math.round(area(ground(b))), ...b.layers.map(floor)].join(' | ');
  });

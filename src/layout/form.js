/*
 * Pure: a building floor by floor. Each floor is one layer with its own outline, and can have a face and balconies of its
 * own. A side of a floor is a wall: { wall: [p, q], n: the way it faces, len }. In ft. board.js puts these into changes.
 */
import { common, join, minus, overlap, polyArea, ringArea } from './clip.js';
import { LEAST, recount, stack } from './edits.js';

const sum = (list) => list.reduce((a, b) => a + b, 0);
const area = (polys) => sum(polys.map(polyArea));
const SHORT = 8; // ft. A shorter side is a jog, not a wall to take hold of
const ON = 0.6; // ft. A floor has a wall when one of its sides runs this close to it

/** Where the floors are: [[bottom, top], …]. A deck of more levels that is drawn as one tall one has them all, at the same height. */
function heights(b) {
  const list = stack(b);
  if (!b.deck || list.length !== 1 || b.floors < 2) return list;
  return Array.from({ length: b.floors }, (_, i) => [0, 1].map((k) => (b.H * (i + k)) / b.floors));
}
/** The floors of a building, or the levels of a deck, from the ground up: [{ y0, y1, polys, roof, face, balcony, use }, …], one layer for each. */
export function floorsOf(b) {
  const list = heights(b).map(([y0, y1]) => {
    const mid = (y0 + y1) / 2,
      on = b.layers.filter((l) => l.y0 < mid && l.y1 > mid);
    // the plain ones are a layer each already, and stay the same object
    if (on.length === 1 && Math.abs(on[0].y0 - y0) < 0.01 && Math.abs(on[0].y1 - y1) < 0.01) return on[0];
    const { face, balcony, use, high } = on[0] || {};
    return { y0, y1, polys: b.deck && on.length === 1 ? on[0].polys : join(on.flatMap((l) => l.polys)), face, balcony, ...(use && { use }), ...(high && { high }) };
  });
  return list.map((l, i) => {
    const over = i + 1 < list.length ? overlap(l.polys, list[i + 1].polys) : 0,
      roof = over < area(l.polys) - 25;
    return roof === l.roof ? l : { ...l, roof };
  });
}

/** The walls of some polygons, with the way each one faces: away from the ground inside. */
export function wallsIn(polys, least = SHORT) {
  return polys.flatMap((poly) =>
    poly.flatMap((r, h) => {
      const s = ringArea(r) > 0 === (h === 0) ? 1 : -1;
      return r
        .map((p, i) => {
          const q = r[(i + 1) % r.length],
            len = Math.hypot(q[0] - p[0], q[1] - p[1]);
          return { wall: [p, q], n: [((q[1] - p[1]) / len) * s, (-(q[0] - p[0]) / len) * s], len };
        })
        .filter((w) => w.len >= least);
    }),
  );
}

/** The wall of some polygons that a line lies on, or nothing. A line can be a part of a wall. */
export function wallAt(polys, [p, q]) {
  return wallsIn(polys, 1).find(({ wall: [a], n, len, wall }) => {
    const u = [(wall[1][0] - a[0]) / len, (wall[1][1] - a[1]) / len];
    return [p, q].every((c) => {
      const d = [c[0] - a[0], c[1] - a[1]],
        along = d[0] * u[0] + d[1] * u[1];
      return Math.abs(d[0] * n[0] + d[1] * n[1]) < ON && along > -ON && along < len + ON;
    });
  });
}

/** The ground between a wall and the same wall moved by ft the way it faces. It runs a hair into the building. */
export function strip([p, q], n, by) {
  const at = (c, d) => [c[0] + n[0] * d, c[1] + n[1] * d],
    s = by > 0 ? -0.1 : 0.1;
  return [[at(p, s), at(q, s), at(q, by), at(p, by)]];
}

/**
 * One wall, or a part of one, moved out (by above 0) or in on some floors. room: the ground it can stand on. A floor that
 * has no wall there stays as it is. The same building when nothing moves, or when a floor would be too small, in pieces, or
 * off the floor under it.
 */
export function moveWall(b, from, to, wall, by, room) {
  const floors = floorsOf(b);
  let moved = false;
  const next = floors.map((l, i) => {
    if (i < from || i > to) return l;
    const w = wallAt(l.polys, wall);
    if (!w) return l;
    const s = strip(wall, w.n, by),
      polys = by > 0 ? join([...l.polys, ...common([s], room)]) : minus(l.polys, [s], true).filter((p) => polyArea(p) > 25),
      // a piece that is off the building does not count
      whole = by > 0 ? polys.filter((p) => overlap([p], l.polys) > 1) : polys;
    if (Math.abs(area(whole) - area(l.polys)) < 1) return l;
    moved = true;
    return { ...l, polys: whole };
  });
  if (!moved) return b;
  for (let i = 0; i < next.length; i++) {
    if (next[i] !== floors[i] && (area(next[i].polys) < LEAST || next[i].polys.length > floors[i].polys.length)) return b;
    if (i && overlap(next[i].polys, next[i - 1].polys) < Math.min(LEAST, 0.2 * area(next[i].polys))) return b;
  }
  // the spaces in the model were counted at its old size
  const c = recount({ ...b, layers: next, box: undefined, was: undefined, base: undefined, turned: undefined, stalls: undefined, pulled: true });
  return { ...c, foot: from === 0 && b.foot ? next[0].polys : b.foot };
}

/** Some floors with another face, or with balconies: a value for each of them. undefined takes it away. */
export function dress(b, from, to, set) {
  const floors = floorsOf(b),
    key = Object.keys(set)[0];
  if (!floors.some((l, i) => i >= from && i <= to && l[key] !== set[key])) return b;
  return { ...b, layers: floors.map((l, i) => (i >= from && i <= to ? { ...l, ...set } : l)), was: undefined, base: undefined };
}

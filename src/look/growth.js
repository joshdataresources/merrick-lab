/* Pure: how each tree of the Render look has grown. The design gives every tree a place, a width and a height. From its place
   comes the rest: one of four shapes, a little more or less of its size, how it leans and its green. So a tree stays the way it
   is when others come or go. All of it is a look, not a survey of the real trees. */
import { dice } from '../scene/dice.js';

/**
 * The shapes, as they are in trees.js. mid and half: the middle of the crown and half of how tall that is, for a tree that is 1
 * tall. wide: how much of the width of the design it fills.
 */
export const SHAPES = [
  { mid: 0.69, half: 0.31, wide: 1 }, // round, like a maple
  { mid: 0.67, half: 0.34, wide: 0.84 }, // taller, like a linden
  { mid: 0.71, half: 0.28, wide: 1.03 }, // wide, like an oak
  { mid: 0.68, half: 0.32, wide: 0.95 }, // open, like a honey locust
];
const LEAN = 0.09, // how far one leans at most, in ft for each ft up
  WIDEST = 1.05, // against the design, so crowns stay off the walls
  LOW = 6.8; // ft. The lowest leaves are over people's heads

/** Greens, as red, green and blue against the colors in the palette. */
const GREENS = [[1, 1, 1], [0.86, 0.93, 0.94], [1.16, 1.07, 0.84], [0.93, 1.04, 0.82], [1.06, 0.98, 1.02]];

/** tree: [x, y, the ground under it, crown radius, height] in ft. Gives { kind, tall, wide, mid, half, lean: [x, y], turn, green }. */
export function growth([x, y, , r, t]) {
  const d = dice(1 + Math.abs(Math.round(x * 73.1 + y * 19.7)) % 2000000),
    kind = Math.floor(d() * SHAPES.length),
    s = SHAPES[kind],
    size = 0.88 + 0.23 * d(),
    tall = t * size,
    half = tall * s.half,
    way = d() * 6.283,
    lean = LEAN * d() ** 2,
    [a, b] = [GREENS[Math.floor(d() * GREENS.length)], GREENS[Math.floor(d() * GREENS.length)]],
    k = d(),
    light = 0.9 + 0.22 * d();
  return {
    kind,
    tall,
    wide: r * Math.min(WIDEST, s.wide * (0.9 * size + 0.11 * d())),
    mid: Math.max(tall * s.mid, LOW + half),
    half,
    lean: [Math.cos(way) * lean, Math.sin(way) * lean],
    turn: d() * 6.283,
    green: a.map((v, i) => (v + (b[i] - v) * k) * light),
  };
}

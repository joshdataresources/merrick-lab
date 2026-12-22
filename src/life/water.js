/* Pure: the drops of a fountain, around its middle and up from the ground, in ft, for one as big as in the design. */

// how high the parts of the drawn fountain are, and how far out. See drawnFountain in layout/garden.js
const TOP = { r: 0.3, z: 11.2 },
  BOWL = { r: 4.4, z: 8 },
  RIM = { r: 7.7, z: 8.3 },
  BASIN = { r: 11, z: 3.9 };
const JETS = [
  { n: 12, drops: 20, from: TOP, to: BOWL, up: 3.6, speed: 0.75 },
  { n: 28, drops: 12, from: RIM, to: BASIN, up: 0.5, speed: 0.95 },
];

/** Every drop: { a, from, to, up, speed, t0 }. a: the way it goes. t0: how far along it starts. */
export const drops = () => JETS.flatMap(({ n, drops: k, ...jet }) => Array.from({ length: n * k }, (_, i) => ({ ...jet, a: ((i % n) / n) * 2 * Math.PI, t0: Math.floor(i / n) / k + ((i % n) * 0.37) % (1 / k) })));

/** Where a drop is on its way, t from 0 to 1: [how far out, how high]. */
export const dropAt = ({ from, to, up }, t) => [from.r + (to.r - from.r) * t, from.z + (to.z - from.z) * t * t + 4 * up * t * (1 - t)];

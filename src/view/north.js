/* Pure: which way north is. Headings are in degrees clockwise from true north, 0 up to 360. */

const RAD = Math.PI / 180;
const round = (d) => ((d % 360) + 360) % 360;

/** A point of the board, in the design's axes, to the real map: ft east and north. turn: how the design lies on it. */
export const toMap = ({ a, x, y }, [px, py]) => [Math.cos(a) * px - Math.sin(a) * py + x, Math.sin(a) * px + Math.cos(a) * py + y];

/** The heading of a step in the scene, as [x, z]. Its x is east and its z is south. */
export const headingOf = ([x, z]) => round(Math.atan2(x, -z) / RAD);
/** The way back: a step of 1 in the scene, as [x, z]. */
export const stepTo = (heading) => [Math.sin(heading * RAD), -Math.cos(heading * RAD)];
/** How far to turn from one heading to another, the shorter way: less than 0 is to the left. */
export const apart = (from, to) => round(to - from + 180) - 180;

/** The heading that has the streets of the board straight up and across: the one of its own north. */
export const streetsUp = (turn) => round(-turn.a / RAD);
/** Where a tap on the compass turns the view: true north up, or in line with the streets when north is up already. */
export const nextUp = (now, streets) => (Math.abs(apart(now, 0)) < 0.5 ? streets : 0);
/** Where a heading is on the ring of the compass, clockwise from the top, while the view has another one. */
export const onRing = (heading, now) => round(heading - now);

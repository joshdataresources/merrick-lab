// How dark it is, for everything that draws the town. It goes by the time of day, never by light or dark mode. See time.js.
// And every setting of the lamps, windows and shops that are on at night in the Render look.

/** 0 by day and 1 at night. The graphics card reads it too. */
export const night = { value: 0 };
/** How bright lamps and windows are in the Render look, against the light of the sky there. 0 by day. */
export const glow = { value: 0 };

/**
 * All of it is a look, not a measurement. bright: against what a screen shows as white. high: ft from the ground to the light.
 * reach: ft around a lamp that it lights. up: how much of its light goes sideways and up, 0 to 1. Colors are red, green and blue.
 */
export const NIGHT = {
  lamp: { high: 14.7, reach: 62, bright: 0.95, up: 0, color: [1, 0.74, 0.45] }, // on the streets
  small: { high: 10.4, reach: 54, bright: 0.72, up: 0.5, color: [1, 0.76, 0.48] }, // in the parks
  roof: { high: 14.2, reach: 34, bright: 0.6, up: 0.2, color: [1, 0.86, 0.66] }, // under the roof of the station and in the hall beside it
  bounce: 0.16, // how much of the light on the ground comes back to walls and trees
  halo: { size: 3.4, bright: 0.55 }, // the soft glow at the head of a lamp. size: ft
  beam: { wide: 9.5, bright: 0.026 }, // the light in the air under it. wide: ft at the ground
  shop: { bright: 1.55, spill: 1.25, reach: 34, room: 15 }, // spill: on the sidewalk. room: ft from the glass to the back wall
  home: { bright: 0.62, share: [0.3, 0.62] }, // share: how many windows of a building are lit, from the least to the most
  office: { bright: 0.5, share: [0.2, 0.55] },
  sign: 0.75, // the signs over the shops
  leaves: { up: 0.75, bright: 1.8 }, // how much of a lamp gets up into a crown, and how much more than a wall takes of it
  deck: { bright: 0.15, color: [1, 0.7, 0.38] }, // the ceilings of parking, which show between the screens
  car: { front: 0.36, back: 0.2, glare: 0.9 }, // the light of a car on the road, and the shine of its lamps
  train: 0.95, // its windows
};

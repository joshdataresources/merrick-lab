/**
 * Hub massing rules, one set for all of downtown. Merrick has no rings. Where each number comes from:
 * cap and pts: 6 floors with a few at 10, counted in the user's Merrick vision (joshua-butler.com/merrick-tod) and
 * confirmed by the user on 2026-12-15 for the lots by the station. Shops are 15 ft and homes 10 ft, as in Hub Massing Lab.
 * wall: the lowest street wall multiple in Hub Massing Lab.
 * share and shortest: the Hub Massing Lab defaults.
 */
export const DEFAULTS = {
  cap: 65,
  pts: 4,
  wall: 1,
  share: 20,
  shortest: 55,
  view: 'design',
  built: true,
  trees: true,
  lots: true,
  names: true,
  fit: 'lot', // what a block fills: the whole 'lot', or the biggest straight 'box' in it
  color: 'type', // the design's buildings and parking by 'type', by 'zone' or all 'white'
};

export const LIMITS = {
  cap: { min: 25, max: 250, step: 5 },
  pts: { min: 0, max: 6, step: 1 },
  wall: { min: 0.5, max: 3, step: 0.25 },
  share: { min: 0, max: 100, step: 5 },
  shortest: { min: 20, max: 100, step: 5 },
};

/** Hub Massing Lab rules that Merrick keeps as they are. Heights and lengths in ft. The lists have one number per ring there, and one here. */
export const HUB = {
  swMode: 'mult',
  slopeFrom: 'built',
  ptsSetback: 'layered',
  cornerRear: 'std',
  cornerUp: 0,
  minAreaUp: 0,
  comMode: 'floors',
  comWhere: 'all',
  comFl: [1],
  comH: 15,
  resH: 10,
  rearFromR: [1],
  stepMinR: [10],
  minWallR: [30],
  bayW: 20,
};

/** Upper floors reach this far back from the front: a 100 ft deep Hub Massing Lab lot less its 30 ft rear yard. */
export const UPPER_DEPTH = 70;

export const fresh = () => JSON.parse(JSON.stringify(DEFAULTS));

/**
 * Downtown rules. Where each number comes from:
 * cap and pts: floors counted in the user's Merrick vision (joshua-butler.com/merrick-tod). Ring 1 is 6 floors
 * with a few at 10, Ring 2 is 4 floors with a few at 6. The user confirmed these on 2026-12-15. Shops are 15 ft and homes 10 ft, as in Hub Massing Lab.
 * wall: the lowest street wall multiple in Hub Massing Lab (Ring 3).
 * share and shortest: the Hub Massing Lab defaults.
 * Each list is [Ring 1, Ring 2].
 */
export const DEFAULTS = {
  cap: [65, 45],
  pts: [4, 2],
  wall: [1, 1],
  share: 20,
  shortest: 55,
  view: 'design',
  trees: true,
  rings: true,
  names: true,
};

export const LIMITS = {
  cap: { min: 25, max: 250, step: 5 },
  pts: { min: 0, max: 6, step: 1 },
  wall: { min: 0.5, max: 3, step: 0.25 },
  share: { min: 0, max: 100, step: 5 },
  shortest: { min: 20, max: 100, step: 5 },
};

/** Hub Massing Lab rules that Merrick keeps as they are. Heights and lengths in ft. */
export const HUB = {
  swMode: 'mult',
  slopeFrom: 'built',
  ptsSetback: 'layered',
  cornerRear: 'std',
  cornerUp: 0,
  minAreaUp: 0,
  comMode: 'floors',
  comWhere: 'all',
  comFl: [1, 1],
  comH: 15,
  resH: 10,
  rearFromR: [1, 1],
  stepMinR: [10, 10],
  minWallR: [30, 30],
  bayW: 20,
};

/** Upper floors reach this far back from the front: a 100 ft deep Hub Massing Lab lot less its 30 ft rear yard. */
export const UPPER_DEPTH = 70;

export const fresh = () => JSON.parse(JSON.stringify(DEFAULTS));

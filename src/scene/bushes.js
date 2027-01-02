// Bushes, in parks and on green roofs: low round plants that come down to the ground. On the map each is one smooth lump, and in
// the Render look it has leaves like the trees there.
import { app } from '../app.js';
import { leafyBushes } from '../look/trees.js';
import { mapBushes } from './trees.js';

/** Bushes as [x, y, ground height, radius, height] in ft, in map axes. */
export const bushes = (list) => (app.look ? leafyBushes(list) : mapBushes(list));

// Paths and a fountain, in the row under the Park tool: they go into the park that is picked, or into the next one that the
// tool makes.
import { app, onBoard } from '../app.js';
import { change } from '../changes.js';
import { isPark } from '../layout/garden.js';
import { fountainIn, hasOwnPaths } from '../scene/garden.js';
import { options, say } from './blocks.js';

const next = { paths: false, fountain: false };
export const NO_ROOM = 'There is no room for a fountain in this park.';

/** The park that is picked, or nothing. */
export function picked() {
  const c = app.sel == null || !onBoard() ? null : app.P[app.sel];
  return c && isPark(c, app.parkGone) ? c : null;
}
/** What shows as on: what the picked park has, or else what the next one gets. */
export function has() {
  const c = picked();
  return c ? { paths: !!c.paths || hasOwnPaths(c), fountain: !!fountainIn(c) } : { ...next };
}
/** What goes along with the change that makes a park, of what is on. */
export const along = () => Object.fromEntries(Object.entries(has()).filter(([, on]) => on));

/** Puts 'paths' or a 'fountain' in, or takes it out again. */
export function toggle(what) {
  const c = picked(),
    on = !has()[what];
  if (!c) {
    next[what] = on;
    return options();
  }
  if (what === 'paths' && hasOwnPaths(c)) return say('This park has the paths from your Blender design.');
  if (what === 'fountain' && on && !fountainIn(c, true)) return say(NO_ROOM);
  change({ do: 'garden', id: c.id, [what]: on });
}

// The changes made to the design: masses moved, floors added or removed, types switched, lots combined.
import { app } from './app.js';
import { replay, usualFloors } from './layout/edits.js';
import { forget, load, save } from './saved.js';

let after = () => {};
export const onChange = (fn) => (after = fn);

/** The design as it would be with one more change. */
export const tryOut = (c) => replay(app.plan, app.links, c ? [...app.changes, c] : app.changes, app.design.lots, app.room);
function run() {
  app.P = tryOut();
  // on a cleared board everything is new, so nothing is marked as changed
  app.cleared = app.P.some((b) => b.site && b.into !== null);
}

export function init() {
  app.changes = load(app.design);
  app.joining = false;
  app.perSpace = usualFloors(app.plan).perSpace; // sq ft for one parking space where the model has no stalls
  run();
}

function update() {
  run();
  app.joining = false;
  // a building that became part of another one hands its selection over. One that is off the board has none
  if (app.sel != null && app.S.view === 'design') {
    const b = app.P[app.sel];
    if (!b) app.sel = null;
    else if (b.into !== undefined) app.sel = b.into;
  }
  if (app.changes.length) save(app.design, app.changes);
  else forget();
  after();
}

export function change(c) {
  app.changes.push(c);
  update();
}

export function undo() {
  app.changes.pop();
  update();
}

/** How many buildings and parking are different from the drawing. Lots joined to another one count with it. */
export const changed = () => app.P.filter((b) => b.changed && !b.open && b.into === undefined).length;
/** True when the board is not as drawn, also when things were only taken away. */
export const touched = () => changed() > 0 || app.P.some((b) => b.erased || (b.site && b.into !== null));

// The changes made to the design: masses moved, floors added or removed, types switched, lots combined.
import { app } from './app.js';
import { replay } from './layout/edits.js';
import { forget, load, save } from './saved.js';

let after = () => {};
export const onChange = (fn) => (after = fn);

const run = () => (app.P = replay(app.plan, app.design.links, app.changes, app.design.lots));

export function init() {
  app.changes = load(app.design);
  app.joining = false;
  run();
}

function update() {
  run();
  app.joining = false;
  // a building that became part of another one hands its selection over
  if (app.sel != null && app.S.view === 'design') app.sel = app.P[app.sel].into ?? app.sel;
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

/** How many buildings are different from the drawing. Lots joined to another one count with it. */
export const changed = () => app.P.filter((b) => b.changed && b.into === undefined).length;

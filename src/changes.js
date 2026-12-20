// The changes made to the board and the plan, one after another, and the board after each of them.
import { app } from './app.js';
import { show, start, step } from './layout/board.js';
import { forget, load, save } from './saved.js';

let after = () => {},
  states = []; // the board before any change, and after each one
export const onChange = (fn) => (after = fn);

const last = () => states[states.length - 1];
/** The board as it would be with one more change: { P, rules, hold, made }, or nothing when the change does nothing. */
export function tryOut(c) {
  const S = step(last(), c);
  return S === last() ? null : show(S);
}

function run() {
  const v = show(last());
  app.state = last();
  app.P = v.P;
  app.rules = v.rules;
  app.hold = v.hold;
  // on a cleared board everything is new, so nothing is marked as changed
  app.cleared = v.cleared;
}

export function init() {
  app.changes = [];
  states = [start(app.board)];
  // a change that no longer does anything is left out
  for (const c of load(app.design)) {
    const S = step(last(), c);
    if (S === last()) continue;
    states.push(S);
    app.changes.push(c);
  }
  app.joining = false;
  app.perSpace = app.board.usual.perSpace; // sq ft for one parking space where the model has no stalls
  run();
}

function update() {
  run();
  app.joining = false;
  // what became part of another one hands its selection over. What is off the board has none
  if (app.sel != null && (app.S.view === 'design' || app.S.view === 'plan')) {
    const b = app.P[app.sel];
    if (!b) app.sel = null;
    else if (b.into !== undefined) app.sel = b.into;
  }
  if (app.changes.length) save(app.design, app.changes);
  else forget();
  after();
}

/** Makes a change, and picks what it made with pick. False when it did nothing. */
export function change(c, { pick = false } = {}) {
  const S = step(last(), c);
  if (S === last()) return false;
  states.push(S);
  app.changes.push(c);
  if (pick) app.sel = S.made.length ? S.made[0] : null;
  update();
  return true;
}

export function undo() {
  if (states.length < 2) return;
  states.pop();
  app.changes.pop();
  update();
}

/** How many buildings and parking are different from the drawing. Those joined to another one count with it. */
export const changed = () => app.P.filter((b) => b.changed && !b.cell && b.into === undefined).length;
/** True when the buildings are not as drawn, also when some were only taken away. */
export const touched = () => changed() > 0 || app.plan.some((b) => app.P[b.id].into !== undefined);
/** True when a zone, a lot line or a rule is not as in the plan. */
export const replanned = () => app.state.rules !== undefined && step(app.state, { do: 'plan' }) !== app.state;

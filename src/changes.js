// The changes made to the board, one after another, and the board after each of them.
import { app } from './app.js';
import { opening, show, standing, step } from './layout/board.js';
import { heldIn, PLACES, touched, without } from './layout/stays.js';
import { forget, load, openingOf, save } from './saved.js';
import START from './data/start.json';

const POPS = ['drop', 'put', 'merge', 'cut', 'split', 'shape', 'floors', 'more', 'less', 'match'];
let after = () => {},
  refused = () => {},
  states = [], // the board as it opens, and after each change
  undone = []; // what was taken back, the last one at the end: { c, S }
export const onChange = (fn) => (after = fn);
/** Called with the reason when a change is not made because a building would have to go that can't be changed. */
export const onRefuse = (fn) => (refused = fn);

const last = () => states[states.length - 1];
const asOpened = new Map(); // the board as it opens, by the number of the layout
const fresh = (n) => asOpened.get(n) ?? asOpened.set(n, opened(app.board, n)).get(n);
/**
 * The board after one more change. Reset goes back to the board as it opens, and can be undone like any other change. A
 * reset from before there was a second layout does not say which one, and means the first.
 */
const next = (c) => (c.do === 'reset' ? fresh(c.to ?? 1) : step(last(), c));
/** What a building that can't be changed says. i: its place in the list of what stays. */
export const stands = (i) => `${PLACES[app.board.stays[i].is]} stays as it is.`;
/** The same for a change that is made now: { c, S, why }. The buildings that can't be changed are left out, and nothing goes over them. */
function now(c) {
  const did = without(last(), c),
    S = next(did),
    i = did.do === 'reset' ? null : (touched(last(), S, did) ?? (S === last() && did !== c ? heldIn(S).get(c.ids.find((k) => heldIn(S).has(k)))[0] : null));
  return i === null ? { c: did, S } : { c: did, S: last(), why: stands(i) };
}
/** The board as it would be with one more change: { P, rules, hold, made }, or nothing when the change does nothing. */
export function tryOut(c) {
  const { S } = now(c);
  return S === last() ? null : show(S);
}
/** True when a change would do something. */
export const would = (c) => now(c).S !== last();

function run() {
  const v = show(last());
  app.state = last();
  app.P = v.P;
  app.rules = v.rules;
  app.hold = v.hold;
  app.homeSize = v.homeSize; // sq ft of an average home, or null until it is typed
  app.loaded = v.loaded; // the Blender design is on the board
  app.parkGone = v.parkGone; // the main park was cleared
  app.labels = v.labels; // the names the user put on it
  // the lots of the buildings that can't be changed. held: which ones stand there
  for (const [id, list] of heldIn(app.state)) app.P[id] = { ...app.P[id], kept: true, held: list };
}

/** The board as it opens: the plan with the layout the user laid out on it, or the plan alone with ?plain in the address. */
function opened(board, n) {
  let S = opening(board);
  if (!new URLSearchParams(location.search).has('plain')) for (const c of [...START.changes, ...(n > 1 ? START.sunrise : [])]) S = step(S, c);
  return { ...S, made: [] };
}

export function init() {
  app.changes = [];
  undone = [];
  asOpened.clear();
  app.opening = openingOf(app.design);
  states = [fresh(app.opening)];
  // a change that no longer does anything is left out
  for (const c of load(app.design)) {
    const S = next(c);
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
  app.asking = null;
  // what became part of another one hands its selection over. Where something went, its lot stays picked
  const b = app.P[app.sel];
  if (!b) app.sel = null;
  else if (b.into !== undefined) app.sel = b.into ?? (app.lot != null && app.P[app.lot]?.into === undefined ? app.lot : null);
  // a lot that just got a block shows the block, unless the lots are what is worked on
  if (app.sel != null && app.P[app.sel].cell && app.S.layer !== 'lot') app.sel = standing(app.P, app.sel);
  if (app.changes.length) save(app.design, app.changes, app.opening);
  else forget();
  after();
}

/** Makes a change, and picks what it made with pick. False when it did nothing. */
export function change(c, { pick = false } = {}) {
  const { S, c: did, why } = now(c);
  if (why) refused(why);
  if (S === last()) return false;
  states.push(S);
  app.changes.push(did);
  undone = [];
  if (pick) app.sel = S.made.length ? S.made[0] : null;
  // what was made pops up, and what was changed gives a little
  app.pop = POPS.includes(c.do) && S.made.length ? { ids: S.made, from: c.do === 'drop' || c.do === 'put' ? 0.02 : 0.9 } : null;
  update();
  return true;
}

export function undo() {
  if (states.length < 2) return;
  undone.push({ S: states.pop(), c: app.changes.pop() });
  update();
}
/** Makes the change again that was taken back last. A new change leaves nothing to do again. */
export function redo() {
  const u = undone.pop();
  if (!u) return;
  states.push(u.S);
  app.changes.push(u.c);
  update();
}
export const canRedo = () => undone.length > 0;

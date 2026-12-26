// The names that the user puts on the board. Each stands over what is at its place. A tap on one renames it, a drag moves it,
// and an empty name takes it away.
import THREE from '../three-global.js';
import { app, onBoard } from '../app.js';
import { change } from '../changes.js';
import { groundOf, inside } from '../layout/edits.js';
import { onMap } from '../scene/design.js';
import { say, setTool } from './blocks.js';
import { onGround, slideFrom } from './pointer.js';

const SLOP = 6, // px. Same as on the model
  LOW = 4; // ft up, where nothing stands
const v = new THREE.Vector3();
const box = () => document.getElementById('names');
let typing = null, // { id, at, el } of the one that is being named
  held = null; // { id, el, x, y, at, moved } of the one that is being dragged
let list = []; // [{ id, at, h, el }]

/** How high the top is of what stands at a point. */
const top = (at) => app.P.reduce((h, b) => (b.cell || b.into !== undefined || !groundOf(b).some((p) => inside(p, at)) ? h : Math.max(h, (b.up || 0) + b.H)), LOW);

/** Makes the labels anew after a change to the board. */
export function draw() {
  for (const l of list) l.el.remove();
  list = app.labels.map(({ id, text, at }) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'name own';
    el.dataset.label = id;
    el.textContent = text;
    el.setAttribute('aria-label', `Label ${text}`);
    box().append(el);
    return { id, at, h: top(at), el };
  });
  follow();
}

function put(el, at, h, shown) {
  const [X, Z] = onMap(at);
  v.set(X, h, Z).project(app.cam);
  el.hidden = !shown || v.z > 1 || v.z < -1;
  el.style.left = `${((v.x + 1) / 2) * app.VW}px`;
  el.style.top = `${((1 - v.y) / 2) * app.VH}px`;
}
function follow() {
  const shown = onBoard() && app.S.names;
  for (const l of list) put(l.el, held?.id === l.id && held.moved ? held.at : l.at, l.h, shown && typing?.id !== l.id);
  if (typing) put(typing.el, typing.at, typing.h, true);
  // with a tool that builds, a tap goes through to the board
  box().classList.toggle('live', ['select', 'erase', 'label'].includes(app.tool) && !app.detail);
  box().classList.toggle('moves', app.tool === 'label');
}

/** A field to type a name in, right where the label goes. l: the label to rename, or nothing for a new one at a point. */
function type(at, l = null) {
  stop(true);
  const el = document.createElement('form'),
    f = document.createElement('input');
  el.className = 'name own typing';
  f.type = 'text';
  f.maxLength = 40;
  f.placeholder = 'Name this place';
  f.setAttribute('aria-label', 'Label');
  f.value = l ? l.el.textContent : '';
  el.append(f);
  box().append(el);
  typing = { id: l?.id, at, h: l ? l.h : top(at), el };
  follow();
  el.addEventListener('submit', (e) => (e.preventDefault(), stop(true)));
  f.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') stop(false);
  });
  f.addEventListener('blur', () => stop(true));
  f.focus();
  f.select();
}
/** Done with typing. keep: false leaves it as it was. */
function stop(keep) {
  if (!typing) return;
  const { id, at, el } = typing,
    text = el.firstChild.value;
  typing = null;
  el.remove();
  if (keep && (id !== undefined || text.trim())) change({ do: 'label', text, ...(id === undefined ? { at } : { id }) });
  follow();
}

/** Puts a new label at a point of the board. */
export function place(at) {
  const [x0, y0, x1, y1] = app.design.base.map((n) => n / 10);
  setTool('select');
  if (!at || at[0] < x0 || at[0] > x1 || at[1] < y0 || at[1] > y1) return say('Tap a place on the board for the label.');
  if (!app.S.names) say('Labels are hidden. Switch Street names on, on the Display tab.');
  type(at);
}

const find = (el) => list.find((l) => l.id === +el.dataset.label);
export function init() {
  const el = box();
  el.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-label]');
    if (!b || e.button) return;
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    held = { ...find(b), el: b, x: e.clientX, y: e.clientY, pointer: e.pointerId, moved: false };
    // only the Label tool moves names. With another one a drag on them slides the view
    if (app.tool !== 'label') slideFrom(e);
  });
  el.addEventListener('pointermove', (e) => {
    if (!held || e.pointerId !== held.pointer) return;
    if (!held.moved && Math.hypot(e.clientX - held.x, e.clientY - held.y) <= SLOP) return;
    if (app.tool !== 'label') return void (held.moved = true);
    // the tip of the label is what moves over the ground, not the finger on it
    held.from = held.from || onGround({ clientX: held.x, clientY: held.y }, held.h);
    const to = onGround(e, held.h),
      l = find(held.el);
    if (!to || !held.from) return;
    held.moved = true;
    held.at = [0, 1].map((k) => l.at[k] + to[k] - held.from[k]);
    follow();
  });
  el.addEventListener('pointerup', (e) => {
    if (!held || e.pointerId !== held.pointer) return;
    const { id, at, moved, el: b } = held,
      l = find(b);
    held = null;
    if (moved) at && at !== l.at && change({ do: 'label', id, at });
    else if (app.tool === 'erase') change({ do: 'label', id, text: '' });
    else {
      if (app.tool !== 'select') setTool('select');
      type(l.at, l);
    }
  });
  el.addEventListener('pointercancel', () => ((held = null), follow()));
  // with the keyboard. A click that a pointer made was handled above
  el.addEventListener('click', (e) => e.detail === 0 && e.target.dataset.label && type(find(e.target).at, find(e.target)));
  el.addEventListener('keydown', (e) => {
    if (!e.target.dataset.label || (e.key !== 'Delete' && e.key !== 'Backspace')) return;
    e.stopPropagation();
    change({ do: 'label', id: +e.target.dataset.label, text: '' });
  });
  app.frames.push(follow);
  draw();
}

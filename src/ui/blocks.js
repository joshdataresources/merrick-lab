// The bar over the model with the tools, the same ones in every tab. Select is the one to come back to: it picks, moves and
// stretches. A block can be dragged onto a lot, or picked with a tap and then put on one.
import { app, onBoard } from '../app.js';
import { drawSelection } from '../scene/downtown.js';
import { renderer } from '../scene/renderer.js';
import { info } from './info.js';
import { set } from './panel.js';
import { clear, drop, preview, target } from './pointer.js';

const SLOP = 6; // px. Same as on the model
const SAID = 6000; // ms that a message stays
const ICON = {
  select: '<path d="M11 6l15 11-7 1.500 4 8-3.500 1.700-4-8-4.500 5z"/>',
  building: '<path d="M6 10l11-6 11 6v16l-11 6-11-6z"/><path d="M6 10l11 6 11-6M17 16v16"/><path d="M6 15.300l11 6 11-6M6 20.600l11 6 11-6" opacity=".45"/>',
  deck: '<path d="M6 15l11-6 11 6v3.500l-11 6-11-6z"/><path d="M6 15l11 6 11-6M17 21v3.500"/><path d="M7 19v7M12 21.700v7M17 24.500v7M22 21.700v7M27 19v7"/>',
  cut: '<path d="M5 10h9v16H5zM20 10h9v16h-9z"/><path d="M17 5v26" stroke-dasharray="3 3"/>',
  merge: '<path d="M5 10h24v16H5z"/><path d="M17 10v4M17 22v4" opacity=".45"/><path d="M9 18h5M25 18h-5M12 15.500l2.500 2.500-2.500 2.500M22 15.500L19.500 18l2.500 2.500"/>',
  erase: '<path d="M13 28l-7-7a2 2 0 010-2.800L17.200 7a2 2 0 012.800 0l7 7a2 2 0 010 2.800L15.800 28z"/><path d="M11.500 12.700l9.800 9.800M11 29h17"/>',
};
const svg = (k) => `<svg viewBox="0 0 34 36" aria-hidden="true">${ICON[k]}</svg>`;
const NAME = { select: 'Select', building: 'Building', deck: 'Parking', cut: 'Cut', merge: 'Merge', erase: 'Erase' };
const BAR = ['select', 'building', 'deck', null, 'cut', 'merge', 'erase'];
const HINT = {
  building: 'Tap a lot to put a building on it. Press and drag over lots to cover more than one.',
  deck: 'Tap a lot to put parking on it. Press and drag over lots to cover more than one.',
  cut: 'Tap a building or a lot to cut it straight across there, or draw a line through it.',
  merge: 'Press on a block and drag over the ones beside it. The first one sets the floors.',
  erase: 'Tap a building or parking to erase it.',
  paint: 'Tap lots to give them this zone, or press and drag over them.',
  stand: 'Tap a sidewalk or a street to stand there.',
};
/** On the Zones tab these two are for the lots, and the blocks on them go along. */
const ON_LOTS = { cut: 'Tap a lot to cut it straight across there, or draw a line through it.', merge: 'Press on a lot and drag over the ones beside it. The first one sets the zone.' };

const el = () => document.getElementById('blocks');
const dropping = () => app.tool === 'building' || app.tool === 'deck';
let quiet; // the timer of a message

/** What the tool does, and what a block fills. */
export function hint() {
  const box = document.getElementById('hint'),
    text = (app.S.tab === 'zones' && ON_LOTS[app.tool]) || HINT[app.tool];
  clearTimeout(quiet);
  box.hidden = !text;
  box.innerHTML = text
    ? `<span>${text}</span>${
        dropping()
          ? `<span class="seg" role="group" aria-label="What a block fills">${[['lot', 'Whole lot'], ['box', 'Straight box']].map(([k, l]) => `<button data-fit="${k}" aria-pressed="${app.S.fit === k}">${l}</button>`).join('')}</span>`
          : ''
      }`
    : '';
}

/** A short message over the model, gone after a while. */
export function say(text) {
  const box = document.getElementById('hint');
  clearTimeout(quiet);
  box.hidden = false;
  box.innerHTML = '<span></span>';
  box.firstChild.textContent = text;
  quiet = setTimeout(hint, SAID);
}

/** Marks the tool, or the zone to paint with, that is picked. */
export const press = () => {
  for (const b of el().querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', b.dataset.tool === app.tool);
  for (const b of document.querySelectorAll('#panel [data-zone]')) b.setAttribute('aria-pressed', app.tool === 'paint' && b.dataset.zone === app.paint);
};

/** Picks a tool. 'select' is the one that is there when no other is. */
export function setTool(tool) {
  app.tool = tool;
  clear();
  if (app.joining) {
    app.joining = false;
    info();
  }
  press();
  hint();
  drawSelection();
  // the handles make room for the next tap right away
  app.frames.forEach((f) => f());
}

/** Paints with a zone, or stops when it is the one already picked. The zone colors come up, so what was painted shows. */
export function paintWith(zone) {
  const same = app.tool === 'paint' && app.paint === zone;
  app.paint = zone;
  if (!same) set('colors', true);
  const box = document.querySelector('#panel [data-show="colors"]');
  if (box) box.checked = app.S.colors;
  setTool(same ? 'select' : 'paint');
}

const tool = (k) => `<button data-tool="${k}" aria-pressed="false">${svg(k)}<span>${NAME[k]}</span></button>`;
/** Today and the view from the street are for looking, so they have no tools. */
export function show() {
  const on = onBoard() && !app.street;
  if (!on && app.tool !== 'select') setTool('select');
  el().hidden = !on;
}

export function init() {
  el().innerHTML = BAR.map((k) => (k ? tool(k) : '<span class="bdiv"></span>')).join('');
  press();
  const chip = document.getElementById('chip');
  let held = null, // the block being dragged off the bar
    dragged = false;

  document.getElementById('hint').addEventListener('click', (e) => {
    const { fit } = e.target.dataset;
    if (!fit) return;
    app.S.fit = fit;
    hint();
    document.querySelector(`#hint [data-fit="${fit}"]`).focus();
  });
  el().addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-tool]');
    dragged = false;
    if (!b || e.button || (b.dataset.tool !== 'building' && b.dataset.tool !== 'deck')) return;
    held = { as: b.dataset.tool, x: e.clientX, y: e.clientY, id: null };
    b.setPointerCapture(e.pointerId);
  });
  el().addEventListener('pointermove', (e) => {
    if (!held) return;
    if (!dragged) {
      if (Math.hypot(e.clientX - held.x, e.clientY - held.y) <= SLOP) return;
      dragged = true;
      setTool(held.as); // so the lots show
      chip.innerHTML = svg(held.as);
      chip.hidden = false;
    }
    chip.style.left = `${e.clientX}px`;
    chip.style.top = `${e.clientY}px`;
    const h = document.elementFromPoint(e.clientX, e.clientY) === renderer.domElement ? target(e) : { id: null };
    held.id = h.id;
    held.at = h.at;
    preview(h.id == null ? null : [h.id], held.as, h.at);
  });
  const done = (keep) => {
    if (!held) return;
    const { as, id, at } = held;
    held = null;
    if (!dragged) return;
    // some browsers send a click after a drag, and some don't
    setTimeout(() => (dragged = false));
    chip.hidden = true;
    preview(null);
    if (keep && id != null) drop([id], as, at);
    else setTool('select');
  };
  el().addEventListener('pointerup', () => done(true));
  el().addEventListener('pointercancel', () => done(false));
  el().addEventListener('click', (e) => {
    const b = e.target.closest('button');
    // the click that ends a drag is not a tap
    if (!b || dragged) return (dragged = false);
    const { tool: t } = b.dataset;
    setTool(app.tool === t ? 'select' : t);
  });
}

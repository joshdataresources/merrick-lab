// The bar over the model with the tools. Select is the one to come back to: it picks, moves and stretches. A block can be
// dragged onto a lot, or picked with a tap and then put on one.
import { app, onDesign } from '../app.js';
import { change } from '../changes.js';
import { ZONES } from '../rules/zones.js';
import { buildDowntownScene, drawSelection } from '../scene/downtown.js';
import { renderer } from '../scene/renderer.js';
import { info, select } from './info.js';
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
  empty: '<path d="M4 20l13-7 13 7-13 7z"/><path d="M10.500 16.500l13 7M23.500 16.500l-13 7" opacity=".45"/>',
};
const svg = (k) => `<svg viewBox="0 0 34 36" aria-hidden="true">${ICON[k]}</svg>`;
const NAME = { select: 'Select', building: 'Building', deck: 'Parking', cut: 'Cut', merge: 'Merge', erase: 'Erase' };
const BAR = { design: ['select', 'building', 'deck', null, 'cut', 'merge', 'erase'], plan: ['select', 'cut', 'merge', null] };
const HINT = {
  building: 'Tap a lot to put a building on it. Press and drag over lots to cover more than one.',
  deck: 'Tap a lot to put parking on it. Press and drag over lots to cover more than one.',
  cut: 'Tap a building or a lot to cut it straight across there, or draw a line through it.',
  merge: 'Press on a building or a lot and drag over the ones beside it. The first one sets the type and the floors.',
  erase: 'Tap a building or parking to erase it.',
  paint: 'Tap lots to give them this zone, or press and drag over them.',
};
const PLAN = { cut: 'Tap a lot to cut it straight across there, or draw a line through it.', merge: 'Press on a lot and drag over the ones beside it. The first one sets the zone.' };

const el = () => document.getElementById('blocks');
const dropping = () => app.tool === 'building' || app.tool === 'deck';
let quiet; // the timer of a message

/** What the tool does, and what a block fills. */
function hint() {
  const box = document.getElementById('hint'),
    text = (app.S.view === 'plan' && PLAN[app.tool]) || HINT[app.tool];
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

const press = () => {
  for (const b of el().querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', b.dataset.tool === app.tool && (b.dataset.tool !== 'paint' || b.dataset.zone === app.paint));
};

/** Picks a tool. 'select' is the one that is there when no other is. */
export function setTool(tool) {
  const had = app.tool;
  app.tool = tool;
  clear();
  if (app.joining) {
    app.joining = false;
    info();
  }
  press();
  hint();
  // the open lots come up while there is something to do with them
  if (onDesign() && !app.S.lots && (had === 'select') !== (tool === 'select')) buildDowntownScene();
  else drawSelection();
  // the handles make room for the next tap right away
  app.frames.forEach((f) => f());
}

const tool = (k) => `<button data-tool="${k}" aria-pressed="false">${svg(k)}<span>${NAME[k]}</span></button>`;
const swatch = ([k, z]) => `<button class="sw" data-tool="paint" data-zone="${k}" aria-pressed="false" title="${z.name}"><i style="background:var(--z${k})"></i><span>${z.tag || z.short}</span></button>`;
let drawn;
/** The design has every tool. The plan has the ones for lots, and a swatch for each zone to paint with. */
export function show() {
  const view = app.S.view,
    on = (view === 'design' && app.S.built) || view === 'plan';
  el().hidden = !on;
  if (view !== drawn && on) {
    el().innerHTML =
      BAR[view].map((k) => (k ? tool(k) : '<span class="bdiv"></span>')).join('') +
      (view === 'plan' ? `<span class="paints">${Object.entries(ZONES).map(swatch).join('')}</span>` : `<span class="bdiv"></span><button id="empty">${svg('empty')}<span>Clear board</span></button>`);
    el().dataset.view = view;
  }
  if (view !== drawn || !on) {
    drawn = view;
    if (app.tool !== 'select') setTool('select');
    else press();
    hint();
  }
}

export function init() {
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
    if (b.id === 'empty') {
      setTool('select');
      select(null);
      change({ do: 'empty' });
      return;
    }
    const { tool: t, zone } = b.dataset,
      same = app.tool === t && (t !== 'paint' || app.paint === zone);
    if (zone) app.paint = zone;
    setTool(same ? 'select' : t);
  });
}

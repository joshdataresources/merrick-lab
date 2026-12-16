// The bar over the model: a building block, a parking block on stilts, the eraser, and a clear board. A block can be
// dragged onto a lot, or picked with a tap and then used on one lot after another.
import { app } from '../app.js';
import { change } from '../changes.js';
import { buildDowntownScene } from '../scene/downtown.js';
import { renderer } from '../scene/renderer.js';
import { select } from './info.js';
import { drop, preview, target } from './pointer.js';

const SLOP = 6; // px. Same as on the model
const ICON = {
  building: '<path d="M6 10l11-6 11 6v16l-11 6-11-6z"/><path d="M6 10l11 6 11-6M17 16v16"/><path d="M6 15.300l11 6 11-6M6 20.600l11 6 11-6" opacity=".45"/>',
  deck: '<path d="M6 15l11-6 11 6v3.500l-11 6-11-6z"/><path d="M6 15l11 6 11-6M17 21v3.500"/><path d="M7 19v7M12 21.700v7M17 24.500v7M22 21.700v7M27 19v7"/>',
  erase: '<path d="M13 28l-7-7a2 2 0 010-2.800L17.200 7a2 2 0 012.800 0l7 7a2 2 0 010 2.800L15.800 28z"/><path d="M11.500 12.700l9.800 9.800M11 29h17"/>',
  empty: '<path d="M4 20l13-7 13 7-13 7z"/><path d="M10.500 16.500l13 7M23.500 16.500l-13 7" opacity=".45"/>',
};
const svg = (k) => `<svg viewBox="0 0 34 36" aria-hidden="true">${ICON[k]}</svg>`;
const TOOLS = [
  ['building', 'Building'],
  ['deck', 'Parking'],
  ['erase', 'Erase'],
];
const HINT = {
  building: 'Tap a lot to fill it with a building. Press and drag across lots to cover more than one.',
  deck: 'Tap a lot to fill it with parking. Press and drag across lots to cover more than one.',
  erase: 'Tap a building or parking to erase it.',
};

const el = () => document.getElementById('blocks');

/** Picks a block or the eraser, or puts it away with null. */
export function setTool(tool) {
  const had = app.tool;
  app.tool = tool;
  app.joining = false;
  preview(null);
  for (const b of el().querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', b.dataset.tool === tool);
  const hint = document.getElementById('hint');
  hint.hidden = !tool;
  hint.textContent = HINT[tool] || '';
  // the open lots come up while there is something to drop on them
  if (!app.S.lots && !had !== !tool) buildDowntownScene();
  // the handles make room for the next tap right away
  app.frames.forEach((f) => f());
}

/** Only the design can be built on. */
export function show() {
  const on = app.S.view === 'design' && app.S.built;
  el().hidden = !on;
  if (!on && app.tool) setTool(null);
}

export function init() {
  el().innerHTML = `${TOOLS.map(([k, l]) => `<button data-tool="${k}" aria-pressed="false">${svg(k)}<span>${l}</span></button>`).join('')}<span class="bdiv"></span><button id="empty">${svg('empty')}<span>Clear board</span></button>`;
  const chip = document.getElementById('chip');
  let held = null, // the block being dragged off the bar
    dragged = false;

  el().addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-tool]');
    dragged = false;
    if (!b || e.button || b.dataset.tool === 'erase') return;
    held = { as: b.dataset.tool, x: e.clientX, y: e.clientY, id: null };
    b.setPointerCapture(e.pointerId);
  });
  el().addEventListener('pointermove', (e) => {
    if (!held) return;
    if (!dragged) {
      if (Math.hypot(e.clientX - held.x, e.clientY - held.y) <= SLOP) return;
      dragged = true;
      if (app.tool) setTool(null);
      app.tool = held.as; // so the lots show
      if (!app.S.lots) buildDowntownScene();
      chip.innerHTML = svg(held.as);
      chip.hidden = false;
    }
    chip.style.left = `${e.clientX}px`;
    chip.style.top = `${e.clientY}px`;
    held.id = document.elementFromPoint(e.clientX, e.clientY) === renderer.domElement ? target(e) : null;
    preview(held.id == null ? null : [held.id], held.as);
  });
  const done = (keep) => {
    if (!held) return;
    const { as, id } = held;
    held = null;
    if (!dragged) return;
    // some browsers send a click after a drag, and some don't
    setTimeout(() => (dragged = false));
    chip.hidden = true;
    preview(null);
    app.tool = null;
    if (keep && id != null) drop([id], as);
    else if (!app.S.lots) buildDowntownScene();
  };
  el().addEventListener('pointerup', () => done(true));
  el().addEventListener('pointercancel', () => done(false));
  el().addEventListener('click', (e) => {
    const b = e.target.closest('button');
    // the click that ends a drag is not a tap
    if (!b || dragged) return (dragged = false);
    if (b.id === 'empty') {
      select(null);
      change({ do: 'empty' });
    } else setTool(app.tool === b.dataset.tool ? null : b.dataset.tool);
  });
}

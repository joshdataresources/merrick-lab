// The tools at the top left, the same ones in every tab, on two cards: what works on the things that are there, and what puts
// new ones on the board. The Build tab says whether they work on the buildings, or on the lots under them. Select, which picks,
// moves and stretches, is the first one and the one to come back to. Move and Orbit are tools too, and are with the buttons of
// the view (rail.js). An object can be dragged onto the board, or picked with a tap and then put on it. What a tool does shows
// when one hovers over it. Under the tools of a card a row opens that says what to do now, with the options of the tool.
import { app, onBoard } from '../app.js';
import { standing } from '../layout/board.js';
import { buildDowntownScene, drawSelection } from '../scene/downtown.js';
import { renderer } from '../scene/renderer.js';
import { info } from './info.js';
import { ICONS } from './icons.js';
import { place } from './labels.js';
import { hands } from '../scene/cameras.js';
import { restyle, showTools } from './panel.js';
import { clear, cutWay, drop, preview, target } from './pointer.js';
import { lightStreets } from '../view/aim.js';
import { named } from './keys.js';
import { help } from './tip.js';

const SLOP = 6; // px. Same as on the model
const SAID = 6000; // ms that a message stays
const ICON = {
  building: '<path d="M6 10l11-6 11 6v16l-11 6-11-6z"/><path d="M6 10l11 6 11-6M17 16v16"/><path d="M6 15.300l11 6 11-6M6 20.600l11 6 11-6" opacity=".45"/>',
  deck: '<path d="M6 15l11-6 11 6v3.500l-11 6-11-6z"/><path d="M6 15l11 6 11-6M17 21v3.500"/><path d="M7 19v7M12 21.700v7M17 24.500v7M22 21.700v7M27 19v7"/>',
  cut: '<path d="M5 10h9v16H5zM20 10h9v16h-9z"/><path d="M17 5v26" stroke-dasharray="3 3"/>',
  merge: '<path d="M5 10h24v16H5z"/><path d="M17 10v4M17 22v4" opacity=".45"/><path d="M9 18h5M25 18h-5M12 15.500l2.500 2.500-2.500 2.500M22 15.500L19.500 18l2.500 2.500"/>',
  erase: '<path d="M13 28l-7-7a2 2 0 010-2.800L17.200 7a2 2 0 012.800 0l7 7a2 2 0 010 2.800L15.800 28z"/><path d="M11.500 12.700l9.800 9.800M11 29h17"/>',
};
const svg = (k) => ICONS[k] ?? `<svg viewBox="0 0 34 36" aria-hidden="true">${ICON[k]}</svg>`;
const NAME = { select: 'Select', move: 'Move', orbit: 'Orbit', building: 'Building', deck: 'Parking', park: 'Park', label: 'Label', cut: 'Cut', merge: 'Merge', erase: 'Erase' };
const CARDS = [['Modify', ['select', 'cut', 'merge', 'erase']], ['Objects', ['building', 'deck', 'park', 'label']]];
const OBJECTS = CARDS[1][1];
/** The key of each tool. */
export const KEYS = { select: 'V', cut: 'C', merge: 'G', erase: 'E', building: 'B', deck: 'P', park: 'K', label: 'L', move: 'M', orbit: 'O' };
/** What a drag on the model does: the tools that change nothing, and the one to come back to. Their keys work where there are no other tools too. */
const WAYS = ['select', 'move', 'orbit'];
/** The tool that a key picks now, or nothing. */
export const byKey = (key) => Object.keys(KEYS).find((k) => KEYS[k] === key && (WAYS.includes(k) || (!el().hidden && !el().querySelector(`[data-tool="${k}"]`).disabled)));
/** What each tool does, for the bubble over it: for buildings, and for lots where that is something else. */
const TIP = {
  select: ['Tap a building to pick it. Then drag it to move it, and pull its handles to stretch it or add floors. A drag on anything else slides the view. Esc lets go of what is picked.', 'Tap a lot to pick it. Pull its orange handles to move its lot lines. A drag on anything else slides the view.'],
  move: ['Dragging slides the view and changes nothing on the board. Hold Space to do it for a moment with any tool.'],
  orbit: ['Dragging turns the view and changes nothing on the board.'],
  building: ['Tap a lot to put a building on it. Press and drag over lots to cover more than one, or drag this button onto a lot.'],
  deck: ['Tap a lot to put parking on it. Press and drag over lots to cover more than one, or drag this button onto a lot.'],
  park: ['Tap a lot to make it a park. Press and drag over lots to make more, or drag this button onto a lot. What stands there goes. The buttons say what it starts with: only grass, a path, trees or the full layout. A park that is there already gets that too. Its card has other types, and what is in it.'],
  label: ['Tap a place to put a name there, or drag this button onto the board. Tap a label to rename it, and drag it to move it.'],
  cut: ['Tap a building to cut it straight across there, or draw a line through it. The buttons say which way a tap cuts, and R goes to the next one.', 'Tap a lot to cut it straight across there, or draw a line through it. The buttons say which way a tap cuts, and R goes to the next one. Its plain block is cut with it.'],
  merge: ['Tap two buildings side by side, or press on one and drag over the others. The first one sets the floors. The lots under them stay as they are.', 'Tap two lots side by side, or press on one and drag over the others. The first one sets the zone. Their plain blocks become one too.'],
  erase: ['Tap a building, parking, a park or a label to take it off the board. The lot stays.', 'Lots can not be erased. Merge one with a lot beside it.'],
};
/** One line for what to do now, with the tool that is picked. */
const HINT = {
  building: ['Tap a lot for the building'],
  deck: ['Tap a lot for the parking'],
  park: ['Tap a lot to make it a park'],
  label: ['Tap a place to name it'],
  cut: ['Tap a building to cut it', 'Tap a lot to cut it'],
  merge: ['Tap the first building', 'Tap the first lot'],
  erase: ['Tap a building or a park to erase it'],
  paint: ['Tap or drag over lots to paint them'],
  stand: ['Tap a sidewalk or a street to stand there'],
};
/** What the row of a tool has besides that: buttons with an icon. on: the ones that are on, by their names. */
const FIT = { name: 'What a block fills', list: [['lot', 'Fill lot', ICONS.fillLot], ['box', 'Straight box', ICONS.straight]], on: () => ({ [app.S.fit]: true }), pick: (k) => ((app.S.fit = k), options()) };
const OPTIONS = {
  cut: { name: 'Way to cut', list: [['across', 'Straight across', ICONS.cut], ['turn', 'The other way', ICONS.cutTurn], ['angle', 'At an angle', ICONS.cutAngle]], on: () => ({ [app.cut.way]: true }), pick: (k) => cutWay(k) },
  building: FIT,
  deck: FIT,
  park: { name: 'What a park starts with', list: [['grass', 'Grass', ICONS.grass], ['path', 'Path', ICONS.path], ['trees', 'Trees', ICONS.trees], ['full', 'Full layout', ICONS.fullPark]], on: () => ({ [app.S.park]: true }), pick: (k) => ((app.S.park = k), options()) },
};
/** The text for what the tools work on now. */
const say_ = (t) => t && (t[app.S.layer === 'lot' ? 1 : 0] || t[0]);

const el = () => document.getElementById('blocks');
let quiet; // the timer of a message

/** What to do now with the tool that is on. */
function now() {
  if (app.tool === 'merge' && app.joining) return `Tap a ${app.S.layer === 'lot' ? 'lot' : 'neighbor'} outlined in violet to add it`;
  if (app.tool === 'cut' && app.cut.way === 'angle') return app.cut.from ? 'Tap where the cut ends' : 'Tap where the cut starts';
  return say_(HINT[app.tool]);
}
/** The row under the tools of a card: what to do now, and the options of the tool. */
export function options() {
  const t = app.tool;
  CARDS.forEach(([, list], i) => {
    const row = el().querySelectorAll('.opts')[i],
      on = list.includes(t) && !!HINT[t];
    row.hidden = !on;
    if (!on) return;
    const [says, more] = row.children,
      text = now(),
      o = OPTIONS[t],
      html = help(say_(TIP[t]), NAME[t]) + (o ? `<span class="step" role="group" aria-label="${o.name}">${o.list.map(([k, l, svg]) => `<button data-opt="${k}" aria-label="${l}" data-tip="${l}">${svg}</button>`).join('')}</span>` : '');
    if (says.textContent !== text) says.textContent = text;
    // the buttons stay the same ones, so the keyboard stays where it is
    if (row.dataset.of !== html) {
      row.dataset.of = html;
      more.innerHTML = html;
    }
    const down = o?.on();
    for (const b of more.querySelectorAll('[data-opt]')) b.setAttribute('aria-pressed', !!down[b.dataset.opt]);
  });
}

/** The row of the tool that is on. A tool that is on no card has its line over the model. */
export function hint() {
  const box = document.getElementById('hint'),
    text = CARDS.some(([, list]) => list.includes(app.tool)) ? null : now();
  clearTimeout(quiet);
  box.hidden = !text;
  box.textContent = text || '';
  options();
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
  const buttons = [...document.querySelectorAll('#blocks [data-tool], #rail [data-tool]')],
    on = app.hand ? 'move' : app.tool;
  for (const b of buttons) b.setAttribute('aria-pressed', b.dataset.tool === on);
  for (const b of document.querySelectorAll('#panel [data-zone]')) b.setAttribute('aria-pressed', app.tool === 'paint' && b.dataset.zone === app.paint);
  for (const b of buttons) b.dataset.tip = say_(TIP[b.dataset.tool]);
  el().querySelector('[data-tool="erase"]').disabled = app.S.layer === 'lot';
};

/** What the tools work on: the buildings ('mass') or the lots ('lot'). The same place stays picked. */
export function setLayer(layer) {
  if (app.S.layer === layer) return;
  app.S.layer = layer;
  app.joining = false;
  if (layer === 'lot' && app.tool === 'erase') app.tool = 'select';
  clear();
  const b = app.sel == null ? null : app.P[app.sel];
  if (b) {
    if (layer === 'lot') app.sel = b.cell ? b.id : (b.cells.includes(app.lot) ? app.lot : b.cells[0]) ?? null;
    else if (b.cell) ((app.lot = b.id), (app.sel = standing(app.P, b.id)));
  }
  buildDowntownScene();
  press();
  hint();
  info();
  showTools();
  app.frames.forEach((f) => f());
}

/** Picks a tool. 'select' is the one that is there when no other is. */
export function setTool(tool) {
  app.tool = tool;
  hands();
  clear();
  lightStreets(tool === 'stand');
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

/** Moves the view with any tool while a key is held, and then goes back to that tool. */
export function hold(on) {
  if (!!app.hand === on) return;
  app.hand = on;
  document.querySelector('.app').classList.toggle('hand', on);
  hands();
  clear();
  press();
}

/** Paints with a zone, or stops when it is the one already picked. The zone colors come up, so what was painted shows. */
export function paintWith(zone) {
  const same = app.tool === 'paint' && app.paint === zone;
  app.paint = zone;
  if (!same) restyle('zones');
  setTool(same ? 'select' : 'paint');
}

/** The button of a tool. It is the same one on its card and in the view, where it has the look of the buttons around it. */
export const tool = (k, look = '') => `<button class="${look}" data-tool="${k}" aria-keyshortcuts="${KEYS[k]}" aria-pressed="false">${svg(k)}<span>${named(NAME[k], KEYS[k])}</span></button>`;
/** Picks the tool of a button that was pressed. The one that is on goes back to Select. */
export const toggle = (k) => setTool(app.tool === k ? 'select' : k);
/** Today and the view from the street are for looking, so they have no tools. The ones that move the view stay, but not on the street. */
export function show() {
  const on = onBoard() && !app.street && !app.detail;
  if (!on && app.tool !== 'select' && (app.street || !['move', 'orbit'].includes(app.tool))) setTool('select');
  el().hidden = !on;
  document.querySelector('.app').classList.toggle('bare', !on);
}

export function init() {
  el().innerHTML = CARDS.map(([name, list]) => `<div class="tools glass" role="group" aria-label="${name}"><div class="keys">${list.map((k) => tool(k)).join('')}</div><div class="opts" hidden><span aria-live="polite"></span><span class="more"></span></div></div>`).join('');
  press();
  const chip = document.getElementById('chip');
  let held = null, // the block being dragged off the bar
    dragged = false;

  el().addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-tool]');
    dragged = false;
    if (!b || e.button || !OBJECTS.includes(b.dataset.tool)) return;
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
    // a park goes on the lot, also when a building stands in the way
    if (held.as === 'park') held.id = h.lot ?? null;
    preview(held.id == null ? null : [held.id], held.as, h.at);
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
    if (keep && as === 'label' && at) place(at);
    else if (keep && id != null && as !== 'label') drop([id], as, at);
    else setTool('select');
  };
  el().addEventListener('pointerup', () => done(true));
  el().addEventListener('pointercancel', () => done(false));
  el().addEventListener('click', (e) => {
    const b = e.target.closest('button');
    // the click that ends a drag is not a tap
    if (!b || dragged) return (dragged = false);
    const { tool: t, opt } = b.dataset;
    if (t) toggle(t);
    if (opt) OPTIONS[app.tool]?.pick(opt);
  });
}

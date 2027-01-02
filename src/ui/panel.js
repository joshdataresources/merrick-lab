// The panel: what it is for changes with its tab, and the board never does.
import { app, onBoard } from '../app.js';
import { canRedo, canUndo, change, onChange, onRefuse, openLayout, redo, undo, would } from '../changes.js';
import { offRule, openLots } from '../layout/board.js';
import { polyArea } from '../layout/clip.js';
import { MOST_FLOORS, parkingArea, spacesIn } from '../layout/edits.js';
import { isPark } from '../layout/garden.js';
import { usesIn } from '../layout/uses.js';
import { BUILT, T1, TODAY_SPACES, USUAL, ZONES } from '../rules/zones.js';
import { asText, dropLayout, earlier, freeName, layouts, OPENING, saveLayout } from '../saved.js';
import { setLook } from '../look/render.js';
import { garagesNow } from '../scene/decks.js';
import { buildDowntownScene, drawSelection, redraw } from '../scene/downtown.js';
import { placeNames } from '../scene/loop.js';
import { showSuburb } from '../scene/outskirts.js';
import { fill, toTop } from './card.js';
import { exportView } from '../view/export.js';
import { eye, EYE, leave, setEye } from '../view/street.js';
import * as blocks from './blocks.js';
import { fromAbove, toStreet } from './detail.js';
import { ICONS } from './icons.js';
import { info, select } from './info.js';
import * as keys from './keys.js';
import { draw as drawLabels } from './labels.js';
import { clear } from './pointer.js';
import { againstToday, spacesText } from './spaces.js';
import { esc, help, row } from './tip.js';
import { setTheme, theme, THEMES } from './theme.js';
import { USE_KEYS, useAreas, useCounts } from './uses.js';
import { setSound } from '../life/sound.js';
import { TOWN } from '../look/palette.js';

const $ = (id) => document.getElementById(id);

/** Puts the changes on the clipboard. Where the browser has no clipboard to write to, a field that is picked is copied. */
async function copyBoard() {
  const text = asText(app.design, app.changes, app.opening);
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const f = document.createElement('textarea');
    f.value = text;
    f.readOnly = true;
    f.style.cssText = 'position:fixed;opacity:0';
    document.body.append(f);
    f.select();
    const done = document.execCommand('copy');
    f.remove();
    if (!done) return blocks.say('Your browser did not let the board be copied.');
  }
  blocks.say('Your board is copied. Paste it in a message.');
}
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const total = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const btn = (id, label, tip) => `<button class="btn" id="${id}"${tip ? ` data-tip="${tip}"` : ''}>${label}</button>`;
const check = (key, label, tip) => row(`show-${key}`, label, tip, `<input type="checkbox" id="show-${key}" data-show="${key}" ${app.S[key] ? 'checked' : ''} />`);
/** A smaller row of tabs, inside a panel. kind: the name of what one of them picks. */
const tabs = (label, kind, list, on) => `<div class="tabs" role="group" aria-label="${label}">${list.map(([k, l, t]) => `<button data-${kind}="${k}" aria-pressed="${k === on}"${t ? ` data-tip="${t}"` : ''}>${l}</button>`).join('')}</div>`;
const section = (html) => `<section>${html}</section>`;
/** A heading with an explanation that follows the board, and the lines under it. */
const fact = (id, name) => `<h3>${name}${help('', name.toLowerCase()).replace('data-tip', `id="${id}Tip" data-tip`)}</h3><p class="fact" id="${id}"></p>`;

const TABS = [
  ['build', 'Build'],
  ['zones', 'Zones'],
  ['display', 'Display'],
  ['today', 'Today'],
];
const LAYERS = [
  ['mass', 'Edit buildings', 'Select, cut and merge work on the buildings and parking. The lots under them stay as they are.'],
  ['lot', 'Edit lots', 'Select, cut and merge work on the lots. The buildings fade, and lots are orange.'],
];
const LOOKS = [
  ['materials', 'Materials', 'Every building in its own colors, with windows and shops.'],
  ['white', 'White mass', 'Plain white massing, without windows and shops.'],
  ['zones', 'Zone color', 'The lots and buildings in the colors of their zones.'],
];

/** A layout from an earlier version opens in the version it was made in. */
const older = () => (earlier() && location.protocol === 'https:' ? `<p class="note">Your layout from an earlier version is still saved. <a href="${earlier()}">Open it there</a>.</p>` : '');

// ---- Build

const build = () =>
  section(`<h3>Build target</h3>${tabs('What the tools work on', 'layer', LAYERS, app.S.layer)}<div class="rows" id="tools"></div>`) +
  section(`<h3>Layouts${help('Saves the whole board under a name, in this browser. Opening a layout puts it in place of the board, and Undo brings the board back.', 'saved layouts')}</h3><div class="save"><input type="text" id="layoutName" maxlength="40" autocomplete="off" aria-label="Name of the layout" />${btn('saveLayout', 'Save layout')}</div><ul class="saved" id="layouts"></ul>`) +
  section(`${fact('sum', 'Buildings')}${fact('park', 'Parking')}${fact('green', 'Parks')}`) +
  section(`<h3>Floor uses${help('What the floors of all buildings are for. A building starts with shops on the ground floor and homes above. Change it on the card of a building. Whole parking decks are not in it.', 'floor uses')}</h3><dl id="uses"></dl>
    ${row('homeSize', 'Average home in sq ft', 'Your number. The floor area for homes is divided by it to count them, and that area has the halls and stairs in it too. While it is blank, homes are not counted.', '<input type="number" inputmode="numeric" id="homeSize" min="1" step="1" />')}`) +
  section(`<div class="btns">${btn('fill', 'Override changes, apply core zone rules', "Puts a plain block on every lot, in the lot's own shape and at the floors its zone starts with. It keeps your zones, rules and cut lots.")}${btn('empty', 'Clear board', 'Takes every building and parking off the board. It keeps your zones, rules and cut lots.')}${btn('reset', 'Reset board', 'Goes back to the board as it opens. Undo brings yours back.')}</div>
    <details id="extra" ${app.extra ? 'open' : ''}><summary>More</summary><div class="btns">${btn('replan', 'Back to the plan', 'Brings back the zones, lots, rules and main park as they were drawn.')}${btn('blender', 'Load Blender design', 'Puts your modeled buildings on the board in place of these.')}${btn('copy', 'Copy board', 'Puts your changes on the clipboard as text, to paste in a message.')}</div></details>${older()}`);

const picked = () => (app.sel == null || !onBoard() ? null : app.P[app.sel]);
const isParking = (b) => !!(b && (b.deck || b.lot));
const icon = (id, svg, label) => `<button id="${id}" aria-label="${label}" data-tip="${label}">${svg}</button>`;
const number = (id, value, min, max, label) => `<input type="number" inputmode="numeric" id="${id}" min="${min}" max="${max}" step="1" value="${value}" aria-label="${label}" />`;
const line = (label, tip, control) => `<div class="row"><span>${label}${tip ? help(tip, label.toLowerCase()) : ''}</span><span class="step">${control}</span></div>`;

/** What only the lots have. Everything else is with the tools at the top left. */
const tools = () => app.S.layer === 'lot' ? line('Cut the lot into', 'Cuts the lot you picked into parts of the same size, side by side or one behind the other. With none picked, you cut by hand.', number('parts', $('parts')?.value ?? 2, 2, 20, 'Equal parts') + icon('split', ICONS.cut, 'Cut across the longer way') + icon('splitTurn', ICONS.cutTurn, 'Cut the other way')) : '';
/** Draws them again for what is picked now, and the row under the tools that goes with it. */
export function showTools() {
  blocks.options();
  const el = $('tools');
  if (!el) return;
  for (const b of document.querySelectorAll('#panel [data-layer]')) b.setAttribute('aria-pressed', b.dataset.layer === app.S.layer);
  const held = el.contains(document.activeElement) ? document.activeElement.id : null;
  el.innerHTML = tools();
  el.hidden = !el.innerHTML;
  if (held) $(held)?.focus({ preventScroll: true });
}

/** Equal parts of the lot that is picked. With none picked, the tool to cut by hand, set to go the same way. */
function divide(turned) {
  const b = picked();
  if (app.street && !b?.cell) return blocks.say('Pick a lot first.');
  if (!b?.cell) {
    app.cut.way = turned ? 'turn' : 'across';
    return blocks.setTool('cut');
  }
  const n = Math.round(+$('parts').value) || 0;
  if (!change({ do: 'split', id: b.id, n, ...(turned && { turn: true }) })) b.held || blocks.say(b.kept ? 'This lot is protected.' : 'The parts would be too small. Each one needs at least 400 sq ft.');
}

// ---- Zones

const LOW = { deck: 0 };
const cell = (z, k, label) => `<td><input type="number" inputmode="numeric" data-rule="${z}" data-n="${k}" min="${k === 'least' ? (LOW[z] ?? 1) : 1}" max="${MOST_FLOORS}" step="1" value="${app.rules[z][k] ?? ''}" placeholder="${USUAL[z]?.[k] ?? '–'}" aria-label="${label}" /></td>`;
const swatch = (z) => `<i style="background:var(--z${z})"></i>`;
/** Painting, and the massing rules of each zone. A number in gray is not in the plan. */
const zones = () =>
  section(`<h3>Select and define a zone${help('Pick a zone, then tap lots or press and drag over them.', 'painting')}</h3>
    <div class="paints">${Object.entries(ZONES).map(([k, z]) => `<button class="sw" data-zone="${k}" aria-pressed="false" title="${z.name}">${swatch(k)}<span>${z.short}</span></button>`).join('')}</div>`) +
  section(`<h3>Rules${help('New is what a block starts with. Gray numbers are yours, not from the plan: they hold for what you put there, and do not fill the lots by themselves. Plain blocks follow a change right away.', 'the rules')}</h3>
    <table class="rules"><thead><tr><th>Floors</th><th>Least</th><th>Most</th><th>New</th></tr></thead><tbody>
    ${BUILT.map((z) => `<tr><th><span>${swatch(z)}<span>${ZONES[z].short}</span></span></th>${cell(z, 'least', `Least floors in ${ZONES[z].name}`)}${cell(z, 'most', `Most floors in ${ZONES[z].name}`)}${cell(z, 'start', `Floors of a new building in ${ZONES[z].name}`)}</tr>`).join('')}
    <tr><th><span>${swatch('deck')}Parking levels</span></th>${cell('deck', 'least', 'Least levels of parking')}${cell('deck', 'most', 'Most levels of parking')}${cell('deck', 'start', 'Levels of a new parking deck')}</tr></tbody></table>
    <p class="note" id="ruleText"></p><div class="btns">${btn('ruleUpdate', 'Update buildings')}</div>`) +
  section(row('hold', 'Hold buildings to the rules', 'Keeps floors within the numbers of the zone. Off, any number can be set.', `<input type="checkbox" id="hold" ${app.hold ? 'checked' : ''} />`));

// ---- Display, and today

const looking = () => (app.street ? app.street.render : app.S.render);
const styleNow = () => (app.S.uses ? 'uses' : app.S.colors ? 'zones' : app.S.white ? 'white' : 'materials');
const light = () =>
  section(`<h3>Render look</h3>
    <label class="row"><span>Camera eye height in ft</span><span class="step"><input type="number" inputmode="decimal" id="eye" min="1" max="20" step="0.1" value="${eye()}" placeholder="${EYE}" /></span></label>
    ${row('render', 'Daylight and real materials', 'Shows the day and the time that are set with real materials. The view gets sharper and softer while it holds still.', '<input type="checkbox" id="render" />')}`) +
  section(`<h3>Export view${help("Saves this view as a render, a line drawing and a depth picture of the same size, with the camera's place on the map.", 'exporting')}</h3>
    <div class="btns">${btn('export', 'Export view')}</div>`);
const display = () =>
  section(`<h3>Styles for buildings</h3>${tabs('Styles for buildings', 'look', LOOKS, styleNow())}<div class="rows">${check('uses', 'Color floors by use', 'Every floor in the color of what it is for. Picking a style above goes back. An export does not have these colors.')}</div>`) +
  section(`<h3>Visualization</h3><div class="cols">${row('mainPark', 'Main park', 'Off clears it, so its lot can be built on. On brings it back as it is drawn.', '<input type="checkbox" id="mainPark" />')}${check('trees', 'Trees')}${check('lots', 'Lot lines')}${check('names', 'Street names')}</div>`) +
  section(`<h3>Town life</h3>${check('life', 'Cars, people and trains', 'Zoom in to see people on the sidewalks. They are only for looks, and are not in an export.')}${check('sound', 'Sound', 'Quiet wind and birds from above, and the street when you stand on it.')}`) +
  light() +
  section(`<h3>Interface${help('Panels, text and buttons. The town goes by the time of day.', 'the interface')}</h3>${tabs('Interface', 'theme', THEMES, theme())}`);
/** Downtown as it is now. It can only be looked at. */
const today = () =>
  section(`<h3>Downtown today</h3><p class="fact" id="now"></p><p class="note">Nothing here can be changed. Your board is kept, and comes back with the other tabs.</p>`) +
  section(`<h3>Visualization</h3><div class="cols">${check('trees', 'Trees')}${check('names', 'Street names')}</div>`) +
  light();

const TAB = { build, zones, display, today };

export function draw() {
  const S = app.S;
  fill($('panel'), `<header><h1>Merrick Lab</h1><div class="btns"><button class="btn" id="undo" data-tip="Takes back the last change to the board." data-keys="${keys.UNDO}">Undo</button><button class="btn" id="redo" data-tip="Makes the change again that was taken back last." data-keys="${keys.REDO}">Redo</button></div></header>`, `
    <div class="seg" role="tablist" aria-label="Panel">
      ${TABS.map(([v, l]) => `<button role="tab" data-tab="${v}" aria-selected="${S.tab === v}" aria-pressed="${S.tab === v}">${l}</button>`).join('')}
    </div>
    ${TAB[S.tab]()}
    <p class="credit">Streets and today's addresses © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a></p>`);
  showTools();
  readouts();
}

const key = (c, l) => `<span><i style="background:var(--${c})"></i>${l}</span>`;
const TRANSECT = ['T5', 'mix', 'T4', 'T3', 'T2'];
/** What the colors on the model mean. */
function legend() {
  const S = app.S;
  if (S.today) return key('now', 'Buildings') + key('roof', 'Houses');
  if (S.uses) return USE_KEYS.map(([c, l]) => key(c, l)).join('');
  const used = Object.keys(ZONES).filter((z) => app.P.some((b) => b.cell && b.into === undefined && b.zone === z));
  if (S.colors) {
    // T1 comes after the transect zones on the board, though no lot is in it
    const keys = used.map((z) => key(`z${z}`, ZONES[z].short));
    keys.splice(used.filter((z) => TRANSECT.includes(z)).length, 0, key('zT1', T1.short));
    return keys.join('') + '<span><i class="line thick" style="background:var(--plan)"></i>Edge of the transect</span>';
  }
  const mixed = `<span><i style="filter:brightness(var(--shade));background:linear-gradient(90deg,${TOWN.facades[1]} 0 34%,${TOWN.facades[0]} 34% 67%,${TOWN.facades[5]} 67%)"></i>Buildings</span>`;
  return (S.white ? key('white', 'Buildings and parking decks') : (app.look ? key('g0', 'Buildings') : mixed) + key('deck', 'Parking decks')) + key('open', 'Open lots') + (S.white ? key('now', 'Stays as it is') : '') + key('roof', 'Houses');
}

let asked = null; // the name of the layout that the next tap deletes
/** The saved layouts, and what the button does with the name that is typed. */
function saved() {
  const list = layouts(app.design),
    now = JSON.stringify(app.changes),
    typed = $('layoutName').value.trim();
  $('layoutName').placeholder = freeName(app.design);
  $('saveLayout').textContent = list.some((s) => s.name === typed) ? 'Replace layout' : 'Save layout';
  const html = list.map((s, i) => `<li><span>${esc(s.name)}</span><button class="btn" data-open="${i}" aria-label="Open ${esc(s.name)}"${s.opening === app.opening && JSON.stringify(s.changes) === now ? ' disabled' : ''}>Open</button><button class="btn${asked === s.name ? ' sure' : ''}" data-drop="${i}" aria-label="${asked === s.name ? 'Yes, delete' : 'Delete'} ${esc(s.name)}">${asked === s.name ? 'Delete' : '×'}</button></li>`).join('');
  if ($('layouts').dataset.of === html) return;
  $('layouts').dataset.of = html;
  $('layouts').innerHTML = html;
}
/** Saves the board under the name that is typed, or the first one that is free. */
function keepLayout() {
  const name = $('layoutName').value.trim() || freeName(app.design);
  if (!saveLayout(app.design, name, app.changes, app.opening)) return blocks.say('Your browser did not let the layout be saved.');
  $('layoutName').value = '';
  asked = null;
  saved();
  blocks.say(`Saved as ${name}.`);
}

let ruled = null; // the zone whose numbers were changed last
/** What the button under the rules does: it gives the buildings that are there the number that new ones get. */
function update() {
  const { n, list } = ruled ? offRule(app.state, ruled) : { list: [] },
    can = list.length > 0 && would({ do: 'applyRule', zone: ruled }),
    deck = ruled === 'deck',
    many = total(list.length, deck ? 'deck' : 'building'),
    so = n && (deck ? total(n, 'level') : total(n, 'floor'));
  $('ruleUpdate').disabled = !can;
  $('ruleUpdate').textContent = can ? `Update ${many}` : 'Update buildings';
  $('ruleText').textContent = !ruled ? 'Pick a row to give its number for New to the buildings that are there.' : !n ? `${ZONES[ruled].short} has no number for New.` : can ? `${many} ${deck ? '' : `in ${ZONES[ruled].short} `}${list.length > 1 ? 'do' : 'does'} not have ${so}, the number for New.` : `${deck ? 'All parking decks' : `All buildings in ${ZONES[ruled].short}`} have ${so}.`;
}

/** Text that follows the board without redrawing the fields being typed in. */
function readouts() {
  const S = app.S,
    all = app.P.filter((b) => !b.cell && b.into === undefined),
    decks = all.filter((b) => b.deck).length,
    lots = all.filter((b) => b.lot).length;
  $('undo').disabled = !canUndo() || S.today;
  $('redo').disabled = !canRedo() || S.today;
  if (S.tab === 'build') {
    const tall = all.reduce((a, b) => (b.H > a.H ? b : a), { H: 0, floors: 0 }),
      open = openLots(app.state).length,
      under = garagesNow(), // the parking under parks counts too
      parking = [...all.filter(isParking), ...under],
      buildings = all.filter((b) => !isParking(b)),
      // the parking floors of buildings count with the decks and the lots
      inside = usesIn(buildings, app.perSpace),
      counts = [...parking.map((b) => spacesIn(b, app.perSpace)), ...(inside.spaces ? [inside.spaces] : [])],
      area = parking.reduce((a, b) => a + parkingArea(b), inside.area.parking),
      parks = app.P.filter((c) => isPark(c, app.parkGone)),
      spaces = spacesText(counts);
    $('sum').textContent = `${all.length ? `${total(all.length - decks - lots, 'building')}.` : 'The board is empty.'}${open ? `\n${total(open, 'open lot')} with a rule to fill.` : ''}`;
    $('sumTip').dataset.tip = all.length ? `The tallest is ${fmt(tall.H)} ft, ${total(tall.floors, tall.deck ? 'level' : 'floor')}.` : 'Tap Building at the top left, then a lot, to put one on the board.';
    $('park').textContent = counts.length
      ? `${spaces[0].toUpperCase()}${spaces.slice(1)}, ${fmt(area)} sq ft across all levels. Near the train today there are ${fmt(TODAY_SPACES)}, your count, so that is ${againstToday(counts)}.`
      : `No parking on the board. Near the train today there are ${fmt(TODAY_SPACES)} spaces, your count.`;
    $('parkTip').dataset.tip = `On the board: ${total(decks, 'parking deck')} and ${total(lots, 'parking lot')}${under.length ? `, parking under ${total(under.length, 'park')}` : ''}${inside.spaces ? `, and parking floors in ${total(buildings.filter((b) => usesIn([b], 1).area.parking > 0).length, 'building')}` : ''}. Rough numbers come from the area.`;
    $('uses').innerHTML = [...useAreas(buildings), ...useCounts(buildings)].map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join('');
    if (document.activeElement !== $('homeSize')) $('homeSize').value = app.homeSize ?? '';
    $('green').textContent = parks.length ? `${total(parks.length, 'park')}, about ${fmt(Math.round(parks.reduce((a, c) => a + c.foot.reduce((s, p) => s + polyArea(p), 0), 0) / 1000) * 1000)} sq ft.` : 'No parks on the board.';
    $('greenTip').dataset.tip = 'Every lot in the Parks zone, the main park too. The school fields are not in it.';
    $('fill').disabled = !would({ do: 'fill' });
    $('empty').disabled = !all.length;
    $('reset').disabled = !would({ do: 'reset', to: OPENING });
    $('replan').disabled = !would({ do: 'plan' });
    $('blender').disabled = !would({ do: 'blender' });
    $('copy').disabled = !app.changes.length;
    saved();
  }
  if (S.tab === 'zones') {
    $('hold').checked = app.hold;
    update();
    // a rule can move the numbers beside it. The one being typed in is left alone
    for (const i of document.querySelectorAll('#panel [data-rule]')) if (i !== document.activeElement) i.value = app.rules[i.dataset.rule][i.dataset.n] ?? '';
    blocks.press();
  }
  if (S.tab === 'display') {
    $('mainPark').checked = !app.parkGone;
    document.querySelector('#panel [data-show="lots"]').disabled = app.look;
    $('show-uses').checked = S.uses;
    for (const b of document.querySelectorAll('#panel [data-look]')) b.setAttribute('aria-pressed', b.dataset.look === styleNow());
  }
  if (S.tab === 'today') {
    const now = app.data.others.filter((o) => o.lot >= 0);
    $('now').textContent = `${now.length} downtown buildings. The tallest is ${fmt(Math.max(...now.map((o) => o.h / 10)))} ft.\n${fmt(TODAY_SPACES)} parking spaces near the train, your count.`;
  }
  if ($('render')) {
    $('render').checked = looking();
  }
  // with real materials there is nothing to explain, unless the colors of the zones are on
  $('legend').innerHTML = legend();
}

export function apply() {
  buildDowntownScene();
  placeNames();
  drawLabels();
  show();
  readouts();
  info();
}

export function show() {
  const on = onBoard();
  app.context.visible = !on;
  app.designG.visible = on;
  // a building is shaped without the trees in front of it. A park and the street have theirs
  const trees = app.S.trees && (!app.detail || app.detail.park || !!app.street);
  app.treeG.visible = app.designTrees.visible = trees;
  showSuburb(on, trees);
  blocks.show();
  $('panel').hidden = !!app.detail;
  $('legend').hidden = (app.look && !app.S.colors && !app.S.uses) || !!app.detail;
}

/** Switches to the materials and the light that belong to what is on. */
function dress() {
  if (!setLook(looking())) return false;
  redraw();
  apply();
  return true;
}
/** The view from the street starts with a tap on a sidewalk. While something is designed, it is the street in front of it. */
export const goDown = () => app.detail ? toStreet() : blocks.setTool(app.tool === 'stand' ? 'select' : 'stand');
/** After stepping onto the street, or back up. */
export function walked() {
  // what stepped back around a building that is shaped is there again on the street
  if (!dress() && app.detail) apply();
  show();
  readouts();
  app.drawRail();
  if (app.street && !app.detail) blocks.say('Drag to look around. Tap the ground to walk there, or use the arrow keys.');
  else blocks.hint();
}
export function goUp() {
  leave();
  if (app.detail) fromAbove();
  else select(null);
  walked();
}

/** Another setting of what is shown. */
export function set(key, on) {
  if (app.S[key] === on) return;
  app.S[key] = on;
  // today can only be looked at
  if (key === 'today') {
    if (app.street) goUp();
    clear();
    select(null);
    app.drawRail();
  }
  apply();
  drawSelection();
  app.shadows();
}

/** What the buildings look like: 'materials', 'white' or 'zones'. */
export function restyle(look) {
  if (styleNow() === look) return;
  app.S.white = look === 'white';
  app.S.colors = look === 'zones';
  app.S.uses = false;
  apply();
  drawSelection();
  app.shadows();
}

export function init() {
  const el = $('panel');
  // leaving a field: an empty or out of range number goes back to the last good one
  el.addEventListener('change', (e) => {
    const { show: s, rule: z, n } = e.target.dataset;
    if (e.target.id === 'hold') change({ do: 'hold', on: e.target.checked });
    if (e.target.id === 'mainPark') {
      blocks.setTool('select');
      change({ do: 'park', on: e.target.checked });
    }
    if (z) {
      const v = e.target.value.trim() === '' ? null : parseFloat(e.target.value);
      // a deck always has a number, or there would be no deck to draw
      if ((v !== null || z !== 'deck' || n !== 'start') && (v === null || Number.isFinite(v)) && change({ do: 'rule', zone: z, set: { [n]: v } })) {
        ruled = z;
        readouts();
      }
      e.target.value = app.rules[z][n] ?? '';
    }
    if (e.target.id === 'homeSize') {
      const v = e.target.value.trim() === '' ? null : parseFloat(e.target.value);
      // what is typed badly reads as empty, and should not take the number away
      if (!e.target.validity.badInput) change({ do: 'homeSize', n: v });
      e.target.value = app.homeSize ?? '';
    }
    if (s === 'sound') setSound((app.S.sound = e.target.checked));
    else if (s) set(s, e.target.checked);
    if (e.target.id === 'eye') {
      const v = parseFloat(e.target.value);
      if (e.target.value.trim() === '' || (v >= 1 && v <= 20)) setEye(v || null);
      e.target.value = eye();
      readouts();
    }
    if (e.target.id === 'render') {
      if (app.street) app.street.render = e.target.checked;
      else app.S.render = e.target.checked;
      dress();
      readouts();
    }
  });
  const DO = { fill: 'fill', empty: 'empty', reset: 'reset', replan: 'plan', blender: 'blender' };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const { tab, zone, layer, look, theme: to } = b.dataset;
    if (tab && tab !== app.S.tab) {
      app.S.tab = tab;
      // painting belongs to the zones
      if (app.tool === 'paint') blocks.setTool('select');
      draw();
      set('today', tab === 'today');
      blocks.hint();
      toTop(el);
      el.querySelector(`[data-tab="${tab}"]`).focus();
    }
    if (zone) blocks.paintWith(zone);
    if (layer) blocks.setLayer(layer);
    if (look) restyle(look);
    if (to) {
      setTheme(to);
      for (const t of b.parentNode.children) t.setAttribute('aria-pressed', t === b);
    }
    if (b.id === 'split' || b.id === 'splitTurn') divide(b.id === 'splitTurn');
    if (DO[b.id]) {
      blocks.setTool('select');
      if (b.id !== 'replan') select(null);
      change(b.id === 'reset' ? { do: 'reset', to: OPENING } : { do: DO[b.id] });
      if (b.id === 'blender' && !app.parkGone) blocks.say('Parts of the Blender design that stood on the main park are cut back. Clear the main park first to load them whole.');
    }
    const { open, drop } = b.dataset,
      pickedLayout = layouts(app.design)[open ?? drop];
    if (open) {
      blocks.setTool('select');
      openLayout(pickedLayout);
    }
    // the first tap asks
    if (drop) {
      if (asked === pickedLayout.name) dropLayout(asked);
      asked = asked === pickedLayout.name ? null : pickedLayout.name;
      saved();
      el.querySelector(`[data-drop="${drop}"]`)?.focus();
    } else if (asked !== null && $('layouts')) ((asked = null), saved());
    if (b.id === 'saveLayout') keepLayout();
    if (b.id === 'ruleUpdate') change({ do: 'applyRule', zone: ruled });
    if (b.id === 'undo') undo();
    if (b.id === 'redo') redo();
    if (b.id === 'copy') copyBoard();
    if (b.id === 'export') exportView();
  });
  el.addEventListener('input', (e) => e.target.id === 'layoutName' && saved());
  el.addEventListener('keydown', (e) => e.target.id === 'layoutName' && e.key === 'Enter' && keepLayout());
  // the button is for the row that is being looked at
  el.addEventListener('click', (e) => {
    if (!e.target.dataset.rule || e.target.dataset.rule === ruled) return;
    ruled = e.target.dataset.rule;
    update();
  });
  el.addEventListener('toggle', (e) => e.target.id === 'extra' && (app.extra = e.target.open), true);
  addEventListener('keydown', (e) => {
    // where something is typed it belongs to the text
    if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'z' && onBoard() && !keys.typing(e)) {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    }
  });
  onChange(apply);
  onRefuse(blocks.say);
  app.after = () => {
    show();
    readouts();
  };
  draw();
}

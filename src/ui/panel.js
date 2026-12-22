// The panel: what it is for changes with its tab, and the board never does.
import { app, onBoard } from '../app.js';
import { change, onChange, undo, would } from '../changes.js';
import { openLots } from '../layout/board.js';
import { MOST_FLOORS, parkingArea, spacesIn } from '../layout/edits.js';
import { BUILT, T1, TODAY_SPACES, ZONES } from '../rules/zones.js';
import { asText, earlier } from '../saved.js';
import { setLight, setLook } from '../look/render.js';
import { clock, DAYS, daylight } from '../look/sun.js';
import { buildDowntownScene, drawSelection, redraw } from '../scene/downtown.js';
import { placeNames } from '../scene/loop.js';
import { exportView } from '../view/export.js';
import { eye, EYE, leave, setEye } from '../view/street.js';
import * as blocks from './blocks.js';
import { fromAbove, toStreet } from './detail.js';
import { info, select } from './info.js';
import { clear } from './pointer.js';
import { againstToday, spacesText } from './spaces.js';
import { help, row } from './tip.js';
import { setSound } from '../life/sound.js';
import { TOWN } from '../look/palette.js';

const $ = (id) => document.getElementById(id);

/** Puts the changes on the clipboard. Where the browser has no clipboard to write to, a field that is picked is copied. */
async function copyBoard() {
  const text = asText(app.design, app.changes);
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
const listed = (n) => `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
const btn = (id, label, tip) => `<button class="btn" id="${id}"${tip ? ` data-tip="${tip}"` : ''}>${label}</button>`;
const check = (key, label, tip) => row(`show-${key}`, label, tip, `<input type="checkbox" id="show-${key}" data-show="${key}" ${app.S[key] ? 'checked' : ''} />`);

const TABS = [
  ['build', 'Build'],
  ['zones', 'Zones'],
  ['display', 'Display'],
];

/** A layout from an earlier version opens in the version it was made in. */
const older = () => (earlier() && location.protocol === 'https:' ? `<p class="note">Your layout from an earlier version is still saved. <a href="${earlier()}">Open it there</a>.</p>` : '');

const build = () => `
    <p class="note" id="sum"></p>
    <p class="note" id="park"></p>
    <div class="btns">${btn('undo', 'Undo')}${btn('fill', 'Fill from rules', "Puts a plain block on every lot, in the lot's own shape and at the floors its zone starts with. It keeps your zones, rules and cut lots.")}${btn('empty', 'Clear board', 'Takes every building and parking off the board. It keeps your zones, rules and cut lots.')}</div>
    ${row('mainPark', 'Main park', 'Off clears it, so its lot can be built on. On brings it back as it is drawn.', '<input type="checkbox" id="mainPark" />')}
    <div class="btns">${btn('replan', 'Back to the plan', 'Brings back the zones, lots, rules and main park as they were drawn.')}${btn('blender', 'Load Blender design', 'Puts your modeled buildings on the board in place of these.')}${btn('copy', 'Copy board', 'Puts your changes on the clipboard as text, to paste in a message.')}</div>${older()}`;

const cell = (z, k, label) => `<td><input type="number" inputmode="numeric" data-rule="${z}" data-n="${k}" min="1" max="${MOST_FLOORS}" step="1" value="${app.rules[z][k] ?? ''}" placeholder="–" aria-label="${label}" /></td>`;
const swatch = (z) => `<i style="background:var(--z${z})"></i>`;
/** Painting, and the massing rules of each zone. A blank one is not set in the plan. */
const zones = () => `
    ${check('colors', 'Zone colors')}
    <h2>Paint a zone${help('Pick a zone, then tap lots or press and drag over them.', 'painting')}</h2>
    <div class="paints">${Object.entries(ZONES).filter(([, z]) => !z.fixed).map(([k, z]) => `<button class="sw" data-zone="${k}" aria-pressed="false" title="${z.name}">${swatch(k)}<span>${z.short}</span></button>`).join('')}</div>
    <h2>Rules${help('New is what a block starts with. Blank means the plan has no number, so those lots stay open. Plain blocks follow a change right away.', 'the rules')}</h2>
    <table class="rules"><thead><tr><th>Floors</th><th>Least</th><th>Most</th><th>New</th></tr></thead><tbody>
    ${BUILT.map((z) => `<tr><th>${swatch(z)}${ZONES[z].short}</th>${cell(z, 'least', `Least floors in ${ZONES[z].name}`)}${cell(z, 'most', `Most floors in ${ZONES[z].name}`)}${cell(z, 'start', `Floors of a new building in ${ZONES[z].name}`)}</tr>`).join('')}
    <tr><th colspan="3">${swatch('deck')}Parking decks, levels</th>${cell('deck', 'start', 'Levels of a new parking deck')}</tr></tbody></table>
    ${row('hold', 'Hold buildings to the rules', 'Keeps floors within the numbers of the zone. Off, any number can be set.', `<input type="checkbox" id="hold" ${app.hold ? 'checked' : ''} />`)}`;

const looking = () => (app.street ? app.street.render : app.S.render);
const hours = () => {
  const { rise, set } = daylight(app.S.day);
  return [Math.ceil(rise * 4) / 4, Math.floor(set * 4) / 4];
};
const display = () => `
    ${check('today', 'Today, as it is now', 'Downtown as it is now, from the same camera. Nothing there can be changed.')}
    <p class="note" id="now" style="margin-top:0"></p>
    ${check('white', 'White buildings', 'Plain white massing, without windows and shops.')}
    ${check('trees', 'Trees')}
    ${check('lots', 'Lot lines')}
    ${check('names', 'Street names')}
    <h2>Town life</h2>
    ${check('life', 'Cars, people and trains', 'Zoom in to see people on the sidewalks. They are only for looks, and are not in an export.')}
    ${check('sound', 'Sound', 'Quiet wind and birds from above, and the street when you stand on it.')}
    <h2>Street level</h2>
    <label class="row"><span>Eye height, ft</span><span class="step"><input type="number" inputmode="decimal" id="eye" min="1" max="20" step="0.1" value="${eye()}" placeholder="${EYE}" /></span></label>
    <div class="btns">${btn('stand', '')}</div>
    <p class="note" id="stood"></p>
    <h2>Render look</h2>
    ${row('render', 'Daylight and real materials', 'The sun stands where it does over Merrick at that time. The view gets sharper and softer while it holds still.', '<input type="checkbox" id="render" />')}
    <label class="row"><span>Day</span><select id="day">${Object.entries(DAYS).map(([k, d]) => `<option value="${k}" ${k === app.S.day ? 'selected' : ''}>${d.name}</option>`).join('')}</select></label>
    <label class="slide"><span>Time of day</span><output id="clock" for="hour"></output><input type="range" id="hour" min="${hours()[0]}" max="${hours()[1]}" step="0.25" value="${app.S.hour}" /></label>
    <h2>Export view${help("Saves this view as a render, a line drawing and a depth picture of the same size, with the camera's place on the map.", 'exporting')}</h2>
    <div class="btns">${btn('export', 'Export view')}</div>`;

const TAB = { build, zones, display };

export function draw() {
  const S = app.S;
  $('panel').innerHTML = `
    <h1>Merrick Lab</h1>
    <div class="seg" role="tablist" aria-label="Panel">
      ${TABS.map(([v, l]) => `<button role="tab" data-tab="${v}" aria-selected="${S.tab === v}" aria-pressed="${S.tab === v}">${l}</button>`).join('')}
    </div>
    ${TAB[S.tab]()}`;
  readouts();
}

const key = (c, l) => `<span><i style="background:var(--${c})"></i>${l}</span>`;
const TRANSECT = ['T5', 'mix', 'T4', 'T3', 'T2'];
/** What the colors on the model mean. */
function legend() {
  const S = app.S;
  if (S.today) return key('now', 'Buildings') + key('roof', 'Houses');
  const used = Object.keys(ZONES).filter((z) => app.P.some((b) => b.cell && b.into === undefined && b.zone === z));
  if (S.colors) {
    // T1 comes after the transect zones on the board, though no lot is in it
    const keys = used.map((z) => key(`z${z}`, ZONES[z].short));
    keys.splice(used.filter((z) => TRANSECT.includes(z)).length, 0, key('zT1', T1.short));
    return keys.join('') + '<span><i class="line thick" style="background:var(--plan)"></i>Edge of the transect</span>';
  }
  const mixed = `<span><i style="background:linear-gradient(90deg,${TOWN.facades[1]} 0 34%,${TOWN.facades[0]} 34% 67%,${TOWN.facades[5]} 67%)"></i>Buildings</span>`;
  return (S.white ? key('white', 'Buildings and parking decks') : (app.look ? key('g0', 'Buildings') : mixed) + key('deck', 'Parking decks')) + key('open', 'Open lots') + key('now', 'Stays as it is') + key('roof', 'Houses');
}

/** Text that follows the board without redrawing the fields being typed in. */
function readouts() {
  const S = app.S,
    all = app.P.filter((b) => !b.cell && b.into === undefined),
    decks = all.filter((b) => b.deck).length,
    lots = all.filter((b) => b.lot).length;
  if (S.tab === 'build') {
    const tall = all.reduce((a, b) => (b.H > a.H ? b : a), { H: 0, floors: 0 }),
      open = openLots(app.state).length,
      parking = all.filter((b) => b.deck || b.lot),
      counts = parking.map((b) => spacesIn(b, app.perSpace)),
      area = parking.reduce((a, b) => a + parkingArea(b), 0);
    $('sum').textContent = all.length
      ? `${listed([total(all.length - decks - lots, 'building'), total(decks, 'parking deck'), ...(lots ? [total(lots, 'parking lot')] : [])])}. The tallest is ${fmt(tall.H)} ft, ${total(tall.floors, tall.deck ? 'level' : 'floor')}.${open ? ` ${total(open, 'open lot')} with a rule to fill.` : ''}`
      : `The board is empty. ${total(open, 'open lot')} with a rule to fill.`;
    $('park').textContent = parking.length
      ? `Parking: ${spacesText(counts)}, ${fmt(area)} sq ft on all levels. Near the train today there are ${fmt(TODAY_SPACES)}, your count, so that is ${againstToday(counts)}.`
      : `No parking on the board. Near the train today there are ${fmt(TODAY_SPACES)} spaces, your count.`;
    $('fill').disabled = !would({ do: 'fill' });
    $('empty').disabled = !all.length;
    $('undo').disabled = !app.changes.length;
    $('replan').disabled = !would({ do: 'plan' });
    $('mainPark').checked = !app.parkGone;
    $('blender').disabled = !would({ do: 'blender' });
    $('copy').disabled = !app.changes.length;
  }
  if (S.tab === 'zones') {
    $('hold').checked = app.hold;
    // a rule can move the numbers beside it. The one being typed in is left alone
    for (const i of document.querySelectorAll('#panel [data-rule]')) if (i !== document.activeElement) i.value = app.rules[i.dataset.rule][i.dataset.n] ?? '';
    blocks.press();
  }
  if (S.tab === 'display') {
    const now = app.data.others.filter((o) => o.lot >= 0);
    $('now').textContent = S.today ? `${now.length} downtown buildings. The tallest is ${fmt(Math.max(...now.map((o) => o.h / 10)))} ft. Nothing here can be changed. Switch it off to go on with your board.` : '';
    $('now').hidden = !S.today;
    for (const k of ['white', 'lots']) document.querySelector(`#panel [data-show="${k}"]`).disabled = S.today || (k === 'lots' && app.look);
    $('render').checked = looking();
    for (const k of ['day', 'hour']) $(k).disabled = !looking();
    $('clock').textContent = clock(S.hour);
    $('stand').textContent = app.street ? 'Go back up' : 'Stand on the sidewalk';
    $('stand').disabled = S.today;
    $('stood').textContent = app.street ? 'Drag to look around. Tap the ground to walk there, or use the arrow keys.' : '';

  }
  // with real materials there is nothing to explain, unless the colors of the zones are on
  $('legend').innerHTML = legend();
}

export function apply() {
  buildDowntownScene();
  placeNames();
  show();
  readouts();
  info();
}

export function show() {
  const on = onBoard();
  app.context.visible = !on;
  app.designG.visible = on;
  // a building is shaped without the trees in front of it. A park and the street have theirs
  app.treeG.visible = app.designTrees.visible = app.S.trees && (!app.detail || app.detail.park || !!app.street);
  blocks.show();
  $('panel').hidden = !!app.detail;
  $('legend').hidden = (app.look && !app.S.colors) || !!app.detail;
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
      if ((v !== null || z !== 'deck') && (v === null || Number.isFinite(v))) change({ do: 'rule', zone: z, set: { [n]: v } });
      e.target.value = app.rules[z][n] ?? '';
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
    if (e.target.id === 'day') {
      app.S.day = e.target.value;
      const [lo, hi] = hours();
      app.S.hour = Math.max(lo, Math.min(hi, app.S.hour));
      draw();
      setLight();
      $('day').focus();
    }
  });
  el.addEventListener('input', (e) => {
    if (e.target.id !== 'hour') return;
    app.S.hour = +e.target.value;
    $('clock').textContent = clock(app.S.hour);
    setLight();
  });
  const DO = { fill: 'fill', empty: 'empty', replan: 'plan', blender: 'blender' };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const { tab, zone } = b.dataset;
    if (tab && tab !== app.S.tab) {
      app.S.tab = tab;
      // painting belongs to the zones
      if (app.tool === 'paint') blocks.setTool('select');
      draw();
      blocks.hint();
      el.querySelector(`[data-tab="${tab}"]`).focus();
    }
    if (zone) blocks.paintWith(zone);
    if (DO[b.id]) {
      blocks.setTool('select');
      if (b.id !== 'replan') select(null);
      change({ do: DO[b.id] });
      if (b.id === 'blender' && !app.parkGone) blocks.say('Parts of the Blender design that stood on the main park are cut back. Clear the main park first to load them whole.');
    }
    if (b.id === 'undo') undo();
    if (b.id === 'copy') copyBoard();
    if (b.id === 'stand') app.street ? goUp() : goDown();
    if (b.id === 'export') exportView();
  });
  onChange(apply);
  app.after = () => {
    show();
    readouts();
  };
  draw();
}

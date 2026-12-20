import { app, onDesign } from '../app.js';
import { change, changed, onChange, replanned, touched, undo } from '../changes.js';
import { LOT_TINT, PTS_GLASS } from '../scene/materials.js';
import { buildDowntownScene, drawSelection } from '../scene/downtown.js';
import { lookDown } from '../scene/cameras.js';
import { openLots } from '../layout/board.js';
import { fits, MOST_FLOORS, parkingArea, spacesIn } from '../layout/edits.js';
import { BUILT, ruleIn, TODAY_SPACES, ZONES } from '../rules/zones.js';
import { earlier } from '../saved.js';
import { DEFAULTS, fresh, LIMITS } from '../state.js';
import * as blocks from './blocks.js';
import { info, ruleText, select } from './info.js';
import { clear } from './pointer.js';
import { againstToday, spacesText } from './spaces.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString('en-US');
/** Hub massing rules. */
const RULES = [
  ['cap', 'Height cap, ft'],
  ['pts', 'Points floors above the cap'],
  ['wall', 'Street wall, times the street width'],
  ['share', 'Buildings that use points, %'],
  ['shortest', 'Shortest new building, % of its cap'],
];
const SHOW = [
  ['built', 'New buildings'],
  ['trees', 'Trees'],
  ['lots', 'Open lots'],
  ['names', 'Street names'],
];
const VIEWS = [
  ['plan', 'Plan', 'Your regulating plan. Tap a lot to see or change its zone, or pick a zone in the bar and paint it onto lots.'],
  ['design', 'Design', 'The proposed downtown as simple boxes, from the Blender model. Its main streets are straighter than the real ones.'],
  ['hub', 'Hub massing', "Hub massing on today's building lots."],
  ['now', 'Today', 'Downtown Merrick as it is now.'],
];
/** What can be shown or hidden in each view. */
const SHOWN = { plan: ['built'], design: ['built', 'trees', 'lots', 'names'], hub: ['trees', 'names'], now: ['trees', 'names'] };
const rule = ([k, label]) =>
  `<label class="row"><span>${label}</span><input type="number" inputmode="decimal" data-k="${k}" min="${LIMITS[k].min}" max="${LIMITS[k].max}" step="${LIMITS[k].step}" value="${app.S[k]}" /></label>`;
/** Only hub massing has rules. The other two views show buildings as they are drawn. */
const rules = () => `
    <h2>Downtown rules</h2>
    ${RULES.map(rule).join('')}
    <div class="row out"><span>Tallest with points</span><span id="top"></span></div>
    <p class="note">One set of rules for every lot. Starting numbers are floor counts in the Merrick vision model. Shops are 15 ft tall and homes 10 ft. Points floors go to the lots closest to the station.</p>
    <button class="btn" id="reset">Reset rules</button>`;

const back = () => '<div class="btns"><button class="btn" id="undo">Undo</button>';
/** A layout from before the lots could be cut and painted opens in the version it was made in. */
const older = () => (earlier() && location.protocol === 'https:' ? '<p class="note">Your layout from the earlier version is still saved. <a href="before/">Open it there</a>.</p>' : '');

/** The design can be changed building by building, on the model and from the card that opens on a tap. */
const tools = () => `
    <h2>Buildings and parking</h2>
    <p class="note" style="margin-top:0">With Select, tap something to set its floors and pull its sides and roof. Drag it to move it. Drag it over one of the same type and they merge. A building dragged onto parking stands on top.</p>
    <p class="note" id="park"></p>
    <p class="note" id="today"></p>
    <p class="note">Spaces are the stalls drawn in your model. Where it has none, they are a rough number at the rate of your two-level deck, ${fmt(app.perSpace)} sq ft for each space.</p>
    ${back()}<button class="btn" id="over">Back to the design</button></div>${older()}
    <h2>Transect</h2>
    <p class="note" style="margin-top:0" id="asks"></p>
    <div class="seg" role="group" aria-label="Color the design by">
      ${[['type', 'Color by type'], ['zone', 'Color by zone'], ['white', 'White']].map(([v, l]) => `<button data-color="${v}" aria-pressed="${app.S.color === v}">${l}</button>`).join('')}
    </div>
    <div class="btns"><button class="btn" id="fill">Fill open lots</button><button class="btn" id="matchAll">Fit buildings to zones</button><button class="btn" id="toPlan">Change the rules</button></div>`;

const cell = (z, k, label) => `<td><input type="number" inputmode="numeric" data-rule="${z}" data-n="${k}" min="1" max="${MOST_FLOORS}" step="1" value="${app.rules[z][k] ?? ''}" placeholder="–" aria-label="${label}" /></td>`;
const swatch = (z) => `<i style="background:var(--z${z})"></i>`;
/** The massing rules of each zone. A blank one is not set in the plan. */
const transect = () => `
    <h2>Transect rules</h2>
    <table class="rules"><thead><tr><th>Floors</th><th>Least</th><th>Most</th><th>New</th></tr></thead><tbody>
    ${BUILT.map((z) => `<tr><th>${swatch(z)}${ZONES[z].short}</th>${cell(z, 'least', `Least floors in ${ZONES[z].name}`)}${cell(z, 'most', `Most floors in ${ZONES[z].name}`)}${cell(z, 'start', `Floors of a new building in ${ZONES[z].name}`)}</tr>`).join('')}
    <tr><th colspan="3">${swatch('deck')}Parking decks, levels</th>${cell('deck', 'start', 'Levels of a new parking deck')}</tr></tbody></table>
    <p class="note">New is what a building or deck starts with. Blank means the plan has no number. New buildings follow a change right away. The drawn ones follow with the button below.</p>
    <label class="row"><span>Hold buildings to the rules</span><input type="checkbox" id="hold" ${app.hold ? 'checked' : ''} /></label>
    <div class="btns"><button class="btn" id="matchAll">Fit buildings to zones</button></div>
    ${back()}<button class="btn" id="replan">Back to the plan</button></div>${older()}`;
const total = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function draw() {
  const S = app.S;
  $('panel').innerHTML = `
    <h1>Merrick Lab</h1>
    <p class="note" style="margin-top:2px">${VIEWS.find(([v]) => v === S.view)[2]}</p>
    <div class="seg" role="group" aria-label="Downtown">
      ${VIEWS.map(([v, l]) => `<button data-view="${v}" aria-pressed="${S.view === v}">${l}</button>`).join('')}
    </div>
    <p class="note" id="sum"></p>
    ${S.view === 'hub' ? rules() : S.view === 'design' ? tools() : S.view === 'plan' ? transect() : ''}
    <h2>Show</h2>
    ${SHOW.filter(([k]) => SHOWN[S.view].includes(k)).map(([k, l]) => `<label class="row"><span>${l}</span><input type="checkbox" data-show="${k}" ${S[k] ? 'checked' : ''} /></label>`).join('')}`;
  readouts();
}

/** What an open lot is called where it is not just the zone's. */
const LOTS = { deck: 'Lots for parking', park: 'Parks' };
const some = (test, zone = (b) => b.zone) => Object.keys(ZONES).filter((z) => app.P.some((b) => b.into === undefined && test(b) && zone(b) === z));
/** The zones that have something on them now, in the plan's order. */
const zones = (key) =>
  some((b) => !b.cell || (app.S.lots && b.build && b.free.length))
    .map((z) => key(`z${z}`, ZONES[z].short))
    .join('');
/** The open lots, in the light tint of their zone. The festival area is drawn as a park, so it counts as one. */
const tiles = (key) =>
  some(
    (b) => b.cell && b.build && b.free.length,
    (b) => (b.park && !ZONES[b.zone].build ? 'park' : b.zone),
  )
    .map((z) => key(`z${z}`, LOTS[z] || `${ZONES[z].short} lots`, `opacity:${LOT_TINT}`))
    .join('');
/** The bar over the plan already names the zones. */
const planned = () => '<span><i class="line thick" style="background:var(--plan)"></i>Edge of the transect</span>' + (app.S.built ? '<span><i class="line" style="background:var(--plan);opacity:0.6"></i>New buildings</span>' : '');

const types = (key) => key('g0', 'Buildings') + (!app.cleared && app.P.some((b) => b.into === undefined && !b.cell && b.changed && !b.deck && !b.lot) ? key('g1', 'Buildings, changed') : '') + key('deck', 'Parking');

/** Text that follows the rules without redrawing the fields being typed in. */
function readouts() {
  const S = app.S,
    replaced = app.lots.reduce((a, l) => a + l.n, 0),
    design = S.view === 'design',
    plan = S.view === 'plan',
    open = openLots(app.state).length,
    all = app.P.filter((b) => !b.cell && b.into === undefined),
    decks = all.filter((b) => b.deck).length,
    lots = all.filter((b) => b.lot).length,
    tall = (design ? all : app.B).reduce((a, b) => (b.H > a.H ? b : a), { H: 0, floors: 0 });
  $('sum').textContent = plan
    ? `${total(app.P.filter((b) => b.cell && b.into === undefined).length, 'lot')}, ${app.P.filter((b) => b.cell && b.into === undefined && b.zone !== 'T2').length} of them outside single family zoning.`
    : design
    ? !all.length
      ? `The board is empty. ${total(open, 'open lot')} with a rule to fill.`
      : `${total(all.length - decks - lots, 'building')}, ${total(decks, 'parking deck')} and ${total(lots, 'parking lot')}. The tallest is ${fmt(tall.H)} ft, ${tall.floors} ${tall.deck ? 'level' : 'floor'}${tall.floors === 1 ? '' : 's'}. ${total(open, 'open lot')} with a rule to fill.${changed() && !app.cleared ? ` ${changed()} changed.` : ''}`
    : S.view === 'now'
      ? `${replaced} downtown buildings today. The tallest is ${fmt(Math.max(...app.lots.map((l) => l.was)))} ft.`
      : `${replaced} buildings replaced on ${app.lots.length} lots. The tallest is ${fmt(tall.H)} ft, ${tall.floors} floors.`;
  if (S.view === 'hub') {
    $('top').textContent = `${fmt(S.cap + S.pts * 10)} ft`;
    $('reset').disabled = RULES.every(([k]) => S[k] === DEFAULTS[k]);
  }
  if (design) {
    $('over').disabled = !touched();
    $('asks').textContent = `${['T5', 'T4', 'T3'].map((z) => `${z} is ${ruleText(ruleIn(app.rules, z)).toLowerCase()}`).join(', ')}. Parking decks have ${total(app.rules.deck.start ?? 0, 'level')}.`;
    const counts = (list) => list.filter((b) => b.deck || b.lot).map((b) => spacesIn(b, app.perSpace)),
      area = (list) => list.filter((b) => b.deck || b.lot).reduce((a, b) => a + parkingArea(b), 0),
      parking = (list) => `${spacesText(counts(list))}, ${fmt(area(list))} sq ft on all levels`;
    $('park').textContent = `Parking on the board: ${parking(all)}. In your design: ${parking(app.plan)}.`;
    $('today').textContent = `Near the train today: ${fmt(TODAY_SPACES)} spaces, your count. The board has ${againstToday(counts(all))}.`;
    $('fill').disabled = !open;
  }
  if (plan) {
    $('replan').disabled = !replanned();
    $('hold').checked = app.hold;
    // a rule can move the numbers beside it. The one being typed in is left alone
    for (const i of document.querySelectorAll('#panel [data-rule]')) if (i !== document.activeElement) i.value = app.rules[i.dataset.rule][i.dataset.n] ?? '';
  }
  if (design || plan) {
    $('undo').disabled = !app.changes.length;
    $('matchAll').disabled = !app.P.some((b) => b.into === undefined && !b.cell && !fits(b, app.rules));
  }
  const key = (c, l, o = '') => `<span><i style="background:var(--${c});${o}"></i>${l}</span>`;
  $('legend').innerHTML = plan
    ? planned()
    : (S.view === 'hub' ? key('g0', 'New buildings') + key('pts', 'Points floors', `opacity:${PTS_GLASS}`) : '') +
      (design ? { type: types, zone: zones, white: () => key('white', 'New buildings and decks') }[S.color](key) : '') +
      (design && S.color !== 'zone' && S.lots ? tiles(key) : '') +
      key('now', S.view === 'now' ? 'Other buildings' : 'Stays as it is') +
      key('roof', 'Houses');
}

export function apply() {
  buildDowntownScene();
  show();
  readouts();
  info();
}

export function show() {
  const { view } = app.S,
    design = onDesign(),
    flat = view === 'plan';
  app.context.visible = !design;
  app.designG.visible = design;
  app.treeG.visible = app.designTrees.visible = app.S.trees && !flat;
  // the plan is a flat map
  app.designHouses.visible = app.designStays.visible = app.railG.visible = !flat;
  app.town.visible = view !== 'design' || app.S.built;
  blocks.show();
}

export function init() {
  const el = $('panel');
  el.addEventListener('input', (e) => {
    const { k } = e.target.dataset;
    if (!k) return;
    const v = parseFloat(e.target.value),
      L = LIMITS[k];
    if (!(v >= L.min && v <= L.max)) return;
    app.S[k] = k === 'pts' ? Math.round(v) : v;
    apply();
  });
  // leaving a field: an empty or out of range number goes back to the last good one, or to the limit
  el.addEventListener('change', (e) => {
    const { k, show: s, rule: z, n } = e.target.dataset;
    if (e.target.id === 'hold') change({ do: 'hold', on: e.target.checked });
    if (z) {
      const v = e.target.value.trim() === '' ? null : parseFloat(e.target.value);
      // a deck always has a number, or there would be no deck to draw
      if ((v !== null || z !== 'deck') && (v === null || Number.isFinite(v))) change({ do: 'rule', zone: z, set: { [n]: v } });
      e.target.value = app.rules[z][n] ?? '';
    }
    if (s) {
      app.S[s] = e.target.checked;
      // what is hidden can't be picked
      if (app.S.view === 'design' && (s === 'built' || (s === 'lots' && app.sel != null && app.P[app.sel].cell))) select(null);
      if (s === 'built' || s === 'lots') buildDowntownScene();
      show();
      drawSelection();
      readouts();
      app.shadows();
    }
    if (!k) return;
    const v = parseFloat(e.target.value),
      L = LIMITS[k];
    if (Number.isFinite(v)) {
      app.S[k] = Math.min(L.max, Math.max(L.min, k === 'pts' ? Math.round(v) : v));
      apply();
    }
    e.target.value = app.S[k];
  });
  el.addEventListener('click', (e) => {
    if (e.target.dataset.view) go(e.target.dataset.view);
    if (e.target.id === 'toPlan') go('plan');
    const { color } = e.target.dataset;
    if (color) {
      app.S.color = color;
      buildDowntownScene();
      draw();
      info();
      el.querySelector(`[data-color="${color}"]`).focus();
    }
    if (e.target.id === 'fill') change({ do: 'fill' });
    if (e.target.id === 'matchAll') change({ do: 'matchAll' });
    if (e.target.id === 'undo') undo();
    if (e.target.id === 'over') change({ do: 'reset' });
    if (e.target.id === 'replan') change({ do: 'plan' });
    if (e.target.id === 'reset') {
      const d = fresh();
      for (const [k] of RULES) app.S[k] = d[k];
      buildDowntownScene();
      draw();
      info();
    }
  });
  /** Another view. The plan is seen from straight above, and leaving it tilts the view back. */
  function go(view) {
    // what is picked stays picked when the other view has it too
    if (app.S.view !== view) {
      const to = view === 'plan' || view === 'design',
        keep = app.sel != null && to === onDesign() && (!to || app.P[app.sel].cell) ? app.sel : null;
      clear();
      select(null);
      if (view === 'plan' || app.S.view === 'plan') lookDown(view === 'plan');
      app.S.view = view;
      app.sel = keep;
    }
    buildDowntownScene();
    show();
    draw();
    info();
    el.querySelector(`[data-view="${view}"]`).focus();
  }
  onChange(apply);
  draw();
}

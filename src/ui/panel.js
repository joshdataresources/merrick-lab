import { app } from '../app.js';
import { change, changed, onChange, undo } from '../changes.js';
import { PTS_GLASS } from '../scene/materials.js';
import { buildDowntownScene, drawSelection } from '../scene/downtown.js';
import { DEFAULTS, fresh, LIMITS } from '../state.js';
import { info, select } from './info.js';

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
  ['lots', 'Original lots'],
  ['names', 'Street names'],
];
const VIEWS = [
  ['now', 'Today', 'Downtown Merrick as it is now.'],
  ['hub', 'Hub massing', "Hub massing on today's building lots."],
  ['design', 'Design', 'The proposed downtown as simple boxes, from the Blender model. Its main streets are straighter than the real ones.'],
];
const rule = ([k, label]) =>
  `<label class="row"><span>${label}</span><input type="number" inputmode="decimal" data-k="${k}" min="${LIMITS[k].min}" max="${LIMITS[k].max}" step="${LIMITS[k].step}" value="${app.S[k]}" /></label>`;
/** Only hub massing has rules. The other two views show buildings as they are drawn. */
const rules = () => `
    <h2>Downtown rules</h2>
    ${RULES.map(rule).join('')}
    <div class="row out"><span>Tallest with points</span><span id="top"></span></div>
    <p class="note">One set of rules for every lot. Starting numbers are floor counts in the Merrick vision model. Shops are 15 ft tall and homes 10 ft. Points floors go to the lots closest to the station.</p>
    <button class="btn" id="reset">Reset rules</button>`;

/** The design can be changed building by building, from the card that opens on a tap. */
const tools = () => `
    <h2>Change it</h2>
    <p class="note" style="margin-top:0">Tap a building or parking to change its floors, combine it with a neighbor, or turn one into the other. Tap an open lot to put a building or parking on it.</p>
    <div class="btns"><button class="btn" id="undo">Undo</button><button class="btn" id="over">Start over</button></div>`;
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function draw() {
  const S = app.S;
  $('panel').innerHTML = `
    <h1>Merrick Lab</h1>
    <p class="note" style="margin-top:2px">${VIEWS.find(([v]) => v === S.view)[2]}</p>
    <div class="seg" role="group" aria-label="Downtown">
      ${VIEWS.map(([v, l]) => `<button data-view="${v}" aria-pressed="${S.view === v}">${l}</button>`).join('')}
    </div>
    <p class="note" id="sum"></p>
    ${S.view === 'hub' ? rules() : S.view === 'design' ? tools() : ''}
    <h2>Show</h2>
    ${SHOW.filter(([k]) => S.view === 'design' || (k !== 'lots' && k !== 'built')).map(([k, l]) => `<label class="row"><span>${l}</span><input type="checkbox" data-show="${k}" ${S[k] ? 'checked' : ''} /></label>`).join('')}`;
  readouts();
}

/** Text that follows the rules without redrawing the fields being typed in. */
function readouts() {
  const S = app.S,
    replaced = app.lots.reduce((a, l) => a + l.n, 0),
    design = S.view === 'design',
    free = app.P.filter((b) => b.open && b.into === undefined).length,
    all = app.P.filter((b) => !b.open && b.into === undefined),
    decks = all.filter((b) => b.deck).length,
    lots = all.filter((b) => b.lot).length,
    tall = (design ? app.P : app.B).reduce((a, b) => (b.H > a.H ? b : a));
  $('sum').textContent = design
    ? `${count(all.length - decks - lots, 'building')}, ${count(decks, 'parking deck')} and ${count(lots, 'parking lot')}. The tallest is ${fmt(tall.H)} ft, ${tall.floors} ${tall.deck ? 'levels' : 'floors'}. ${count(free, 'open lot')} to build on.${changed() ? ` ${changed()} changed.` : ''}`
    : S.view === 'now'
      ? `${replaced} downtown buildings today. The tallest is ${fmt(Math.max(...app.lots.map((l) => l.was)))} ft.`
      : `${replaced} buildings replaced on ${app.lots.length} lots. The tallest is ${fmt(tall.H)} ft, ${tall.floors} floors.`;
  if (S.view === 'hub') {
    $('top').textContent = `${fmt(S.cap + S.pts * 10)} ft`;
    $('reset').disabled = RULES.every(([k]) => S[k] === DEFAULTS[k]);
  }
  if (design) {
    $('undo').disabled = !app.changes.length;
    $('over').disabled = !changed();
  }
  const key = (c, l, o = '') => `<span><i style="background:var(--${c});${o}"></i>${l}</span>`;
  $('legend').innerHTML =
    (S.view !== 'now' ? key('g0', 'New buildings') : '') +
    (S.view === 'hub' ? key('pts', 'Points floors', `opacity:${PTS_GLASS}`) : '') +
    (design && all.some((b) => b.changed && !b.deck && !b.lot) ? key('g1', 'Changed') : '') +
    (design ? key('deck', 'Parking') : '') +
    (design && S.lots && free ? key('open', 'Open lots') : '') +
    key('now', S.view === 'now' ? 'Other buildings' : 'Stays as it is') +
    key('roof', 'Houses') +
    (design && S.lots ? '<span><i class="line" style="background:var(--lot)"></i>Original lots</span>' : '');
}

export function apply() {
  buildDowntownScene();
  show();
  readouts();
  info();
}

export function show() {
  const design = app.S.view === 'design';
  app.context.visible = !design;
  app.designG.visible = design;
  app.treeG.visible = app.designTrees.visible = app.S.trees;
  app.lotG.visible = app.S.lots;
  app.town.visible = !design || app.S.built;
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
    const { k, show: s } = e.target.dataset;
    if (s) {
      app.S[s] = e.target.checked;
      // what is hidden can't be picked
      if (s === 'built' || (s === 'lots' && app.sel != null && app.P[app.sel].open)) select(null);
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
    const view = e.target.dataset.view;
    if (view) {
      // the design has its own buildings, so a selection doesn't carry over to it or back
      if ((view === 'design') !== (app.S.view === 'design')) select(null);
      app.S.view = view;
      buildDowntownScene();
      show();
      draw();
      info();
      el.querySelector(`[data-view="${view}"]`).focus();
    }
    if (e.target.id === 'undo') undo();
    if (e.target.id === 'over') change({ do: 'reset' });
    if (e.target.id === 'reset') {
      const d = fresh();
      for (const [k] of RULES) app.S[k] = d[k];
      buildDowntownScene();
      draw();
      info();
    }
  });
  onChange(apply);
  draw();
}

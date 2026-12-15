import { app } from '../app.js';
import { PTS_GLASS } from '../scene/materials.js';
import { buildDowntownScene } from '../scene/downtown.js';
import { DEFAULTS, fresh, LIMITS } from '../state.js';
import { info, select } from './info.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const RULES = [
  ['cap', 'Height cap, ft'],
  ['pts', 'Points floors above the cap'],
  ['wall', 'Street wall, times the street width'],
];
const WHOLE = [
  ['share', 'Buildings that use points'],
  ['shortest', 'Shortest new building', 'of its cap'],
];
const SHOW = [
  ['trees', 'Trees'],
  ['rings', 'Walk from the station'],
  ['names', 'Street names'],
];
const VIEWS = [
  ['now', 'Today', 'Downtown Merrick as it is now.'],
  ['hub', 'Hub massing', "Hub massing on today's building lots."],
  ['design', 'Design', 'The proposed downtown, from the Blender model. Its main streets are straighter than the real ones.'],
];
const NOTE = {
  hub: 'Starting numbers are the floor counts in the Merrick vision model. Shops are 15 ft tall and homes 10 ft. Points floors go to the lots closest to the station.',
  design: 'Change the height caps to see which floors fit. Points floors count as 10 ft each. Heights are to the roof. Walking times follow the real streets.',
};
const number = (k, i, v) =>
  `<input type="number" inputmode="decimal" data-k="${k}" data-i="${i}" min="${LIMITS[k].min}" max="${LIMITS[k].max}" step="${LIMITS[k].step}" value="${v}" aria-label="${
    (RULES.find((r) => r[0] === k) || WHOLE.find((r) => r[0] === k))[1]
  }${i === '' ? '' : ', Ring ' + (+i + 1)}" />`;

export function draw() {
  const S = app.S,
    design = S.view === 'design',
    // the design's shapes are fixed, so only the height rules apply to it
    rules = design ? RULES.filter(([k]) => k !== 'wall') : RULES;
  $('panel').innerHTML = `
    <h1>Merrick Lab</h1>
    <p class="note" style="margin-top:2px">${VIEWS.find(([v]) => v === S.view)[2]}</p>
    <div class="seg" role="group" aria-label="Downtown">
      ${VIEWS.map(([v, l]) => `<button data-view="${v}" aria-pressed="${S.view === v}">${l}</button>`).join('')}
    </div>
    <p class="note" id="sum"></p>
    <h2>Downtown rules</h2>
    <table class="rules">
      <thead><tr><td></td><th>Ring 1<small>5 min</small></th><th>Ring 2<small>10 min</small></th></tr></thead>
      <tbody>${rules.map(([k, l]) => `<tr><td>${l}</td>${S[k].map((v, i) => `<td>${number(k, i, v)}</td>`).join('')}</tr>`).join('')}
      <tr class="out"><td>Tallest with points</td><td id="top0"></td><td id="top1"></td></tr></tbody>
    </table>
    ${(design ? [] : WHOLE).map(([k, l, u]) => `<div class="row"><span>${l}</span><span class="u">${number(k, '', S[k])}%${u ? ' ' + u : ''}</span></div>`).join('')}
    <p class="note">${design ? NOTE.design : NOTE.hub}</p>
    <button class="btn" id="reset">Reset rules</button>
    <h2>Show</h2>
    ${SHOW.filter(([k]) => !(design && k === 'rings')).map(([k, l]) => `<label class="row"><span>${l}</span><input type="checkbox" data-show="${k}" ${S[k] ? 'checked' : ''} /></label>`).join('')}`;
  readouts();
}

/** The design in two sentences: how big it is, and how it does against the height rules. */
function designSum(tall) {
  const homes = app.P.filter((b) => !b.deck),
    n = (v) => homes.filter((b) => b.verdict === v).length;
  return `${homes.length} buildings and ${app.P.length - homes.length} parking decks. The tallest is ${fmt(tall.H)} ft, ${tall.floors} floors. At these heights ${n('fits')} buildings fit under the cap, ${n('points')} need points and ${n('over')} go above the limit.`;
}

/** Text that follows the rules without redrawing the fields being typed in. */
function readouts() {
  const S = app.S,
    rulesChanged = [...RULES, ...WHOLE].some(([k]) => JSON.stringify(S[k]) !== JSON.stringify(DEFAULTS[k])),
    replaced = app.lots.reduce((a, l) => a + l.n, 0),
    design = S.view === 'design',
    tall = (design ? app.P : app.B).reduce((a, b) => (b.H > a.H ? b : a));
  $('sum').textContent = design
    ? designSum(tall)
    : S.view === 'now'
      ? `${replaced} downtown buildings today. The tallest is ${fmt(Math.max(...app.lots.map((l) => l.was)))} ft.`
      : `${replaced} buildings replaced on ${app.lots.length} lots. The tallest is ${fmt(tall.H)} ft, ${tall.floors} floors.`;
  [0, 1].forEach((r) => ($('top' + r).textContent = `${fmt(S.cap[r] + S.pts[r] * 10)} ft`));
  $('reset').disabled = !rulesChanged;
  const key = (c, l, o = '') => `<span><i style="background:var(--${c});${o}"></i>${l}</span>`,
    line = (c, l) => `<span><i class="line" style="background:var(--${c})"></i>${l}</span>`;
  $('legend').innerHTML =
    (S.view !== 'now' ? key('g0', 'Ring 1') + key('g1', 'Ring 2') + key('pts', design ? 'Needs points' : 'Points floors', `opacity:${PTS_GLASS}`) : '') +
    (design ? key('over', 'Above the limit', `opacity:${PTS_GLASS}`) + key('deck', 'Parking deck') : '') +
    key('now', S.view === 'now' ? 'Other buildings' : 'Stays as it is') +
    key('roof', 'Houses') +
    (S.rings && !design ? line('w5', '5 minute walk') + line('w10', '10 minute walk') : '');
}

export function apply() {
  buildDowntownScene();
  readouts();
  info();
}

export function show() {
  const design = app.S.view === 'design';
  app.context.visible = !design;
  app.designG.visible = design;
  app.treeG.visible = app.designTrees.visible = app.S.trees;
  app.ringG.visible = app.S.rings;
}

export function init() {
  const el = $('panel');
  el.addEventListener('input', (e) => {
    const { k, i } = e.target.dataset;
    if (!k) return;
    const v = parseFloat(e.target.value),
      L = LIMITS[k];
    if (!(v >= L.min && v <= L.max)) return;
    if (i === '') app.S[k] = v;
    else app.S[k][i] = k === 'pts' ? Math.round(v) : v;
    apply();
  });
  // leaving a field: an empty or out of range number goes back to the last good one, or to the limit
  el.addEventListener('change', (e) => {
    const { k, i, show: s } = e.target.dataset;
    if (s) {
      app.S[s] = e.target.checked;
      show();
      readouts();
      app.shadows();
    }
    if (!k) return;
    const v = parseFloat(e.target.value),
      L = LIMITS[k];
    if (Number.isFinite(v)) {
      const c = Math.min(L.max, Math.max(L.min, k === 'pts' ? Math.round(v) : v));
      if (i === '') app.S[k] = c;
      else app.S[k][i] = c;
      apply();
    }
    e.target.value = i === '' ? app.S[k] : app.S[k][i];
  });
  el.addEventListener('click', (e) => {
    const view = e.target.dataset.view;
    if (view) {
      // the design has its own buildings, so a selection doesn't carry over to it or back
      if ((view === 'design') !== (app.S.view === 'design')) select(null);
      app.S.view = view;
      show();
      buildDowntownScene();
      draw();
      info();
      el.querySelector(`[data-view="${view}"]`).focus();
    }
    if (e.target.id === 'reset') {
      const d = fresh();
      for (const [k] of [...RULES, ...WHOLE]) app.S[k] = d[k];
      buildDowntownScene();
      draw();
      info();
    }
  });
  draw();
}

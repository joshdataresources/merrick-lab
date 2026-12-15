import { app } from '../app.js';
import { PTS_GLASS } from '../scene/materials.js';
import { buildDowntownScene } from '../scene/downtown.js';
import { DEFAULTS, fresh, LIMITS } from '../state.js';
import { info } from './info.js';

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
const number = (k, i, v) =>
  `<input type="number" inputmode="decimal" data-k="${k}" data-i="${i}" min="${LIMITS[k].min}" max="${LIMITS[k].max}" step="${LIMITS[k].step}" value="${v}" aria-label="${
    (RULES.find((r) => r[0] === k) || WHOLE.find((r) => r[0] === k))[1]
  }${i === '' ? '' : ', Ring ' + (+i + 1)}" />`;

export function draw() {
  const S = app.S;
  $('panel').innerHTML = `
    <h1>Merrick Lab</h1>
    <p class="note" style="margin-top:2px">Downtown Merrick with hub massing on today's building lots.</p>
    <div class="seg" role="group" aria-label="Downtown">
      <button data-view="now" aria-pressed="${S.view === 'now'}">Today</button>
      <button data-view="hub" aria-pressed="${S.view === 'hub'}">Hub massing</button>
    </div>
    <p class="note" id="sum"></p>
    <h2>Downtown rules</h2>
    <table class="rules">
      <thead><tr><td></td><th>Ring 1<small>5 min</small></th><th>Ring 2<small>10 min</small></th></tr></thead>
      <tbody>${RULES.map(([k, l]) => `<tr><td>${l}</td>${S[k].map((v, i) => `<td>${number(k, i, v)}</td>`).join('')}</tr>`).join('')}
      <tr class="out"><td>Tallest with points</td><td id="top0"></td><td id="top1"></td></tr></tbody>
    </table>
    ${WHOLE.map(([k, l, u]) => `<div class="row"><span>${l}</span><span class="u">${number(k, '', S[k])}%${u ? ' ' + u : ''}</span></div>`).join('')}
    <p class="note">Starting numbers are the floor counts in the Merrick vision model. Shops are 15 ft tall and homes 10 ft. Points floors go to the lots closest to the station.</p>
    <button class="btn" id="reset">Reset rules</button>
    <h2>Show</h2>
    ${SHOW.map(([k, l]) => `<label class="row"><span>${l}</span><input type="checkbox" data-show="${k}" ${S[k] ? 'checked' : ''} /></label>`).join('')}`;
  readouts();
}

/** Text that follows the rules without redrawing the fields being typed in. */
function readouts() {
  const S = app.S,
    rulesChanged = [...RULES, ...WHOLE].some(([k]) => JSON.stringify(S[k]) !== JSON.stringify(DEFAULTS[k])),
    replaced = app.lots.reduce((a, l) => a + l.n, 0),
    tall = app.B.reduce((a, b) => (b.H > a.H ? b : a));
  $('sum').textContent =
    S.view === 'now'
      ? `${replaced} downtown buildings today. The tallest is ${fmt(Math.max(...app.lots.map((l) => l.was)))} ft.`
      : `${replaced} buildings replaced on ${app.lots.length} lots. The tallest is ${fmt(tall.H)} ft, ${tall.floors} floors.`;
  [0, 1].forEach((r) => ($('top' + r).textContent = `${fmt(S.cap[r] + S.pts[r] * 10)} ft`));
  $('reset').disabled = !rulesChanged;
  const key = (c, l, o = '') => `<span><i style="background:var(--${c});${o}"></i>${l}</span>`,
    line = (c, l) => `<span><i class="line" style="background:var(--${c})"></i>${l}</span>`;
  $('legend').innerHTML =
    (S.view === 'hub' ? key('g0', 'Ring 1') + key('g1', 'Ring 2') + key('pts', 'Points floors', `opacity:${PTS_GLASS}`) : '') +
    key('now', S.view === 'hub' ? 'Stays as it is' : 'Other buildings') +
    key('roof', 'Houses') +
    (S.rings ? line('w5', '5 minute walk') + line('w10', '10 minute walk') : '');
}

export function apply() {
  buildDowntownScene();
  readouts();
  info();
}

export function show() {
  app.treeG.visible = app.S.trees;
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
      app.S.view = view;
      el.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view));
      apply();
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

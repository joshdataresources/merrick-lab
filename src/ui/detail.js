// Shaping one building floor by floor. The view goes up close, the rest of the board steps back, and the envelope shows: what
// the lots and the zone let it fill. Floors are picked in the list or on the building, and the handles on their walls step
// them in or push them out.
import { app } from '../app.js';
import { change, tryOut, undo } from '../changes.js';
import { envelopeOf, floorsAllowed } from '../layout/board.js';
import { polyArea } from '../layout/clip.js';
import { groundOf } from '../layout/edits.js';
import { floorsOf, wallsIn } from '../layout/form.js';
import { sizeText, turn, turned, bounds } from '../layout/shape.js';
import { balconiesOf, STYLES, styleOf } from '../look/facade.js';
import { closeUp, flyBack, viewNow } from '../scene/cameras.js';
import { envelopeMark, floorsMark, mark, onMap, reshape } from '../scene/design.js';
import { buildDowntownScene } from '../scene/downtown.js';
import THREE from '../three-global.js';
import { setLayer, setTool } from './blocks.js';
import { select } from './info.js';
import { show } from './panel.js';
import { help, row } from './tip.js';
import { sources } from './walls.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const area = (polys) => polys.reduce((a, p) => a + polyArea(p), 0);
const seg = (label, list, on, tip = '') => `<div class="pick"><span>${label}${tip}</span><div class="seg" role="group" aria-label="${label}">${list.map(([id, l]) => `<button data-${label.split(' ')[0].toLowerCase()}="${id}" aria-pressed="${id === on}">${l}</button>`).join('')}</div></div>`;

const now = () => app.P[app.detail.id];
/** The floors that are picked, by their number from the ground, which is 0. */
function range(n = now().floors) {
  const { floor, scope } = app.detail,
    f = Math.min(floor, n - 1);
  return scope === 'all' ? [0, n - 1] : scope === 'up' ? [f, n - 1] : [f, f];
}
const named = ([a, b]) => (a === b ? (a ? `Floor ${a + 1}` : 'Ground floor') : `Floors ${a + 1} to ${b + 1}`);

/** Goes up close to a building to shape its floors. */
export function enter(id) {
  const b = app.P[id];
  if (!b || b.cell || b.deck || b.lot || app.street) return;
  setTool('select');
  setLayer('mass');
  app.sel = id;
  app.detail = { id, floor: Math.max(0, b.floors - 2), scope: 'up', part: 'all', view: viewNow() };
  document.querySelector('.app').classList.add('shaping');
  buildDowntownScene();
  const e = envelopeOf(app.state, id);
  closeUp(e.foot, Math.max(b.H, e.H || 0) + (b.up || 0));
  draw();
  show();
  $('info').scrollTop = 0;
  $('done').focus({ preventScroll: true });
}
/** Back to the board, where the view was. */
export function leave() {
  if (!app.detail) return;
  const { id, view } = app.detail;
  app.detail = null;
  for (const m of ['floors', 'envelope']) mark(m, null);
  labels([]);
  document.querySelector('.app').classList.remove('shaping');
  buildDowntownScene();
  flyBack(view);
  show();
  select(app.P[id]?.into === undefined ? id : null, app.lot);
}

/** A tap on the building picks the floor that was tapped. */
export function pickFloor({ id, point }) {
  if (id !== app.detail.id) return;
  const b = now(),
    f = floorsOf(b).findIndex((l) => point.y - (b.up || 0) <= l.y1 + 0.2);
  if (f >= 0) app.detail.floor = f;
  if (app.detail.scope === 'all') app.detail.scope = 'one';
  draw();
}

// ---- Labels in the model: how high, how wide and how deep

const v = new THREE.Vector3();
let tags = [];
function labels(list) {
  const box = $('dims');
  box.replaceChildren(
    ...list.map(({ text, kind = '' }) => {
      const el = document.createElement('span');
      el.className = `dim ${kind}`;
      el.textContent = text;
      return el;
    }),
  );
  tags = list;
}
function follow() {
  if (!tags.length) return;
  [...$('dims').children].forEach((el, i) => {
    // the point that is the furthest up or to the right on the screen, or the only one
    const { pts, h, by, off = [0, 0] } = tags[i],
      at = pts.map(([px, py]) => {
        const [X, Z] = onMap([px, py]);
        v.set(X, h, Z).project(app.cam);
        return [((v.x + 1) / 2) * app.VW, ((1 - v.y) / 2) * app.VH];
      }),
      [x, y] = at.reduce((a, b) => (by === 'top' ? (b[1] < a[1] ? b : a) : b[0] > a[0] ? b : a));
    el.style.left = `${x + off[0]}px`;
    el.style.top = `${y + off[1]}px`;
  });
}

/** The envelope, the picked floors and their sizes in the model. b: the building as it is being pulled. */
function marks(b = now()) {
  const up = b.up || 0,
    e = envelopeOf(app.state, app.detail.id),
    floors = floorsOf(b),
    [from, to] = range(floors.length),
    list = floors.slice(from, to + 1),
    polys = list[0].polys,
    a = turned(polys.reduce((m, p) => (!m || polyArea(p) > polyArea(m) ? p : m), null)),
    [x0, y0, x1, y1] = bounds(turn(polys, -a)),
    back = (p) => turn([[[p]]], a)[0][0][0],
    corners = (l) => l.flatMap((p) => p[0]);
  mark('envelope', envelopeMark(e, up));
  mark('floors', floorsMark(list, up));
  labels([
    ...(e.H ? [{ text: `Envelope: ${e.most} floors, ${fmt(e.H)} ft`, pts: corners(e.foot), h: up + e.H, by: 'top', off: [0, -18], kind: 'env' }] : []),
    { text: `${fmt(x1 - x0)} ft`, pts: [back([(x0 + x1) / 2, y0])], h: up + list[0].y0, off: [0, 16] },
    { text: `${fmt(y1 - y0)} ft`, pts: [back([x0, (y0 + y1) / 2])], h: up + list[0].y0, off: [0, 16] },
    { text: `${fmt(b.H)} ft, ${b.floors} floors`, pts: corners(e.foot), h: up + b.H / 2, by: 'right', off: [10, 0], kind: 'high' },
  ]);
  follow();
}

// ---- The panel

const PARTS = [['all', 'Whole'], ['left', 'Left'], ['mid', 'Middle'], ['right', 'Right']];
const TIP = {
  pick: 'Pick floors here or tap one on the building. Then pull the handles on its walls: in to step a floor back, out to push it over the floors below.',
  part: 'Moves a part of a wall instead of all of it, for a bay that sticks out, a recess or a corner that is cut away.',
  env: 'The glass box is what this building can fill: its lots, up to the most floors of the zone. The thin line is the least floors. Change the numbers on the Zones tab.',
  face: 'The windows of the picked floors. The style of the whole building is on its card.',
};

export function panel(el) {
  const b = now(),
    floors = floorsOf(b),
    [from, to] = range(floors.length),
    e = envelopeOf(app.state, b.id),
    total = floors.reduce((s, l) => s + area(l.polys), 0),
    room = e.most && area(e.foot) * e.most,
    same = (f) => (list) => (list.every((x) => x === list[0]) ? list[0] : f),
    face = same('mixed')(floors.slice(from, to + 1).map((l) => l.face ?? '')),
    bal = same('mixed')(floors.slice(from, to + 1).map((l) => l.balcony ?? 'style')),
    has = floors.slice(from, to + 1).some((l) => balconiesOf(b, l) > 0),
    widest = Math.max(...floors.map((l) => area(l.polys))),
    more = floorsAllowed(b, b.floors + 1, app.hold) !== b.floors,
    less = floorsAllowed(b, b.floors - 1, app.hold) !== b.floors,
    ghosts = e.most ? Math.max(0, e.most - floors.length) : 0;
  const held = document.activeElement && el.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  el.innerHTML = `<div class="ihead"><h2>Shape the floors</h2><button id="done" class="btn main" data-key="done">Done</button></div>
    <div class="stack" role="listbox" aria-label="Floors" aria-multiselectable="true">
      ${Array.from({ length: ghosts }, (_, i) => `<div class="ghost">${e.most - i}</div>`).join('')}
      ${floors
        .map((l, i) => `<button role="option" data-floor="${i}" data-key="f${i}" aria-selected="${i >= from && i <= to}"><b>${i + 1}</b><i style="width:${Math.max(12, (100 * area(l.polys)) / widest)}%"></i><span>${fmt(area(l.polys))} sq ft</span></button>`)
        .reverse()
        .join('')}
    </div>
    <div class="btns tight"><button class="btn" data-do="less" data-key="less" ${less ? '' : 'disabled'}>− Floor</button><button class="btn" data-do="more" data-key="more" ${more ? '' : 'disabled'}>+ Floor</button></div>
    ${seg('Pick floors', [['one', 'This one'], ['up', 'And above'], ['all', 'All']], app.detail.scope, help(TIP.pick, 'picking floors'))}
    ${seg('Wall to move', PARTS, app.detail.part, help(TIP.part, 'moving a part of a wall'))}
    ${row('face', 'Windows', TIP.face, `<select id="face" data-key="face"><option value="" ${face === '' ? 'selected' : ''}>As the building, ${STYLES[styleOf(b)].name}</option>${face === 'mixed' ? '<option value="mixed" selected disabled>Mixed</option>' : ''}${Object.entries(STYLES).map(([k, s]) => `<option value="${k}" ${k === face ? 'selected' : ''}>${s.name}</option>`).join('')}</select>`)}
    ${row('balconies', 'Balconies', '', `<select id="balconies" data-key="balconies"><option value="" ${bal === 'style' ? 'selected' : ''}>As the style${bal === 'style' ? `, ${has ? 'some' : 'none'}` : ''}</option>${bal === 'mixed' ? '<option value="mixed" selected disabled>Mixed</option>' : ''}${[['0', 'None'], ['1', 'Some windows'], ['2', 'Every window']].map(([k, l]) => `<option value="${k}" ${String(bal) === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
    <h2>Envelope${help(TIP.env, 'the envelope')}</h2>
    <dl>
      <dt>Floor area</dt><dd>${fmt(total)} sq ft</dd>
      ${e.most ? `<dt>The zone allows</dt><dd>${e.least} to ${e.most} floors, ${fmt(e.H)} ft</dd><dt>Envelope used</dt><dd>${fmt((100 * total) / room)}%</dd>` : '<dt>The zone allows</dt><dd>Not set</dd>'}
      <dt>Ground covered</dt><dd>${fmt((100 * area(groundOf(b))) / area(e.foot))}%</dd>
    </dl>
    ${e.most ? `<div class="meter" role="img" aria-label="${fmt((100 * total) / room)}% of the envelope is used"><i style="width:${Math.min(100, (100 * total) / room)}%"></i></div>` : ''}
    <div class="btns"><button class="btn" data-do="undo" data-key="undo" ${app.changes.length ? '' : 'disabled'}>Undo</button><button class="btn" data-do="plain" data-key="plain" ${tryOut({ do: 'plain', id: b.id }) ? '' : 'disabled'}>Straight floors</button></div>`;
  const back = held && el.querySelector(`[data-key="${held}"]`);
  if (back) (back.disabled ? $('done') : back).focus({ preventScroll: true });
}

/** Draws the panel and the marks again. The card does this after every change while a building is shaped. */
export function draw() {
  const b = now();
  if (!b || b.cell || b.into !== undefined || b.deck || b.lot) return leave();
  panel($('info'));
  marks();
}

function click(e) {
  if (!app.detail) return;
  const b = e.target.closest('button');
  if (!b || b.classList.contains('help')) return;
  const D = app.detail,
    { floor, pick, wall } = b.dataset;
  if (b.id === 'done') return leave();
  if (floor !== undefined) {
    D.floor = +floor;
    if (D.scope === 'all') D.scope = 'one';
  }
  if (pick) D.scope = pick;
  if (wall) D.part = wall;
  if (floor !== undefined || pick || wall) return draw();
  const what = b.dataset.do;
  if (what === 'undo') undo();
  else if (what) change({ do: what, id: D.id });
}
function changed(e) {
  if (!app.detail) return;
  const [from, to] = range(),
    { id } = app.detail,
    v = e.target.value;
  if (e.target.id === 'face') change({ do: 'face', id, from, to, style: v || null });
  if (e.target.id === 'balconies') change({ do: 'balcony', id, from, to, n: v === '' ? null : +v });
}

// ---- The handles on the walls

/** A part of a wall, as seen from outside. */
function part({ wall: [p, q], n, len }, which) {
  if (which === 'all') return { wall: [p, q], n, len };
  // from the left to the right for someone who looks at it
  const left = (q[0] - p[0]) * n[1] - (q[1] - p[1]) * n[0] > 0 ? [p, q] : [q, p],
    at = (k) => [0, 1].map((i) => Math.round((left[0][i] + (left[1][i] - left[0][i]) * k) * 10) / 10),
    [a, b] = { left: [0, 0.5], mid: [1 / 3, 2 / 3], right: [0.5, 1] }[which];
  return { wall: [at(a), at(b)], n, len: len * (b - a) };
}
let kept = null;
sources.unshift(() => {
  if (!app.detail) return null;
  const b = now();
  if (!b || b.into !== undefined) return null;
  const key = `${app.detail.floor} ${app.detail.scope} ${app.detail.part}`;
  if (kept && kept.b === b && kept.key === key) return kept.source;
  const floors = floorsOf(b),
    [from, to] = range(floors.length),
    up = b.up || 0,
    e = envelopeOf(app.state, b.id);
  kept = {
    b,
    key,
    source: {
      kind: 'floor',
      list: wallsIn(floors[from].polys, 10).map((w) => part(w, app.detail.part)).filter((w) => w.len >= 6),
      h: up + (floors[from].y0 + floors[to].y1) / 2,
      op: (w, by) => ({ do: 'wall', id: b.id, from, to, wall: w.wall, by }),
      near: [...e.foot, ...floors.flatMap((l) => l.polys)].flatMap((p) => p.flat()),
      show: (V) => {
        const c = V ? V.P[b.id] : b,
          l = floorsOf(c)[from],
          d = area(l.polys) - area(floors[from].polys);
        reshape(c);
        marks(c);
        app.shadows();
        return `${named([from, to])}\n${sizeText(l.polys)}\n${fmt(area(l.polys))} sq ft${Math.abs(d) > 1 ? ` (${d > 0 ? '+' : '−'}${fmt(Math.abs(d))})` : ''}`;
      },
      done: () => {
        buildDowntownScene();
        draw();
      },
    },
  };
  return kept.source;
});

export function init() {
  $('info').addEventListener('click', click);
  $('info').addEventListener('change', changed);
  app.frames.push(follow);
}

// Designing one thing up close: a building floor by floor, a parking deck level by level, or a park (see park.js). The view
// goes up close and the rest of the board steps back. For a building the envelope shows: what the lots and the zone let it fill.
// Floors are picked in the list or on the building, and the handles on their walls step them in or push them out. The same panel
// stays open on the street, so every change can be seen from there. It is laid out as the user drew it on 2026-12-27.
import { app } from '../app.js';
import { canRedo, change, redo, tryOut, undo } from '../changes.js';
import { envelopeOf, floorsAllowed } from '../layout/board.js';
import { isPark } from '../layout/garden.js';
import { polyArea } from '../layout/clip.js';
import { groundOf, parkingArea, spacesIn } from '../layout/edits.js';
import { floorsOf, wallsIn } from '../layout/form.js';
import { parkLamps } from '../life/life.js';
import { USES } from '../layout/uses.js';
import { sizeText, turn, turned, bounds } from '../layout/shape.js';
import { balconiesOf, MAIN, SLAT, STYLES, styleOf, useOf } from '../look/facade.js';
import { MOST_PARKING } from '../rules/zones.js';
import { closeUp, flyBack, viewNow } from '../scene/cameras.js';
import { envelopeMark, floorsMark, mark, onMap, reshape } from '../scene/design.js';
import { buildDowntownScene } from '../scene/downtown.js';
import THREE from '../three-global.js';
import { frontOf } from '../view/front.js';
import { footing, look, returnTo, stand, underfoot } from '../view/street.js';
import { say, setLayer, setTool } from './blocks.js';
import { fill, toTop } from './card.js';
import { ICONS } from './icons.js';
import { coverage, select, styleOptions } from './info.js';
import { allowed, limitsOf } from './limits.js';
import { goUp, show, walked } from './panel.js';
import * as park from './park.js';
import { spacesText } from './spaces.js';
import { esc, help } from './tip.js';
import { boxed, useAreas, useBoxes } from './uses.js';
import { sources } from './walls.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const area = (polys) => polys.reduce((a, p) => a + polyArea(p), 0);
const seg = (label, list, on, tip = '') => `<div class="pick"><h3>${label}${tip}</h3><div class="tabs" role="group" aria-label="${label}">${list.map(([id, l]) => `<button data-${label.split(' ')[0].toLowerCase()}="${id}" aria-pressed="${id === on}">${l}</button>`).join('')}</div></div>`;

const now = () => app.P[app.detail.id];
/** The floors that are picked, by their number from the ground, which is 0. */
function range(n = now().floors) {
  const { floor, scope } = app.detail,
    f = Math.min(floor, n - 1);
  return scope === 'all' ? [0, n - 1] : scope === 'up' ? [f, n - 1] : [f, f];
}
const capital = (t) => t[0].toUpperCase() + t.slice(1);
/** What one of them is called: a building has floors, and a deck has levels. */
const unit = (b) => (b.deck ? 'level' : 'floor');
const total = (b, n = b.floors) => `${n} ${unit(b)}${n === 1 ? '' : 's'}`;
const named = ([a, b], one) => (a === b ? (a ? `${capital(one)} ${a + 1}` : `Ground ${one}`) : `${capital(one)}s ${a + 1} to ${b + 1}`);

/** Whether it can be designed up close: a building, a parking deck, or a park. Surface parking has no levels. */
const can = (b) => !!b && b.into === undefined && (b.cell ? isPark(b, app.parkGone) : !b.lot);
const PARK_H = 40; // ft. How much of the air over a park shows, for its trees

/** Moves the view from above close to it. */
function approach() {
  const b = now(),
    e = b.cell ? { foot: b.foot, H: PARK_H } : envelopeOf(app.state, b.id);
  app.detail.view = viewNow();
  closeUp(e.foot, Math.max(b.H, e.H || 0) + (b.up || 0));
}
/** Goes up close to a building or a deck to shape its floors, or to a park. On the street the view stays where it is. */
export function enter(id) {
  const b = app.P[id];
  if (!can(b)) return;
  setTool('select');
  setLayer('mass');
  app.sel = id;
  app.detail = { id, park: !!b.cell, floor: Math.max(0, b.floors - 2), scope: 'up', part: 'all', view: null };
  document.querySelector('.app').classList.add('shaping');
  buildDowntownScene();
  if (!app.street) approach();
  draw();
  show();
  toTop($('info'));
  $('done').focus({ preventScroll: true });
}
const ROOMY = 11; // ft between where one stands in a park and the next lamp or bench
/** Down to the street in front of it, or into the park, with the panel still open. */
export function toStreet() {
  const b = now(),
    { foot, H, ground } = b.cell ? park.middle(b) : { foot: groundOf(b), H: (b.up || 0) + b.H, ground: 0 },
    others = app.P.filter((o) => !o.cell && o.into === undefined && o.id !== b.id).flatMap(groundOf),
    from = (footing) => frontOf(foot, H, { footing, blocks: others, trees: app.S.trees ? app.treesNow : [] }),
    // in a park one stands on the same level as what one looks at
    level = (p) => {
      const h = underfoot(p);
      return h !== null && Math.abs(h - ground) < 4 ? h : null;
    },
    // and not with a lamp or a bench right in front of the eyes, where there is room for that
    posts = b.cell ? [...parkLamps(), ...app.benches.map((s) => s.at)] : [],
    roomy = (p) => (posts.some(([x, y]) => Math.hypot(x - p[0], y - p[1]) < ROOMY) ? null : level(p)),
    f = b.cell ? from(roomy) || from(level) : from(footing);
  if (!f || !stand(f.at)) return say(b.cell ? 'There is nowhere to stand here.' : 'No street runs in front of it.');
  look(f.to, ground + H, ground);
  walked();
  toTop($('info'));
}
/** The view from above again, after the street. */
export function fromAbove() {
  if (!app.detail.view) approach();
}

/** Back to the board, where the view was. On the street one stays there, and goes up from it later. */
export function leave() {
  if (!app.detail) return;
  const { id, view } = app.detail;
  app.detail = null;
  for (const m of ['floors', 'envelope']) mark(m, null);
  labels([]);
  document.querySelector('.app').classList.remove('shaping');
  buildDowntownScene();
  if (!app.street) flyBack(view);
  else if (view) returnTo(view);
  show();
  select(app.P[id]?.into === undefined ? id : null, app.P[id]?.cell ? id : app.lot);
}

/** A tap on the building picks the floor that was tapped. In a park it moves the fountain. */
export function pickFloor(h) {
  const { id, point } = h;
  if (app.detail.park) return park.tap(h);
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
  // from the street only the picked floors are outlined, so it looks the way it is built
  mark('envelope', app.street ? null : envelopeMark(e, up));
  mark('floors', floorsMark(list, up, !app.street));
  if (app.street) return labels([]);
  labels([
    ...(e.H ? [{ text: `Envelope: ${e.most} floors, ${fmt(e.H)} ft`, pts: corners(e.foot), h: up + e.H, by: 'top', off: [0, -18], kind: 'env' }] : []),
    { text: `${fmt(x1 - x0)} ft`, pts: [back([(x0 + x1) / 2, y0])], h: up + list[0].y0, off: [0, 16] },
    { text: `${fmt(y1 - y0)} ft`, pts: [back([x0, (y0 + y1) / 2])], h: up + list[0].y0, off: [0, 16] },
    { text: `${fmt(b.H)} ft, ${total(b)}`, pts: corners(e.foot), h: up + b.H / 2, by: 'right', off: [10, 0], kind: 'high' },
  ]);
  follow();
}

// ---- The panel

const PARTS = [['all', 'Whole'], ['left', 'Left'], ['mid', 'Middle'], ['right', 'Right']];
const TIP = {
  pick: 'Pick floors here or tap one on the building. Then pull the handles on its walls: in to step a floor back, out to push it over the floors below.',
  part: 'Moves a part of a wall instead of all of it, for a bay that sticks out, a recess or a corner that is cut away.',
  env: 'The glass box is what this building can fill: its lots, up to the most floors of the zone. The thin line is the least floors. Change the numbers on the Zones tab.',
  use: 'What the picked floors are for. A parking floor is open, and as high as a level of a parking deck. A building has two at most, and the floors above move with them.',
  face: 'The windows of the picked floors. The style of the whole building is on its card.',
  balconies: 'The balconies of the picked floors. The style of the building has its own.',
  level: 'Pick levels here or tap one on the deck. Then pull the handles on its walls: in to step a level back, out to push it over the levels below. The number of spaces follows.',
  spaces: 'A rough number that goes by the parking area of all levels, and by the number in the model for as long as nothing changed.',
};

const HEAD = (title) => `<div class="ihead"><h2>${title}</h2><button id="done" class="btn main" data-key="done">Done</button></div>`;
const step = (id, label, off) => `<button class="btn one" data-do="${id}" data-key="${id}" aria-label="${label}" data-tip="${label}" ${off ? 'disabled' : ''}>${ICONS[id]}</button>`;
/** What stays at the bottom: the way to the street and back up, and Undo and Redo, as the panel that has them is away for now. */
const FOOT = (down) => `<div class="btns">${app.street ? '<button class="btn" data-do="above" data-key="street">Go back up</button>' : `<button class="btn" data-do="street" data-key="street">${down}</button>`}<span class="end">${step('undo', 'Undo', !app.changes.length)}${step('redo', 'Redo', !canRedo())}</span></div>`;
const part = (html) => `<section>${html}</section>`;
/** A row with a menu. Its explanation shows over its name. */
const line = (id, label, tip, control) => `<div class="row"><label for="${id}" data-tip="${esc(tip)}">${label}</label>${control}</div>`;
const facts = (list) => `<dl>${list.map(([t, d, now]) => `<dt>${t}</dt><dd${now ? ` data-now="${now}"` : ''}>${d}</dd>`).join('')}</dl>`;

/** The floors or the levels in a list, with the buttons to take one out or add one. ghosts: how many more there can be. */
const list = (b, floors, [from, to], { ghosts = 0, name = () => '', less, more }) => {
  const One = capital(unit(b));
  return `<div><div class="stack" role="listbox" aria-label="${One}s" aria-multiselectable="true">
      ${Array.from({ length: ghosts }, (_, i) => `<div class="ghost">${floors.length + ghosts - i}</div>`).join('')}
      ${floors
        .map((l, i) => `<button role="option" data-floor="${i}" data-key="f${i}" data-name="${[`${One} ${i + 1}`, name(l)].filter(Boolean).join(', ')}" ${name(l) ? `data-tip="${name(l)}"` : ''} aria-selected="${i >= from && i <= to}"><b>${i + 1}</b><i></i><span></span></button>`)
        .reverse()
        .join('')}
    </div>
    <div class="btns tight"><button class="btn" data-do="less" data-key="less" ${less ? '' : 'disabled'}>− ${One}</button><button class="btn" data-do="more" data-key="more" ${more ? '' : 'disabled'}>+ ${One}</button></div></div>`;
};
/** Which floors or levels a handle moves, how much of the wall, and how much of its lots the building covers. */
const picks = (b, tip) => `${seg(`Pick ${unit(b)}s`, [['one', 'One by one'], ['up', 'Above'], ['all', 'All']], app.detail.scope, help(tip, `picking ${unit(b)}s`))}
    ${app.street ? '<p class="note">Every change shows here right away. Walls are moved from above.</p>' : seg('Wall to move', PARTS, app.detail.part, help(TIP.part, 'moving a part of a wall'))}
    ${coverage(b)}`;

// what a deck holds, on its panel and beside a handle
const holds = (b) => spacesText([spacesIn(b, app.perSpace)]);
/** The size of each floor in the list, and what a deck holds. They follow while a wall is pulled. */
function count(b) {
  const sizes = floorsOf(b).map((l) => area(l.polys)),
    widest = Math.max(...sizes);
  for (const el of $('info').querySelectorAll('[data-floor]')) {
    const size = sizes[el.dataset.floor] ?? 0;
    el.querySelector('i').style.width = `${Math.max(12, (100 * size) / widest)}%`;
    el.querySelector('span').textContent = `${fmt(size)} sq ft`;
    el.setAttribute('aria-label', `${el.dataset.name}, ${fmt(size)} sq ft`);
  }
  if (!b.deck) return;
  for (const [k, t] of [['spaces', capital(holds(b))], ['parking', `${fmt(parkingArea(b))} sq ft`]]) $('info').querySelector(`[data-now="${k}"]`).textContent = t;
}

function deckPanel(el) {
  const b = now(),
    floors = floorsOf(b),
    lim = app.hold && limitsOf(b);
  fill(
    el,
    HEAD('Shape the levels'),
    part(list(b, floors, range(floors.length), { less: b.floors > 1 && allowed(b, b.floors - 1) !== b.floors && tryOut({ do: 'less', id: b.id }), more: allowed(b, b.floors + 1) !== b.floors })) +
      part(picks(b, TIP.level)) +
      part(`<h3>Parking${help(TIP.spaces, 'the number of spaces')}</h3>${facts([['Spaces', '', 'spaces'], ['Parking area', '', 'parking'], ...(lim ? [['The Zones tab allows', `${lim.least} to ${total(b, lim.most)}`]] : []), ['Ground covered', `${fmt((100 * area(groundOf(b))) / area(envelopeOf(app.state, b.id).foot))}%`]])}`),
    false,
    FOOT('See it from the street'),
  );
}

function panel(el) {
  const b = now(),
    floors = floorsOf(b),
    [from, to] = range(floors.length),
    e = envelopeOf(app.state, b.id),
    all = floors.reduce((s, l) => s + area(l.polys), 0),
    used = e.most && fmt((100 * all) / (area(e.foot) * e.most)),
    same = (f) => (list) => (list.every((x) => x === list[0]) ? list[0] : f),
    on = floors.slice(from, to + 1),
    face = same('mixed')(on.map((l) => l.face ?? '')),
    bal = same('mixed')(on.map((l) => l.balcony ?? 'style')),
    use = same('mixed')(on.map((l) => (l.use === MAIN ? useOf(b, l) : (l.use ?? '')))),
    typed = same('')(on.map((l) => USES[useOf(b, l)])), // what they are for, when that is the same for all of them
    full = floors.filter((l, i) => (i >= from && i <= to) || l.use === 'parking').length > MOST_PARKING,
    open = use === 'parking' ? 'disabled' : '', // a parking floor has no windows and no balconies
    has = on.some((l) => balconiesOf(b, l) > 0),
    option = (k, l, picked, off) => `<option value="${k}" ${picked ? 'selected' : ''} ${off ? 'disabled' : ''}>${l}</option>`,
    mixed = (v) => (v === 'mixed' ? option('mixed', 'Mixed', true, true) : ''),
    menu = (id, options, off = '') => `<select id="${id}" data-key="${id}" ${off}>${options}</select>`;
  const uses = menu('use', mixed(use) + option('', `As the building${use === '' && typed ? `, ${typed}` : ''}`, use === '') + Object.entries(USES).map(([k, l]) => option(k, l, k === use, k === 'parking' && full)).join('')),
    windows = menu('face', option('', `As the building, ${STYLES[styleOf(b)].name}`, face === '') + mixed(face) + styleOptions(face), open),
    balconies = menu('balconies', option('', `As the style${bal === 'style' ? `, ${has ? 'some' : 'none'}` : ''}`, bal === 'style') + mixed(bal) + [['0', 'None'], ['1', 'Some windows'], ['2', 'Every window']].map(([k, l]) => option(k, l, String(bal) === k)).join(''), open);
  fill(
    el,
    HEAD('Shape the floors'),
    part(`<div>${useBoxes(b, 'To set one floor at a time, pick it in the list.', true)}</div>
      ${list(b, floors, [from, to], {
        ghosts: e.most ? Math.max(0, e.most - floors.length) : 0,
        name: (l) => USES[useOf(b, l)],
        less: floorsAllowed(b, b.floors - 1, app.hold) !== b.floors,
        more: floorsAllowed(b, b.floors + 1, app.hold) !== b.floors,
      })}`) +
      part(picks(b, TIP.pick)) +
      part(`<div class="menus">${line('use', 'Use', TIP.use, uses)}${line('face', 'Windows', TIP.face, windows)}${line('balconies', 'Balconies', TIP.balconies, balconies)}</div>`) +
      part(`<div class="env"><h3>Envelope${help(TIP.env, 'the envelope')}</h3>
      ${facts([...useAreas([b]).slice(-1), ...(e.most ? [['The zone allows', `${e.least} to ${e.most} floors, ${fmt(e.H)} ft`], ['Envelope used', `${used}%`]] : [['The zone allows', 'Not set']]), ['Ground covered', `${fmt((100 * area(groundOf(b))) / area(e.foot))}%`]])}
      ${e.most ? `<div class="meter" role="img" aria-label="${used}% of the envelope is used"><i style="width:${Math.min(100, (100 * all) / (area(e.foot) * e.most))}%"></i></div>` : ''}</div>`),
    false,
    FOOT('See it from the street'),
  );
}

/** Draws the panel and the marks again. The card does this after every change while something is designed. */
export function draw() {
  const b = now(),
    el = $('info');
  if (!can(b) || !!b.cell !== app.detail.park) return leave();
  // it is drawn anew, so the keyboard goes back to where it was
  const held = el.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  if (b.cell) (fill(el, HEAD(`Design the ${park.called(b)}`), park.panel(b).map(part).join(''), false, FOOT(`Stand ${b.kind === 'trails' ? 'on' : 'in'} the ${park.called(b)}`)), park.marks(b), labels([]));
  else ((b.deck ? deckPanel : panel)(el), count(b), marks());
  const back = held && el.querySelector(`[data-key="${held}"]`);
  if (back) (back.disabled ? $('done') : back).focus({ preventScroll: true });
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
  else if (what === 'redo') redo();
  else if (what === 'street') toStreet();
  else if (what === 'above') goUp();
  else if (what === 'shuffle') park.shuffle();
  else if (what === 'organic' || what === 'square') park.arrange(what === 'square');
  else if (what) change({ do: what, id: D.id });
}
function changed(e) {
  if (!app.detail) return;
  if (app.detail.park) return park.changed(e);
  const [from, to] = range(),
    { id } = app.detail,
    v = e.target.value;
  // when there is no other shape for it, the mark goes back
  if (e.target.name === 'cover') change({ do: 'shape', id, fit: e.target.id === 'shapeBox' ? 'box' : 'lot' }) || draw();
  if (e.target.closest('.boxes')) change(boxed(e.target.id, e.target.checked, now())) || draw();
  if (e.target.id === 'use') change({ do: 'use', id, from, to, use: v || null, ...(v === 'parking' && { slats: SLAT, drive: true }) });
  if (e.target.id === 'face') change({ do: 'face', id, from, to, style: v || null, keep: true });
  if (e.target.id === 'balconies') change({ do: 'balcony', id, from, to, n: v === '' ? null : +v });
}

// ---- The handles on the walls

/** A part of a wall, as seen from outside. */
function piece({ wall: [p, q], n, len }, which) {
  if (which === 'all') return { wall: [p, q], n, len };
  // from the left to the right for someone who looks at it
  const left = (q[0] - p[0]) * n[1] - (q[1] - p[1]) * n[0] > 0 ? [p, q] : [q, p],
    at = (k) => [0, 1].map((i) => Math.round((left[0][i] + (left[1][i] - left[0][i]) * k) * 10) / 10),
    [a, b] = { left: [0, 0.5], mid: [1 / 3, 2 / 3], right: [0.5, 1] }[which];
  return { wall: [at(a), at(b)], n, len: len * (b - a) };
}
let kept = null;
sources.unshift(() => {
  if (!app.detail || app.detail.park || app.street || app.tool !== 'select') return null;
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
      list: wallsIn(floors[from].polys, 10).map((w) => piece(w, app.detail.part)).filter((w) => w.len >= 6),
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
        count(c);
        return `${named([from, to], unit(b))}\n${sizeText(l.polys)}\n${fmt(area(l.polys))} sq ft${Math.abs(d) > 1 ? ` (${d > 0 ? '+' : '−'}${fmt(Math.abs(d))})` : ''}${b.deck ? `\n${holds(c)}` : ''}`;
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

// What floats around the building or parking that is picked: a handle on each side that moves it out over more lots, or in,
// one on the roof that adds or takes away floors, and the number of floors itself. And a car by the opening where cars drive
// in, to drag that along the wall or to another one, and the same for a ramp along a side.
// A park with parking under it has one that sets how far that goes in.
import { app, onBoard } from '../app.js';
import { change, tryOut } from '../changes.js';
import { polyArea } from '../layout/clip.js';
import { groundOf, MOST_FLOORS, snap, spacesIn } from '../layout/edits.js';
import { lineIn, PART } from '../layout/garage.js';
import { midOf } from '../layout/gate.js';
import { sizeText, turn } from '../layout/shape.js';
import { covered, settle } from '../scene/cameras.js';
import { garageNow, gateNow, gatesNow, lineNow, rampNow, rampsNow } from '../scene/decks.js';
import { across, around, fronted, mark, onMap, reshape, tint } from '../scene/design.js';
import { buildDowntownScene } from '../scene/downtown.js';
import { C } from '../scene/materials.js';
import THREE from '../three-global.js';
import { allowed } from './limits.js';
import { onGround } from './pointer.js';
import { spacesText } from './spaces.js';

const SIDES = { north: [0, 1], south: [0, -1], east: [1, 0], west: [-1, 0] };
const OUT = 24; // px from the side to its handle
const CLEAR = 56; // px around the middle of what is picked that stay free, so it can be taken hold of and moved
const KEY = 10; // ft for each press of an arrow key
const ABOVE = 34; // px from the roof to its handle
const APART = 46; // px between two handles, so a finger finds the right one
const COUNT = [36, 80]; // px from the roof's handle up to the middle of the count, and half the count's width
const FAR = 600; // ft. A pull this long shows how far a side can go
const LEAST_PX = 6; // px of pulling for one floor, when the view is too far away or too steep to show one
const v = new THREE.Vector3();
const WALK = 2, // ft. The arrow keys try the wall this often, for the next place between its windows
  FURTHER = 60; // and go this far for it
let pull = null; // { id, side, from, by, shape } while one is held. On the roof, by is in floors, and for the opening for cars or the ramp it is where that goes

const picked = () => {
  const b = app.sel == null || !onBoard() || app.street || app.detail || app.joining || app.tool !== 'select' ? null : pull && pull.shape ? pull.shape : app.P[app.sel];
  return b && b.into === undefined && (app.held == null || pull) ? b : null;
};
const now = () => ((b) => (b && !b.cell ? b : null))(picked());
/** The same, or the parking under the park that is picked. Only its opening can be moved on the model. */
const withCars = () => {
  const b = picked();
  return b?.cell ? (b.raised ? garageNow(b) : null) : b;
};

/** Which way a side faces. A straight box on a slanted lot has slanted sides. */
const facing = (b, side) => {
  const a = b.box || 0,
    [x, y] = SIDES[side];
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
};

/** The middle of one side: where a line from the center in that direction leaves the building. */
function sideOf(b, side) {
  if (!b.box) return middleOf(groundOf(b), SIDES[side]);
  return turn([[[middleOf(turn(groundOf(b), -b.box), SIDES[side])]]], b.box)[0][0][0];
}
function middleOf(polys, [sx, sy]) {
  const pts = polys.flatMap((p) => p[0]),
    mid = [0, 1].map((k) => (Math.min(...pts.map((c) => c[k])) + Math.max(...pts.map((c) => c[k]))) / 2),
    a = sx ? 0 : 1, // the way it moves
    c = 1 - a,
    s = sx + sy;
  let far = -Infinity;
  for (const [r] of polys)
    r.forEach((p, i) => {
      const q = r[(i + 1) % r.length];
      if (p[c] > mid[c] !== q[c] > mid[c]) far = Math.max(far, s * (p[a] + ((mid[c] - p[c]) / (q[c] - p[c])) * (q[a] - p[a])));
    });
  if (far === -Infinity) far = Math.max(...pts.map((p) => s * p[a]));
  const out = [...mid];
  out[a] = s * far;
  return out;
}

function screen([x, y], h) {
  const [X, Z] = onMap([x, y]);
  v.set(X, h, Z).project(app.cam);
  return [((v.x + 1) / 2) * app.VW, ((1 - v.y) / 2) * app.VH];
}

/** The middle of the roof, or of the ground for a surface lot, and how high it is. */
function roofOf(b) {
  const top = b.layers.filter((l) => l.y1 > b.H - 0.5).flatMap((l) => l.polys),
    pts = (top.length ? top : groundOf(b)).flatMap((p) => p[0]);
  return [[0, 1].map((k) => (Math.min(...pts.map((c) => c[k])) + Math.max(...pts.map((c) => c[k]))) / 2), (b.up || 0) + b.H];
}

/** How far up the handle on the roof goes, so the count over it stays under Hide UI and the compass, or on a phone under the colors' key. */
const highest = () => document.getElementById(app.VW > 760 ? 'around' : 'legend').getBoundingClientRect().bottom + 24 + COUNT[0];
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const unit = (b) => (b.deck || b.lot ? 'level' : 'floor');
const units = (b) => `${unit(b)}${b.floors === 1 ? '' : 's'}`;

/** The handle on the roof and the count over it. Both stay on the screen while the building is, and clear of the side handles. */
function followRoof(b, sides) {
  const el = document.querySelector('#handles [data-side="up"]'),
    box = document.getElementById('floors');
  el.hidden = !b || (pull && pull.side !== 'up');
  box.hidden = !b || !!pull;
  if (!b) return;
  const [x, y] = screen(...roofOf(b)),
    [l, r] = covered(),
    seen = x > l && x < app.VW - r && y < app.VH,
    X = seen ? clamp(x, l + COUNT[1] + 8, app.VW - r - COUNT[1] - 8) : x,
    // on something low the side handles are close by: step up over the ones under the handle, or under the count
    clear = sides.reduce((m, [sx, sy]) => Math.min(m, Math.abs(sx - X) < APART ? sy - APART : Math.abs(sx - X) < COUNT[1] + 15 ? sy : m), y - ABOVE),
    Y = seen ? Math.max(clear, highest()) : clear;
  el.style.left = `${X}px`;
  el.style.top = `${Y}px`;
  box.style.left = `${X}px`;
  box.style.top = `${Y - COUNT[0]}px`;
  // the number is left alone while it is being typed
  const n = box.querySelector('input');
  if (document.activeElement !== n || n.dataset.id !== `${b.id}`) n.value = b.floors;
  n.dataset.id = b.id;
  n.setAttribute('aria-label', `${b.deck || b.lot ? 'Levels' : 'Floors'} on the model`);
  box.querySelector('span').textContent = units(b);
  box.querySelector('[data-by="-1"]').disabled = allowed(b, b.floors - 1) === b.floors;
  box.querySelector('[data-by="1"]').disabled = allowed(b, b.floors + 1) === b.floors;
  for (const k of [-1, 1]) box.querySelector(`[data-by="${k}"]`).setAttribute('aria-label', `One ${unit(b)} ${k < 0 ? 'less' : 'more'}`);
}

/** How much further out a handle at q goes along u, so the middle of something small on the screen stays free. */
function clearOf(b, q, u) {
  const [c, h] = roofOf(b),
    [m, n] = [screen(c, h), screen(c, b.up || 0)],
    d = [0, 1].map((k) => q[k] - (m[k] + n[k]) / 2),
    far = Math.hypot(...d),
    on = d[0] * u[0] + d[1] * u[1];
  return far >= CLEAR ? 0 : Math.max(0, Math.sqrt(on * on - far * far + CLEAR * CLEAR) - on);
}
const midOfRamp = (r) => r.at(r.l / 2, 0);
/** What is on a wall: the opening for cars, and the ramp along a side. now: where it is. near: where it goes for a point. all: one for each wall. */
const ON_WALL = {
  gate: { now: (b) => (b.lot ? null : gateNow(b)), near: gateNow, all: gatesNow, mid: midOf, step: (to) => ({ do: 'gate', at: to }) },
  ramp: { now: (b) => ((r) => (r?.on === 'side' ? r : null))(b.deck ? rampNow(b) : null), near: rampNow, all: rampsNow, mid: midOfRamp, step: (to) => ({ do: 'ramp', to: 'side', at: to }) },
};
/** Its handle, a bit further out than the others where they would meet. */
function followWall(side, b, sides) {
  const el = document.querySelector(`#handles [data-side="${side}"]`),
    it = b && fronted() && (!pull || pull.side === side) ? ON_WALL[side].now(b) : null;
  el.hidden = !it;
  if (!it) return;
  const m = ON_WALL[side].mid(it),
    [x, y] = screen(m, 0),
    [x1, y1] = screen([m[0] + it.n[0] * 20, m[1] + it.n[1] * 20], 0),
    l = Math.hypot(x1 - x, y1 - y) || 1,
    at = (d) => [x + ((x1 - x) / l) * d, y + ((y1 - y) / l) * d];
  let d = OUT;
  while (d < OUT + 4 * APART && sides.some((s) => Math.hypot(s[0] - at(d)[0], s[1] - at(d)[1]) < APART)) d += 6;
  const p = at(d);
  sides.push(p);
  el.style.left = `${p[0]}px`;
  el.style.top = `${p[1]}px`;
}
/** A park with parking under it, and how far that goes in: { c, line, y: the height of the park over it }. */
function withDepth() {
  const c = picked(),
    line = c?.cell && lineNow(c);
  return line ? { c, line, y: garageNow(c).top, foot: c.main ? app.board.stays.find((s) => s.main).under.foot : c.foot } : null;
}
let drawnLine = ''; // the line on the model, so it is only made again when it is another one
/** The handle on the line where the parking ends, and the line itself. */
function followDepth() {
  const el = document.querySelector('#handles [data-side="deep"]'),
    it = pull && pull.side !== 'deep' ? null : withDepth(),
    deep = it && (pull?.by === undefined ? it.line.deep : (pull.by ?? it.line.whole)),
    ends = it && lineIn(it.foot, it.line, deep),
    key = ends ? JSON.stringify([ends, it.y]) : '';
  el.hidden = !ends;
  if (key !== drawnLine) mark('deep', ends ? across(ends, it.y + 0.8) : null);
  drawnLine = key;
  if (!ends) return;
  const m = [0, 1].map((k) => (ends[0][k] + ends[1][k]) / 2),
    [x, y] = screen(m, it.y),
    [x1, y1] = screen([m[0] + it.line.n[0] * 20, m[1] + it.line.n[1] * 20], it.y);
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.firstElementChild.style.transform = `rotate(${Math.atan2(y1 - y, x1 - x)}rad)`;
}
/** So many ft in from the back, as far as that can go. null: all of it. */
const deepest = (line, ft) => (ft > line.whole - PART.low ? null : Math.round(Math.max(PART.least, ft)));
/** The part with parking under it while the line is pulled, with its number of spaces. */
function pullDepth(at) {
  const { id, line, y, from } = pull,
    to = deepest(line, line.deep + at[0] * line.n[0] + at[1] * line.n[1] - from);
  if (to === pull.by) return;
  pull.by = to;
  const g = garageNow(tryOut({ do: 'deep', id, to })?.P[id] ?? app.P[id]);
  pull.says = [`${Math.round(to ?? line.whole)} of ${Math.round(line.whole)} ft`, spacesText([spacesIn(g, app.perSpace)])].join('\n');
  mark('limit', tint(g.high ?? g.foot, C.com, 0.28, y + 0.6));
}
const out = {}; // px each handle was moved out. It stays the same while one is pulled

/** Keeps the handles where they belong while the view turns. */
function follow() {
  const b = now(),
    sides = [];
  for (const el of document.querySelectorAll('#handles [data-side]:not([data-side="up"], [data-side="gate"], [data-side="ramp"], [data-side="deep"])')) {
    el.hidden = !b || (pull && pull.side !== el.dataset.side);
    if (el.hidden) continue;
    const dir = facing(b, el.dataset.side),
      p = sideOf(b, el.dataset.side),
      [x, y] = screen(p, b.up || 0),
      [x1, y1] = screen([p[0] + dir[0] * 20, p[1] + dir[1] * 20], b.up || 0),
      l = Math.hypot(x1 - x, y1 - y) || 1,
      u = [(x1 - x) / l, (y1 - y) / l],
      { side } = el.dataset;
    if (!pull) out[side] = OUT + clearOf(b, [x + u[0] * OUT, y + u[1] * OUT], u);
    sides.push([x + u[0] * out[side], y + u[1] * out[side]]);
    el.style.left = `${sides[sides.length - 1][0]}px`;
    el.style.top = `${sides[sides.length - 1][1]}px`;
    el.firstElementChild.style.transform = `rotate(${Math.atan2(y1 - y, x1 - x)}rad)`;
  }
  followWall('gate', withCars(), sides);
  followWall('ramp', withCars(), sides);
  followDepth();
  followRoof(b, sides);
  const tag = document.getElementById('size');
  tag.hidden = !pull || !(pull.side === 'deep' ? pull.says : withCars());
  if (tag.hidden) return;
  const el = document.querySelector(`#handles [data-side="${pull.side}"]`);
  tag.style.left = el.style.left;
  tag.style.top = el.style.top;
  if (pull.side === 'deep') {
    tag.textContent = pull.says;
    return;
  }
  if (pull.side === 'gate') {
    const g = gateNow(withCars());
    tag.textContent = [g.street, `${Math.round(g.wide)} ft wide`].filter(Boolean).join('\n');
    return;
  }
  if (pull.side === 'ramp') {
    const r = rampNow(withCars());
    tag.textContent = `Ramp\n${Math.round(r.w)} by ${Math.round(r.l)} ft`;
    return;
  }
  const lines = pull.side === 'up' ? [`${b.floors} ${units(b)}, ${Math.round(b.H)} ft`] : [sizeText(groundOf(b)), `${Math.round(area(b)).toLocaleString('en-US')} sq ft`];
  if (b.deck || b.lot) lines.push(spacesText([spacesIn(b, app.perSpace)]));
  tag.textContent = lines.join('\n');
}

const area = (b) => groundOf(b).reduce((a, p) => a + polyArea(p), 0);
const same = (a, b) => Math.abs(area(a) - area(b)) < 1;
const along = (p, [sx, sy]) => p[0] * sx + p[1] * sy;

function end(keep) {
  if (!pull) return;
  const { id, side, by, base } = pull;
  pull = null;
  app.held = null;
  app.lifting = false;
  mark('limit', null);
  if (side === 'deep') (keep && by !== undefined && change({ do: 'deep', id, to: by })) || buildDowntownScene();
  else if (ON_WALL[side]) (keep && by && change({ id, ...ON_WALL[side].step(by) })) || buildDowntownScene();
  else if (keep && side === 'up' && by) change({ do: 'floors', id, n: base.floors + by });
  else if (keep && Math.abs(by) >= 1) change({ do: 'pull', id, side, by });
  else buildDowntownScene();
  // put back in place now, so the next press finds them
  follow();
}

/** Sets the number of floors or levels of one building or parking, as typed or stepped. */
export function setCount(id, text) {
  const b = app.P[id],
    n = Math.round(parseFloat(text));
  if (!b || b.cell || b.into !== undefined || !Number.isFinite(n) || allowed(b, n) === b.floors) return false;
  return change({ do: 'floors', id, n: allowed(b, n) });
}

/** Takes hold of the roof. A floor is added for as far up as it looks on the screen. */
function grabRoof(e, b) {
  const [mid, h] = roofOf(b),
    up = tryOut({ do: 'floors', id: b.id, n: b.floors + 1 }),
    ft = (up && up.P[b.id].H - b.H) || 10,
    px = screen(mid, h)[1] - screen(mid, h + ft)[1];
  pull = { id: b.id, side: 'up', from: e.clientY, by: 0, base: b, pointer: e.pointerId, px: Math.max(LEAST_PX, px) };
  app.lifting = true;
}

function pullRoof(e) {
  const { id, base, from, px } = pull,
    n = allowed(base, base.floors + Math.round((from - e.clientY) / px));
  if (n - base.floors === pull.by) return;
  pull.by = n - base.floors;
  const P = (pull.by && tryOut({ do: 'floors', id, n })?.P) || app.P;
  pull.shape = P[id];
  reshape(pull.shape, P.filter((m) => m.under === id));
  app.shadows();
}

/** The opening goes to the wall on a street that is closest to the pointer, and the ramp to the closest wall with room. */
function pullWall(at) {
  const { id, side, base, by } = pull,
    { near, mid, step } = ON_WALL[side],
    it = near(base, at),
    to = it && mid(it);
  if (!to || (by && Math.hypot(to[0] - by[0], to[1] - by[1]) < 0.1)) return;
  const after = tryOut({ id, ...step(to) })?.P[id],
    shape = after?.cell ? garageNow(after) : after;
  if (!shape) return;
  pull.by = to;
  pull.shape = shape;
  reshape(shape, app.P.filter((m) => m.under === id && m.into === undefined));
  app.shadows();
}
/** With the arrow keys: left and right along the wall, up and down to the next wall. */
function stepWall(side, key) {
  const b = withCars(),
    { near, mid, step } = ON_WALL[side],
    gate = ON_WALL[side].now(b),
    m = mid(gate),
    n = key === 'ArrowRight' || key === 'ArrowUp' ? 1 : -1;
  let to = null;
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    const all = ON_WALL[side].all(b),
      off = (g) => Math.abs((m[0] - g.line[0][0]) * g.n[0] + (m[1] - g.line[0][1]) * g.n[1]) + (g.n[0] * gate.n[0] + g.n[1] * gate.n[1] > 0.99 ? 0 : 1e4),
      on = all.reduce((best, g, i) => (off(g) < off(all[best]) ? i : best), 0);
    if (all.length > 1) to = mid(all[(on + n + all.length) % all.length]);
  } else
    for (let d = KEY; d <= FURTHER && !to; d += WALK) {
      const g = near(b, [m[0] - gate.n[1] * n * d, m[1] + gate.n[0] * n * d]),
        c = mid(g);
      if ((c[0] - m[0]) * -gate.n[1] * n + (c[1] - m[1]) * gate.n[0] * n > 1) to = c;
    }
  if (to) change({ id: b.id, ...step(to) });
}

export function init() {
  const box = document.getElementById('handles');
  box.innerHTML = `${Object.keys(SIDES)
    .map((s) => `<button data-side="${s}" aria-label="Stretch the ${s} side" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg></button>`)
    .join('')}<button data-side="up" aria-label="Pull the roof up or down" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M6.5 8.5L12 3l5.5 5.5M6.5 15.5L12 21l5.5-5.5"/></svg></button><button data-side="gate" aria-label="Move the opening for cars" data-tip="Cars drive in here. Drag it along the wall, or to another wall on a street." hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 16v-4l2-5h14l2 5v4zM5 16v3M19 16v3M4 12h16"/></svg></button><button data-side="ramp" aria-label="Move the ramp" data-tip="The ramp up to the top level. Drag it along the wall, or to another wall with room for it." hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 19h18V9zM8 9l7-4M11.500 4.300L15 5l-1.800 3.100"/></svg></button><button data-side="deep" aria-label="Move the line where the parking ends" data-tip="Parking goes under the park up to this line. Drag it in or out." hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4"/></svg></button>
    <div id="floors" class="glass" role="group" aria-label="Number of floors" hidden><button data-by="-1">−</button><label><input type="number" inputmode="numeric" min="0" max="${MOST_FLOORS}" step="1" /><span></span></label><button data-by="1">+</button></div>
    <span class="name pin" id="size" hidden></span>`;
  const count = box.querySelector('#floors');
  count.addEventListener('click', (e) => {
    const { by } = e.target.dataset;
    if (by && app.sel != null) setCount(app.sel, app.P[app.sel].floors + +by);
  });
  count.addEventListener('change', (e) => {
    // what was typed belongs to the building it was typed for
    if (+e.target.dataset.id === app.sel && !setCount(app.sel, e.target.value)) e.target.value = app.P[app.sel].floors;
    else if (app.sel != null) e.target.value = app.P[app.sel].floors;
  });
  count.addEventListener('focusin', (e) => e.target.select && e.target.select());
  box.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-side]'),
      park = el?.dataset.side === 'deep' ? withDepth() : null,
      b = park ? park.c : ON_WALL[el?.dataset.side] ? withCars() : now();
    if (!el || e.button || !b || pull) return;
    settle();
    const at = onGround(e, park ? park.y : b.up || 0);
    if (!at && el.dataset.side !== 'up') return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    if (park) {
      const { line, y } = park;
      pull = { id: b.id, side: 'deep', line, y, from: at[0] * line.n[0] + at[1] * line.n[1], by: undefined, pointer: e.pointerId };
      return;
    }
    if (el.dataset.side === 'up') grabRoof(e, b);
    else if (ON_WALL[el.dataset.side]) pull = { id: b.id, side: el.dataset.side, by: null, base: b, pointer: e.pointerId };
    else {
      pull = { id: b.id, side: el.dataset.side, from: along(at, facing(b, el.dataset.side)), by: 0, base: b, pointer: e.pointerId };
      // edges to stop at: the street edge first, then the lot lines, then the walls of what stands there
      const here = app.P.filter((m) => m.into === undefined && m.id !== b.id);
      pull.near = [app.board.blocks.map((p) => [p]), here.filter((m) => m.cell && m.build).map((m) => m.foot), here.filter((m) => !m.cell).map(groundOf)];
      // how far that side can go before it meets a street or a neighbor
      const most = tryOut({ do: 'pull', id: b.id, side: pull.side, by: FAR });
      if (most && !b.up) mark('limit', around(groundOf(most.P[b.id]), C.com));
    }
    app.held = b.id;
    buildDowntownScene();
  });
  box.addEventListener('pointermove', (e) => {
    if (!pull || e.pointerId !== pull.pointer) return;
    if (pull.side === 'up') return pullRoof(e);
    const at = onGround(e, pull.side === 'deep' ? pull.y : pull.base.up || 0);
    if (!at) return;
    if (pull.side === 'deep') return pullDepth(at);
    if (ON_WALL[pull.side]) return pullWall(at);
    const by = Math.round(snap(pull.base, pull.side, along(at, facing(pull.base, pull.side)) - pull.from, pull.near) * 10) / 10;
    if (by === pull.by) return;
    const shape = (by && tryOut({ do: 'pull', id: pull.id, side: pull.side, by })?.P[pull.id]) || pull.base;
    // pushed in too far, or up against a street: it stays as it was a moment ago
    if (by && same(shape, pull.base)) return;
    pull.by = by;
    pull.shape = shape;
    reshape(pull.shape);
    app.shadows();
  });
  box.addEventListener('pointerup', () => end(true));
  box.addEventListener('pointercancel', () => end(false));
  box.addEventListener('keydown', (e) => {
    const el = e.target.closest('[data-side]'),
      n = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!el || !n || pull || !(el.dataset.side === 'deep' ? withDepth() : ON_WALL[el.dataset.side] ? withCars() : now())) return;
    e.preventDefault();
    if (el.dataset.side === 'deep') {
      const { c, line } = withDepth();
      return change({ do: 'deep', id: c.id, to: deepest(line, Math.min(line.deep, line.whole - PART.low) + n * KEY) });
    }
    if (ON_WALL[el.dataset.side]) return stepWall(el.dataset.side, e.key);
    if (el.dataset.side === 'up') return setCount(app.sel, app.P[app.sel].floors + n);
    const op = { do: 'pull', id: app.sel, side: el.dataset.side, by: n * KEY },
      v = tryOut(op);
    if (v && !same(v.P[app.sel], app.P[app.sel])) change(op);
  });
  addEventListener('keydown', (e) => e.key === 'Escape' && pull && (e.stopImmediatePropagation(), end(false)), true);
  app.frames.push(follow);
}

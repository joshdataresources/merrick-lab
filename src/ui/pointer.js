// What a tap, a drag and a hover do on the model. It goes by the tool in the bar at the top. With Select, a tap picks and a
// drag moves only what it started on. A drag that starts on nothing turns the view.
import THREE from '../three-global.js';
import { app, onDesign } from '../app.js';
import { change, tryOut } from '../changes.js';
import { neighbors, underLine } from '../layout/board.js';
import { overlap, polyArea } from '../layout/clip.js';
import { groundOf, inside, keepOn, landing, shift } from '../layout/edits.js';
import { crossLine, sizeText, snapMove } from '../layout/shape.js';
import { across, around, carry, designOutline, fromMap, lotsShown, mark, showGhost, toDesign } from '../scene/design.js';
import { buildDowntownScene, drawSelection } from '../scene/downtown.js';
import { settle } from '../scene/cameras.js';
import { C } from '../scene/materials.js';
import { renderer, stage } from '../scene/renderer.js';
import { say, setTool } from './blocks.js';
import { info, join, select } from './info.js';
import { tag } from './tag.js';

const SLOP = 6; // px. A press that moves less than this is a tap
const BELOW = -2; // a house or another building that stays. The tap is for the lot under it
const ONTO = 0.25; // share of a building that has to lie over another one for the two to become one
const ray = new THREE.Raycaster(),
  floor = new THREE.Plane(new THREE.Vector3(0, 1, 0)),
  spot = new THREE.Vector3();
/* What is going on while the pointer is down: { x, y, pointer, id, grab, at, mode }. grab: the point it was taken hold of in
   the scene, at: the same in the design's axes. mode: 'move', 'cover', 'cut', 'gather' or 'paint'. */
let press = null;

const area = (polys) => polys.reduce((a, p) => a + polyArea(p), 0);
const isMass = (id) => id != null && onDesign() && !app.P[id].cell;
/** What stands on the ground there, or the open ground of a lot. On the plan, the whole lot. */
const shapeOf = (b) => (b.cell ? (app.S.view === 'plan' || !b.free.length ? b.foot : b.free) : groundOf(b));
const middle = (polys) => {
  const p = polys.flatMap((q) => q[0]);
  return [0, 1].map((k) => (Math.min(...p.map((c) => c[k])) + Math.max(...p.map((c) => c[k]))) / 2);
};
const tall = (b) => (b.cell ? 0 : (b.up || 0) + b.H);

function aim(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 }, app.cam);
}

/** What is under the pointer: { id, point, at }. */
function hit(e) {
  aim(e);
  const h = app.town.visible && ray.intersectObjects(app.pick)[0];
  if (!h) return { id: null };
  let id = h.object.userData.own[h.faceIndex];
  const at = onDesign() ? toDesign([h.point.x, h.point.z]) : null;
  if (id === BELOW) {
    const c = lotsShown() && app.P.find((b) => b.cell && b.into === undefined && b.foot.some((p) => inside(p, at)));
    id = c ? c.id : null;
  }
  if (id === -1) id = null;
  if (id != null && onDesign() && app.P[id].into !== undefined) id = app.P[id].into;
  return { id, point: h.point, at };
}

/** The point on a level plane under the pointer, in the design's axes. */
export function onGround(e, y) {
  aim(e);
  floor.constant = -y;
  return ray.ray.intersectPlane(floor, spot) ? toDesign([spot.x, spot.z]) : null;
}

/** The lot, building or parking a block would land on. */
export const target = (e) => hit(e);

// ---- Dropping

const block = (ids, as, at) => ({ do: 'drop', as, ids, at, fit: app.S.fit });
let shown = '';
/** Shows what dropping a block on some lots would give, with its size. null takes it away. */
export function preview(ids, as, at) {
  const key = ids ? `${as} ${app.S.fit} ${ids}` : '';
  if (key === shown) return;
  shown = key;
  const v = ids && tryOut(block(ids, as, at)),
    b = v && v.made.length ? v.P[v.made[0]] : null;
  showGhost(b);
  tag(b ? `${sizeText(groundOf(b))}\n${b.floors} ${b.deck ? 'level' : 'floor'}${b.floors === 1 ? '' : 's'}` : null, b && middle(groundOf(b)), b ? b.H : 0);
}

/** Puts a block on the board and picks it, so it can be moved and stretched right away. */
export function drop(ids, as, at) {
  const b = app.P[ids[0]];
  setTool('select');
  if (change(block(ids, as, at), { pick: true })) return;
  select(ids[0]);
  // the same type is there already, or the lot's zone has no buildings
  if (b.cell) say(b.build ? 'There is no room on this lot. Erase something first.' : 'This zone has no buildings. Give the lot another zone on its card to build here.');
}

// ---- Cutting

/** The cut for a line, or for a tap on one thing: { line, ids, v }. v is the board after it, or nothing when it can't be cut there. */
function cutFor(line, ids) {
  if (!line) return null;
  const on = ids || underLine(app.state, line, app.S.view === 'plan');
  return { line, ids: on, v: on.length ? tryOut({ do: 'cut', ids: on, line }) : null };
}
const tapCut = (id, at) => (id == null || !at ? null : cutFor(crossLine(shapeOf(app.P[id]), at) || crossLine(app.P[id].cell ? app.P[id].foot : [], at), [id]));

/** Shows the line of a cut, and how big the parts get. */
function showCut(c, y = 0) {
  mark('cut', c ? across(c.line, y + 3, c.v ? C.com : C.now) : null);
  const on = c && c.line[0].map((v, k) => (v + c.line[1][k]) / 2);
  tag(c ? (c.v ? c.v.made.slice(0, 4).map((i) => sizeText(shapeOf(c.v.P[i]))).join('\n') : 'Too small to cut here') : null, on, y);
}

function makeCut(c) {
  showCut(null);
  if (c && c.v) change({ do: 'cut', ids: c.ids, line: c.line.map((p) => p.map((v) => Math.round(v * 10) / 10)) });
  else if (c) say('Both parts of a cut need at least 400 sq ft.');
  if (c && c.v) app.sel = null;
  drawSelection();
  info();
}

// ---- Moving

const movable = (id) => app.tool === 'select' && app.S.view === 'design' && !app.joining && isMass(id);

function lift() {
  const b = app.P[press.id];
  press.on = true;
  app.held = press.id;
  if (app.sel !== press.id) select(press.id);
  mark('hover', null);
  // the edges it can line up with: the lots, and what stands on them
  press.near = app.P.filter((m) => m.into === undefined && m.id !== b.id && (m.cell ? m.build : !m.up)).flatMap((m) => (m.cell ? m.foot : groundOf(m)));
  press.beside = neighbors(app.state, b.id);
  buildDowntownScene();
  renderer.domElement.style.cursor = 'grabbing';
}

/** The building or parking of the same type that the held one lies over, so the two can become one. */
function over(b, ground) {
  const own = area(ground);
  let best = null;
  for (const m of app.P) {
    if (m.into !== undefined || m.cell || m.id === b.id || m.up || !!(m.deck || m.lot) !== !!(b.deck || b.lot)) continue;
    const a = overlap(ground, groundOf(m));
    if (a > ONTO * Math.min(own, area(groundOf(m))) && (!best || a > best.a)) best = { id: m.id, a };
  }
  return best && best.id;
}

function drag(e) {
  aim(e);
  floor.constant = -press.grab.y;
  if (!ray.ray.intersectPlane(floor, spot)) return;
  const b = app.P[press.id],
    base = app.design.base.map((v) => v / 10),
    own = groundOf(b);
  press.by = keepOn(b, snapMove(own, press.near, fromMap([spot.x - press.grab.x, spot.z - press.grab.z])), base);
  const ground = shift(own, press.by),
    under = landing(app.P, { ...b, at: press.by, foot: b.foot && ground, layers: b.layers.map((l) => (l.y0 ? l : { ...l, polys: shift(l.polys, press.by) })) }),
    to = under ? null : over(b, ground);
  if (to !== press.into) {
    press.into = to;
    mark('merge', to == null ? null : designOutline(app.P[to], { color: C.com, px: 4 }));
  }
  carry(press.by, under ? under.H : 0);
  tag(to != null ? `Let go to merge with ${app.P[to].name}` : under ? 'On the roof of the parking' : `${sizeText(own)}\nMoved ${Math.round(Math.hypot(...press.by))} ft`, middle(ground), (under ? under.H : 0) + b.H);
  app.shadows();
}

/** Lets go of what is being dragged. keep: false puts it back where it was. */
function letGo(keep) {
  const { id, by, into, beside } = press;
  press = null;
  app.held = null;
  app.ctl.enabled = true;
  renderer.domElement.style.cursor = '';
  mark('merge', null);
  tag(null);
  const far = by && Math.hypot(...by) >= 1;
  if (keep && far && into != null) {
    // two that were side by side join where they stand. Anything else joins where it was let go
    if (change({ do: 'merge', ids: [into, id], ...(beside.includes(into) ? {} : { by }) }, { pick: true })) return;
  }
  if (keep && far) change({ do: 'move', id, by });
  else buildDowntownScene();
}

// ---- Pressing

const MODE = { select: 'move', building: 'cover', deck: 'cover', cut: 'cut', merge: 'gather', paint: 'paint' };

function down(e) {
  // a second finger zooms, so what the first one holds goes back
  stop();
  if (!e.isPrimary || e.button || e.target !== renderer.domElement) return;
  const h = hit(e),
    mode = !onDesign() || h.id == null ? null : app.tool === 'select' && !movable(h.id) ? null : MODE[app.tool];
  mark('hover', null);
  press = { x: e.clientX, y: e.clientY, pointer: e.pointerId, id: h.id, grab: h.point, at: h.at, mode: mode || null, ids: [h.id] };
  // the view holds still while a mass is held, or lots are being covered
  app.ctl.enabled = !mode;
  if (mode) settle();
  if (mode === 'cover') preview(press.ids, app.tool, press.at);
  if (mode === 'gather' || mode === 'paint') gathered();
  if (mode === 'cut') showCut(tapCut(h.id, h.at), tall(app.P[h.id]));
}

/** Takes back whatever is going on. */
function stop() {
  if (press && press.on) letGo(false);
  if (press) app.ctl.enabled = true;
  press = null;
  preview(null);
  for (const m of ['cut', 'merge', 'hover']) mark(m, null);
  tag(null);
}

/** Outlines what a drag has touched so far. */
function gathered() {
  const g = around([], C.com);
  for (const i of press.ids) g.add(...designOutline(app.P[i], { color: C.com, px: 4 }).children);
  mark('merge', g);
  if (app.tool === 'merge') tag(press.ids.length > 1 ? `${press.ids.length} together` : null, press.at, tall(app.P[press.id]));
}

function move(e) {
  if (!press || e.pointerId !== press.pointer || !press.mode) return;
  const far = Math.hypot(e.clientX - press.x, e.clientY - press.y) > SLOP;
  if (press.mode === 'move') {
    if (!press.on) {
      if (!far) return;
      lift();
    }
    return drag(e);
  }
  if (press.mode === 'cut') {
    if (!far) return;
    const to = onGround(e, press.grab.y);
    if (!to) return;
    press.cut = cutFor([press.at, to]);
    return showCut(press.cut, press.grab.y);
  }
  const { id } = hit(e);
  if (id == null || press.ids.includes(id)) return;
  if (press.mode === 'paint') {
    if (!app.P[id].cell) return;
    press.ids.push(id);
    return gathered();
  }
  if (press.mode === 'gather') {
    if (app.P[id].cell && app.S.view === 'design' && !app.P[press.id].cell && !app.P[id].build) return;
    if (!press.ids.some((i) => neighbors(app.state, i).includes(id))) return;
    press.ids.push(id);
    return gathered();
  }
  const ids = [...press.ids, id],
    v = tryOut(block(ids, app.tool, press.at)),
    was = tryOut(block(press.ids, app.tool, press.at));
  // a lot across the street can't be covered by the same one
  if (!v || !was || area(groundOf(v.P[v.made[0]])) < area(groundOf(was.P[was.made[0]])) + 100) return;
  press.ids = ids;
  preview(ids, app.tool, press.at);
}

function up(e) {
  if (!press || e.pointerId !== press.pointer) return;
  if (press.on) return letGo(true);
  const p = press,
    far = Math.hypot(e.clientX - p.x, e.clientY - p.y) > SLOP;
  stop();
  if (p.mode === 'cover') return drop(p.ids, app.tool, p.at);
  if (p.mode === 'cut') return makeCut(far ? p.cut : tapCut(p.id, p.at));
  if (p.mode === 'paint') {
    if (!change({ do: 'zone', ids: p.ids, to: app.paint })) select(p.id);
    return;
  }
  if (p.mode === 'gather') {
    // a tap on one, then on the one next to it, does the same as a drag over both
    if (p.ids.length > 1) change({ do: 'merge', ids: p.ids }, { pick: true });
    else if (app.sel != null && app.joining && neighbors(app.state, app.sel).includes(p.id)) change({ do: 'merge', ids: [app.sel, p.id] }, { pick: true });
    else {
      select(p.id);
      if (neighbors(app.state, p.id).length) join(true);
    }
    return;
  }
  if (far) return;
  const { id } = hit(e);
  if (app.tool === 'erase') {
    if (isMass(id)) erase(id);
  } else if (app.joining && app.tool === 'select') {
    if (neighbors(app.state, app.sel).includes(id)) change({ do: 'merge', ids: [app.sel, id] }, { pick: true });
  } else select(id);
}

export function erase(id) {
  app.sel = null;
  change({ do: 'erase', id });
}

// ---- Hovering, with a mouse

let hovered = null;
/** Shows what the tool would do to what is under the pointer, and how big that is. */
function look(e) {
  const { id, at } = hit(e),
    b = id == null || !onDesign() ? null : app.P[id],
    style = renderer.domElement.style;
  style.cursor = movable(id) ? 'grab' : b && app.tool !== 'select' && (app.tool !== 'erase' || !b.cell) ? (app.tool === 'cut' ? 'crosshair' : 'pointer') : '';
  if (app.tool === 'building' || app.tool === 'deck') return preview(b ? [id] : null, app.tool, at);
  if (app.tool === 'cut') return showCut(b && tapCut(id, at), b ? tall(b) : 0);
  const key = b ? `${id} ${app.tool} ${app.sel}` : null;
  if (key === hovered) return;
  hovered = key;
  const show = b && (app.tool !== 'erase' || !b.cell) && id !== app.sel;
  mark('hover', show ? designOutline(b.cell ? { ...b, foot: shapeOf(b) } : b, { color: app.tool === 'merge' || app.tool === 'paint' ? C.com : C.meas }) : null);
  tag(show ? `${sizeText(shapeOf(b))}\n${Math.round(area(shapeOf(b))).toLocaleString('en-US')} sq ft` : null, show && middle(shapeOf(b)), show ? tall(b) : 0);
}

function hover() {
  let last = null;
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons || press) return;
    if (!last)
      requestAnimationFrame(() => {
        if (!press && last) look(last);
        last = null;
      });
    last = e;
  });
  renderer.domElement.addEventListener('pointerleave', () => {
    last = null;
    if (!press) clear();
  });
}
/** Takes away what hovering shows, for when the board or the tool changes under the pointer. */
export function clear() {
  hovered = null;
  if (!press) stop();
}

export function init() {
  // ahead of the camera's own listeners, which are on the canvas
  stage.addEventListener('pointerdown', down, true);
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', stop);
  hover();
  addEventListener('keydown', (e) => {
    const typing = e.target.closest && e.target.closest('input, select');
    if (e.key === 'Escape') {
      if (press && press.mode) stop();
      else if (app.tool !== 'select') setTool('select');
      else if (app.joining) join(false);
      else select(null);
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && !typing && app.S.view === 'design' && isMass(app.sel)) erase(app.sel);
  });
}

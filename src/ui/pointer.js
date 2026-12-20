// What a tap, a drag and a hover do on the model. It goes by the tool in the bar at the top. With Select, a tap picks and a
// drag moves only what it started on. A drag that starts on nothing turns the view.
import THREE from '../three-global.js';
import { app, onBoard } from '../app.js';
import { change, tryOut } from '../changes.js';
import { lotAt, neighbors, riders, spot as place, standing, underLine } from '../layout/board.js';
import { polyArea } from '../layout/clip.js';
import { groundOf, shift } from '../layout/edits.js';
import { crossLine, sizeText, snapMove } from '../layout/shape.js';
import { across, around, carry, designOutline, fromMap, mark, showGhost, toDesign } from '../scene/design.js';
import { buildDowntownScene } from '../scene/downtown.js';
import { settle } from '../scene/cameras.js';
import { C } from '../scene/materials.js';
import { renderer, stage } from '../scene/renderer.js';
import { say, setTool } from './blocks.js';
import { join, select } from './info.js';
import { walked } from './panel.js';
import { tag } from './tag.js';
import * as street from '../view/street.js';

const SLOP = 6; // px. A press that moves less than this is a tap
const ray = new THREE.Raycaster(),
  floor = new THREE.Plane(new THREE.Vector3(0, 1, 0)),
  spot = new THREE.Vector3();
/* What is going on while the pointer is down: { x, y, pointer, id, grab, at, mode }. grab: the point it was taken hold of in
   the scene, at: the same in the design's axes. mode: 'move', 'cover', 'cut', 'gather' or 'paint'. */
let press = null;

const area = (polys) => polys.reduce((a, p) => a + polyArea(p), 0);
const isMass = (id) => id != null && onBoard() && !app.P[id].cell;
/** On the Zones tab, cutting and merging are for the lots. The blocks that nobody changed go along. */
const onLots = () => app.S.tab === 'zones';
/** What stands on the ground there, or the open ground of a lot. */
const shapeOf = (b) => (!b.cell ? groundOf(b) : onLots() || !b.free.length ? b.foot : b.free);
const middle = (polys) => {
  const p = polys.flatMap((q) => q[0]);
  return [0, 1].map((k) => (Math.min(...p.map((c) => c[k])) + Math.max(...p.map((c) => c[k]))) / 2);
};
const tall = (b) => (b.cell ? 0 : (b.up || 0) + b.H);

function aim(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 }, app.cam);
}

/**
 * What is under the pointer: { id, lot, point, at }. id is the block there, or the lot when its ground was hit. A house or
 * a building that stays counts as its lot.
 */
function hit(e) {
  aim(e);
  if (!onBoard()) return { id: null };
  const h = ray.intersectObjects(app.pick)[0];
  let point = h && h.point,
    id = h ? h.object.userData.own[h.faceIndex] : -1;
  if (!h) {
    floor.constant = 0;
    if (!ray.ray.intersectPlane(floor, spot)) return { id: null };
    point = spot.clone();
  }
  const at = toDesign([point.x, point.z]),
    mass = id >= 0 && !app.P[id].cell ? (app.P[id].into ?? id) : null,
    lot = lotAt(app.P, at)?.id ?? null;
  return { id: mass ?? lot, lot, point, at };
}
/** With the tools for lots, the lot under the pointer also through the block on it. */
const forTool = (h) => (app.tool === 'paint' || (onLots() && (app.tool === 'cut' || app.tool === 'merge')) ? { ...h, id: h.lot } : h);

/** The point on a level plane under the pointer, in the design's axes. */
export function onGround(e, y) {
  aim(e);
  floor.constant = -y;
  return ray.ray.intersectPlane(floor, spot) ? toDesign([spot.x, spot.z]) : null;
}

/** The lot, building or parking a block would land on. */
export const target = hit;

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
  select(b.cell ? standing(app.P, b.id) : b.id, b.cell ? b.id : null);
  // the same type is there already, or the lot's zone has no buildings
  if (b.cell) say(b.kept ? 'The main park is protected. It can be cleared on its card.' : b.build ? 'There is no room on this lot. Erase something first.' : 'This zone has no buildings. Give the lot another zone on its card to build here.');
}

// ---- Cutting

/** The cut for a line, or for a tap on one thing: { line, ids, v }. v is the board after it, or nothing when it can't be cut there. */
function cutFor(line, ids) {
  if (!line) return null;
  const on = ids || underLine(app.state, line, onLots());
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
  if (c && c.v) select(null);
}

// ---- Moving

const movable = (id) => app.tool === 'select' && !app.joining && isMass(id);

function lift() {
  const b = app.P[press.id];
  press.on = true;
  app.held = press.id;
  if (app.sel !== press.id) select(press.id);
  mark('hover', null);
  // the edges it can line up with: the street edge first, then the lot lines, then the walls of what stands there
  const here = app.P.filter((m) => m.into === undefined && m.id !== b.id),
    with_ = (press.riders = app.riders = riders(app.state, b.id));
  press.near = [app.board.blocks, here.filter((m) => m.cell && m.build).flatMap((m) => m.foot), here.filter((m) => !m.cell && !m.up && !with_.includes(m.id)).flatMap(groundOf)];
  press.to = { by: [0, 0] };
  buildDowntownScene();
  renderer.domElement.style.cursor = 'grabbing';
}

/** Moves what is held with the pointer. Where there is no place for it, it waits at the last one that had room. */
function drag(e) {
  aim(e);
  floor.constant = -press.grab.y;
  if (!ray.ray.intersectPlane(floor, spot)) return;
  const b = app.P[press.id],
    own = groundOf(b),
    to = place(app.state, b.id, snapMove(own, press.near, fromMap([spot.x - press.grab.x, spot.z - press.grab.z])));
  press.held = !to;
  if (to) press.to = to;
  const { by, under, onto = null } = press.to,
    deck = under == null ? null : app.P[under];
  if (onto !== press.into) {
    press.into = onto;
    mark('merge', onto == null ? null : designOutline(app.P[onto], { color: C.com, px: 4 }));
  }
  carry(by, deck ? deck.H : 0);
  tag(
    onto != null ? `Let go to merge with ${nameOf(app.P[onto])}` : deck ? 'On the roof of the parking' : `${sizeText(own)}\n${press.held ? 'No room there' : `Moved ${Math.round(Math.hypot(...by))} ft`}`,
    middle(shift(own, by)),
    (deck ? deck.H : 0) + b.H,
  );
  app.shadows();
}
const nameOf = (b) => (b.made ? (b.deck || b.lot ? 'this parking' : 'this building') : b.name);

/** Lets go of what is being dragged. keep: false puts it back where it was. */
function letGo(keep) {
  const { id, to, lot } = press;
  press = null;
  app.held = null;
  app.riders = [];
  app.ctl.enabled = true;
  renderer.domElement.style.cursor = '';
  mark('merge', null);
  tag(null);
  const far = to && Math.hypot(...to.by) >= 1;
  // two that are side by side become one where they stand. Anything else joins where it was let go
  if (keep && far && to.onto != null && change({ do: 'merge', ids: [to.onto, id], by: to.by }, { pick: true })) return;
  if (keep && far && to.onto == null && change({ do: 'move', id, by: to.by })) return;
  app.lot = lot;
  buildDowntownScene();
}

// ---- Pressing

const MODE = { select: 'move', building: 'cover', deck: 'cover', cut: 'cut', merge: 'gather', paint: 'paint' };

function down(e) {
  // a second finger zooms, so what the first one holds goes back
  stop();
  if (!e.isPrimary || e.button || e.target !== renderer.domElement) return;
  if (app.street) return street.down(e);
  const h = forTool(hit(e)),
    b = h.id == null ? null : app.P[h.id],
    // a block is for lots that can be built on. Over the others a drag turns the view
    idle = !b || (app.tool === 'select' && !movable(h.id)) || ((app.tool === 'building' || app.tool === 'deck') && b.cell && !b.build),
    mode = idle ? null : MODE[app.tool];
  mark('hover', null);
  press = { x: e.clientX, y: e.clientY, pointer: e.pointerId, id: h.id, lot: h.lot, grab: h.point, at: h.at, mode: mode || null, ids: [h.id] };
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
  if (app.street) return street.move(e);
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
  const { id } = forTool(hit(e));
  if (id == null || press.ids.includes(id)) return;
  if (press.mode === 'paint') {
    press.ids.push(id);
    return gathered();
  }
  if (press.mode === 'gather') {
    if (app.P[id].cell && !app.P[press.id].cell && !app.P[id].build) return;
    if (!press.ids.some((i) => neighbors(app.state, i).includes(id))) return;
    press.ids.push(id);
    return gathered();
  }
  const ids = [...press.ids, id],
    // the first one may have this type already, and then the block on it just grows
    [size, was] = [ids, press.ids].map((l) => {
      const v = tryOut(block(l, app.tool, press.at)),
        b = v ? v.P[v.made[0]] : app.P[press.id];
      return b.cell ? 0 : area(groundOf(b));
    });
  // a lot across the street can't be covered by the same one
  if (size < was + 100) return;
  press.ids = ids;
  preview(ids, app.tool, press.at);
}

function up(e) {
  if (app.street) return street.up(e, SLOP) && fromStreet(e);
  if (!press || e.pointerId !== press.pointer) return;
  if (press.on) return letGo(true);
  const p = press,
    far = Math.hypot(e.clientX - p.x, e.clientY - p.y) > SLOP;
  stop();
  if (p.mode === 'cover') return drop(p.ids, app.tool, p.at);
  if (p.mode === 'cut') return makeCut(far ? p.cut : tapCut(p.id, p.at));
  if (p.mode === 'paint') {
    if (change({ do: 'zone', ids: p.ids, to: app.paint })) return;
    select(standing(app.P, p.id), p.id);
    if (app.P[p.id].kept) say('The main park is protected. It can be cleared on its card.');
    return;
  }
  if (p.mode === 'gather') {
    // a tap on one, then on the one next to it, does the same as a drag over both
    if (p.ids.length > 1) change({ do: 'merge', ids: p.ids }, { pick: true });
    else if (app.sel != null && app.joining && neighbors(app.state, app.sel).includes(p.id)) change({ do: 'merge', ids: [app.sel, p.id] }, { pick: true });
    else {
      select(p.id, p.lot);
      if (neighbors(app.state, p.id).length) join(true);
    }
    return;
  }
  if (far) return;
  const { id, lot } = hit(e);
  if (app.tool === 'stand') return stand(e);
  // the tap was on a lot that can't be built on
  if ((app.tool === 'building' || app.tool === 'deck') && id != null) return drop([id], app.tool, p.at);
  if (app.tool === 'erase') {
    if (isMass(id)) erase(id);
  } else if (app.joining && app.tool === 'select') {
    if (neighbors(app.state, app.sel).includes(id)) change({ do: 'merge', ids: [app.sel, id] }, { pick: true });
  } else if (id != null && app.P[id].cell) select(standing(app.P, id), id);
  else select(id, lot);
}

/** Goes down to the sidewalk or the street that was tapped. */
function stand(e) {
  const { id, point, at } = hit(e);
  if (isMass(id) || !point || !street.stand(at)) return say('There is no sidewalk or street there. Tap one to stand on it.');
  select(null);
  setTool('select');
  walked();
}
/** A tap on the street picks a building, or walks to that place. */
function fromStreet(e) {
  const { id, lot, at } = hit(e);
  if (isMass(id)) select(id, lot);
  else if (at && street.footing(at) !== null) street.stand(at);
  else select(null);
}

export function erase(id) {
  select(null);
  change({ do: 'erase', id });
}

// ---- Hovering, with a mouse

let hovered = null;
/** Shows what the tool would do to what is under the pointer, and how big that is. */
function look(e) {
  const { id, at } = forTool(hit(e)),
    b = id == null ? null : app.P[id],
    style = renderer.domElement.style;
  if (app.street) return void (style.cursor = isMass(id) ? 'pointer' : 'grab');
  style.cursor = app.tool === 'stand' ? 'crosshair' : movable(id) ? 'grab' : b && app.tool !== 'select' && (app.tool !== 'erase' || !b.cell) ? (app.tool === 'cut' ? 'crosshair' : 'pointer') : '';
  if (app.tool === 'building' || app.tool === 'deck') return preview(b && (!b.cell || b.build) ? [id] : null, app.tool, at);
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
    if (app.street && !typing && street.key(e.key)) return e.preventDefault();
    if (e.key === 'Escape') {
      if (press && press.mode) stop();
      else if (app.tool !== 'select') setTool('select');
      else if (app.joining) join(false);
      else select(null);
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && !typing && !app.street && isMass(app.sel)) erase(app.sel);
  });
}

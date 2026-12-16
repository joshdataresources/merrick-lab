// Tap a mass to read its numbers, or drag it to move only that one. With a block picked, a tap fills a lot and a drag
// covers more lots. A drag that starts anywhere else turns the view.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { change, tryOut } from '../changes.js';
import { keepOn, landing, moved, neighbors } from '../layout/edits.js';
import { carry, fromMap, lotsShown, showGhost } from '../scene/design.js';
import { buildDowntownScene } from '../scene/downtown.js';
import { renderer, stage } from '../scene/renderer.js';
import { setTool } from './blocks.js';
import { join, select } from './info.js';

const SLOP = 6; // px. A press that moves less than this is a tap
const ray = new THREE.Raycaster(),
  floor = new THREE.Plane(new THREE.Vector3(0, 1, 0)),
  spot = new THREE.Vector3();
/* { x, y, pointer, id, grab, mine, on, by, lots }. grab: the point it was taken hold of. mine: it can be moved. on: it is
   being dragged. lots: what a picked block would cover */
let press = null;

function aim(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 }, app.cam);
}

/** What is under the pointer: { id, point }. A house that stays has no id, and neither does a lot that is not shown. */
function hit(e) {
  aim(e);
  const h = app.town.visible && ray.intersectObjects(app.pick)[0];
  let id = h ? h.object.userData.own[h.faceIndex] : -1;
  if (id === -1) id = null;
  if (id != null && app.S.view === 'design') {
    if (app.P[id].into !== undefined) id = app.P[id].into;
    if (id !== null && app.P[id].open && !lotsShown()) id = null;
  }
  return { id, point: h && h.point };
}

/** The point on a level plane under the pointer, as a step in the design's axes. Only differences between two of them mean anything. */
export function onGround(e, y) {
  aim(e);
  floor.constant = -y;
  return ray.ray.intersectPlane(floor, spot) ? fromMap([spot.x, spot.z]) : null;
}

/** The lot, building or parking a block would land on. */
export const target = (e) => hit(e).id;

let shown = '';
/** Shows what dropping a block on some lots would give. null takes it away. */
export function preview(ids, as) {
  const key = ids ? `${as} ${ids}` : '';
  if (key === shown) return;
  shown = key;
  const b = ids && tryOut({ do: 'drop', as, ids })[ids[0]];
  showGhost(b && !b.open && b !== app.P[ids[0]] ? b : null);
}

/** Puts a block on the board and picks it, so it can be stretched right away. */
export function drop(ids, as) {
  const b = app.P[ids[0]];
  app.sel = ids[0];
  // the same type is there already
  if (ids.length < 2 && !b.open && !b.lot && !!b.deck === (as === 'deck')) select(ids[0]);
  else change({ do: 'drop', as, ids });
}

const movable = (id) => app.S.view === 'design' && !app.joining && !app.tool && id != null && !app.P[id].open;
const dropping = () => app.tool === 'building' || app.tool === 'deck';

function down(e) {
  // a second finger zooms, so what the first one holds goes back
  if (press && press.on) letGo(false);
  press = null;
  preview(null);
  app.ctl.enabled = true;
  if (!e.isPrimary || e.button || e.target !== renderer.domElement) return;
  const h = hit(e);
  press = { x: e.clientX, y: e.clientY, pointer: e.pointerId, id: h.id, grab: h.point, mine: movable(h.id), lots: dropping() && h.id != null ? [h.id] : null };
  // the view holds still while a mass is held, or lots are being covered
  app.ctl.enabled = !press.mine && !press.lots;
  preview(press.lots, app.tool);
}

function lift() {
  press.on = true;
  app.held = press.id;
  if (app.sel !== press.id) select(press.id);
  buildDowntownScene();
  renderer.domElement.style.cursor = 'grabbing';
}

function move(e) {
  if (!press || e.pointerId !== press.pointer) return;
  if (press.lots) {
    const { id } = hit(e);
    if (id == null || press.lots.includes(id) || !app.P[id].open) return;
    const more = [...press.lots, id];
    // a lot across the street can't be covered by the same one
    if (tryOut({ do: 'drop', as: app.tool, ids: more })[id]?.into !== more[0]) return;
    press.lots = more;
    preview(more, app.tool);
    return;
  }
  if (!press.mine) return;
  if (!press.on) {
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) <= SLOP) return;
    lift();
  }
  aim(e);
  floor.constant = -press.grab.y;
  if (!ray.ray.intersectPlane(floor, spot)) return;
  const b = app.P[press.id];
  press.by = keepOn(b, fromMap([spot.x - press.grab.x, spot.z - press.grab.z]), app.design.base.map((v) => v / 10));
  const under = landing(app.P, moved(b, press.by));
  carry(press.by, under ? under.H : 0);
  app.shadows();
}

/** Lets go of what is being dragged. keep: false puts it back where it was. */
function letGo(keep) {
  const { id, by } = press;
  press = null;
  app.held = null;
  app.ctl.enabled = true;
  renderer.domElement.style.cursor = '';
  if (keep && by && Math.hypot(...by) >= 1) change({ do: 'move', id, by });
  else buildDowntownScene();
}

function up(e) {
  if (!press || e.pointerId !== press.pointer) return;
  if (press.on) return letGo(true);
  const { x, y, lots } = press;
  press = null;
  app.ctl.enabled = true;
  preview(null);
  if (lots) return drop(lots, app.tool);
  if (Math.hypot(e.clientX - x, e.clientY - y) > SLOP) return;
  const { id } = hit(e);
  if (app.tool === 'erase') {
    if (id != null && !app.P[id].open) erase(id);
  } else if (!app.joining) select(id);
  else if (neighbors(app.P, app.links, app.sel).includes(id)) change({ do: 'combine', id: app.sel, with: id });
}

export function erase(id) {
  app.sel = null;
  change({ do: 'erase', id });
}

/** With a mouse, the pointer turns into a hand over what can be moved, and a picked block shows where it would land. */
function hover() {
  let last = null;
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons || press) return;
    if (!last)
      requestAnimationFrame(() => {
        if (!press) {
          const { id } = hit(last);
          renderer.domElement.style.cursor = movable(id) ? 'grab' : id != null && app.tool && (dropping() || !app.P[id].open) ? 'pointer' : '';
          if (dropping()) preview(id == null ? null : [id], app.tool);
        }
        last = null;
      });
    last = e;
  });
  renderer.domElement.addEventListener('pointerleave', () => !press && preview(null));
}

export function init() {
  // ahead of the camera's own listeners, which are on the canvas
  stage.addEventListener('pointerdown', down, true);
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', () => {
    if (press && press.on) letGo(false);
    press = null;
    preview(null);
    app.ctl.enabled = true;
  });
  hover();
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (press && press.on) letGo(false);
      else if (app.tool) {
        press = null;
        app.ctl.enabled = true;
        setTool(null);
      } else if (app.joining) join(false);
      else select(null);
    }
    const typing = e.target.closest && e.target.closest('input');
    if ((e.key === 'Delete' || e.key === 'Backspace') && !typing && app.S.view === 'design' && app.sel != null && !app.P[app.sel].open) erase(app.sel);
  });
}

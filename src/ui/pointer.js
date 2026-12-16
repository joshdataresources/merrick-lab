// Tap a mass to read its numbers, or drag it to move only that one. A drag that starts anywhere else turns the view.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { change } from '../changes.js';
import { keepOn, landing, moved, neighbors } from '../layout/edits.js';
import { carry, fromMap } from '../scene/design.js';
import { buildDowntownScene } from '../scene/downtown.js';
import { renderer, stage } from '../scene/renderer.js';
import { join, select } from './info.js';

const SLOP = 6; // px. A press that moves less than this is a tap
const ray = new THREE.Raycaster(),
  floor = new THREE.Plane(new THREE.Vector3(0, 1, 0)),
  spot = new THREE.Vector3();
let press = null; // { x, y, pointer, id, grab, mine, on, by }. grab: the point it was taken hold of. mine: it can be moved. on: it is being dragged

function aim(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 }, app.cam);
}

/** What is under the pointer: { id, point }. A house that stays has no id. */
function hit(e) {
  aim(e);
  const h = app.town.visible && ray.intersectObjects(app.pick)[0],
    id = h ? h.object.userData.own[h.faceIndex] : -1;
  return { id: id === -1 ? null : id, point: h && h.point };
}

const movable = (id) => app.S.view === 'design' && !app.joining && id != null && !app.P[id].open;

function down(e) {
  // a second finger zooms, so what the first one holds goes back
  if (press && press.on) drop(false);
  press = null;
  app.ctl.enabled = true;
  if (!e.isPrimary || e.button || e.target !== renderer.domElement) return;
  const h = hit(e);
  press = { x: e.clientX, y: e.clientY, pointer: e.pointerId, id: h.id, grab: h.point, mine: movable(h.id) };
  // the view holds still while a mass is held
  app.ctl.enabled = !press.mine;
}

function lift() {
  press.on = true;
  app.held = press.id;
  if (app.sel !== press.id) select(press.id);
  buildDowntownScene();
  renderer.domElement.style.cursor = 'grabbing';
}

function move(e) {
  if (!press || !press.mine || e.pointerId !== press.pointer) return;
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
function drop(keep) {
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
  if (press.on) return drop(true);
  const { x, y } = press;
  press = null;
  app.ctl.enabled = true;
  if (Math.hypot(e.clientX - x, e.clientY - y) > SLOP) return;
  let { id } = hit(e);
  // an open lot can't be picked while the lots are not shown
  if (id != null && app.S.view === 'design' && app.P[id].open && !app.S.lots) id = null;
  if (!app.joining) select(id);
  else if (neighbors(app.P, app.design.links, app.sel).includes(id)) change({ do: 'combine', id: app.sel, with: id });
}

/** With a mouse, the pointer turns into a hand over what can be moved. */
function hover() {
  let last = null;
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons || press) return;
    if (!last) requestAnimationFrame(() => {
      if (!press) renderer.domElement.style.cursor = movable(hit(last).id) ? 'grab' : '';
      last = null;
    });
    last = e;
  });
}

export function init() {
  // ahead of the camera's own listeners, which are on the canvas
  stage.addEventListener('pointerdown', down, true);
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', () => {
    if (press && press.on) drop(false);
    press = null;
    app.ctl.enabled = true;
  });
  hover();
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (press && press.on) drop(false);
    else if (app.joining) join(false);
    else select(null);
  });
}

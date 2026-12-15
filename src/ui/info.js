// Tap a downtown building to read its numbers.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { drawSelection } from '../scene/downtown.js';
import { renderer } from '../scene/renderer.js';

const fmt = (n) => Math.round(n).toLocaleString('en-US');
const floors = (n) => `${n} ${n === 1 ? 'floor' : 'floors'}`;

export function info() {
  const el = document.getElementById('info');
  el.hidden = app.sel == null;
  if (el.hidden) return;
  const b = app.B[app.sel],
    l = b.lot,
    row = (t, d) => `<dt>${t}</dt><dd>${d}</dd>`,
    where = l.street === 'Merrick Ave' ? 'On Merrick Ave' : l.street === 'station drive' ? 'On the station drive' : 'On a side street';
  el.innerHTML = `<div class="ihead"><h2>${where}</h2><button id="infoX" aria-label="Close">×</button></div><dl>
    ${row('Walk to the station', `${fmt(l.min)} min, Ring ${l.ring}`)}
    ${row('Lot', `${fmt(l.sf)} sq ft`)}
    ${row('Today', `${l.n === 1 ? '1 building' : l.n + ' buildings'}, ${fmt(l.was)} ft`)}
    ${row('Hub massing', `${floors(b.floors)}, ${fmt(b.H)} ft`)}
    ${b.ptsFloors ? row('From points', floors(b.ptsFloors)) : ''}</dl>`;
  document.getElementById('infoX').onclick = () => select(null);
}

export function select(id) {
  app.sel = id;
  drawSelection();
  info();
}

export function init() {
  const c = renderer.domElement,
    ray = new THREE.Raycaster();
  let down = null;
  c.addEventListener('pointerdown', (e) => (down = e.isPrimary ? [e.clientX, e.clientY] : null));
  c.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const r = c.getBoundingClientRect();
    ray.setFromCamera({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 }, app.cam);
    const hit = ray.intersectObjects(app.pick)[0];
    select(hit ? hit.object.userData.own[hit.faceIndex] : null);
  });
  addEventListener('keydown', (e) => e.key === 'Escape' && select(null));
}

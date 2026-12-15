// Tap a downtown building to read its numbers.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { drawSelection } from '../scene/downtown.js';
import { renderer } from '../scene/renderer.js';

const fmt = (n) => Math.round(n).toLocaleString('en-US');
const floors = (n) => `${n} ${n === 1 ? 'floor' : 'floors'}`;

const row = (t, d) => `<dt>${t}</dt><dd>${d}</dd>`;

function designInfo(el, b) {
  const rule = {
    fits: 'Fits under the cap',
    points: `Needs ${b.needs} points ${b.needs === 1 ? 'floor' : 'floors'}`,
    over: `${fmt(b.H - b.limit) || 'Under 1'} ft above the limit`,
  }[b.verdict];
  el.innerHTML = `<div class="ihead"><h2>${b.name}</h2><button id="infoX" aria-label="Close">×</button></div><dl>
    ${row('Walk to the station', `${b.min.toFixed(1)} min, Ring ${b.ring}`)}
    ${row('Height', `${fmt(b.H)} ft, ${b.deck ? b.floors + ' levels' : floors(b.floors)}`)}
    ${row('Cap', `${fmt(b.cap)} ft, ${fmt(b.limit)} ft with points`)}
    ${row('Height rule', rule)}
    ${b.stalls ? row('Parking spaces', fmt(b.stalls)) : ''}
    ${b.transect ? row('Transect zone', b.transect) : ''}</dl>`;
  document.getElementById('infoX').onclick = () => select(null);
}

export function info() {
  const el = document.getElementById('info');
  el.hidden = app.sel == null;
  if (el.hidden) return;
  if (app.S.view === 'design') return designInfo(el, app.P[app.sel]);
  const b = app.B[app.sel],
    l = b.lot,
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

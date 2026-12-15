// Tap a downtown building to read its numbers.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { change } from '../changes.js';
import { neighbors } from '../layout/edits.js';
import { polyArea } from '../layout/clip.js';
import { drawSelection } from '../scene/downtown.js';
import { renderer } from '../scene/renderer.js';

const fmt = (n) => Math.round(n).toLocaleString('en-US');
const floors = (n) => `${n} ${n === 1 ? 'floor' : 'floors'}`;

const row = (t, d) => `<dt>${t}</dt><dd>${d}</dd>`;

const size = (b) => b.foot.reduce((a, p) => a + polyArea(p), 0);
const spaces = (n) => (n == null ? 'not counted in the model' : `${fmt(n)} spaces`);

function designInfo(el, b) {
  const was = app.plan[b.id],
    parking = b.deck || b.lot,
    near = neighbors(app.P, app.design.links, b.id),
    held = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : '';
  el.innerHTML = `<div class="ihead"><h2>${b.name}</h2><button id="infoX" aria-label="Close">×</button></div>
    ${
      parking
        ? ''
        : `<div class="row"><span>Floors</span><span class="step"><button id="less" aria-label="Remove a floor" ${b.floors < 2 ? 'disabled' : ''}>−</button><output id="floors">${b.floors}</output><button id="more" aria-label="Add a floor">+</button></span></div>`
    }<dl>
    ${b.lot ? row('Size', `${fmt(size(b))} sq ft`) : row('Height', `${fmt(b.H)} ft${b.deck ? `, ${b.floors} levels` : ''}`)}
    ${b.changed && !b.converted && !b.combined ? row('As drawn', `${fmt(was.H)} ft, ${floors(was.floors)}`) : ''}
    ${parking ? row('Parking', spaces(b.stalls)) : ''}
    ${b.lost === undefined ? '' : row('Parking removed', spaces(b.lost))}
    ${row('Walk to the station', `${fmt(b.min)} min`)}
    ${b.transect ? row('Transect zone', b.transect) : ''}
    ${row('Original lots', b.on.length)}</dl>
    ${
      parking
        ? '<button class="btn" id="convert">Convert to a building</button>'
        : app.joining
          ? `<p class="note">Tap a building or parking outlined in orange. The new building gets ${floors(b.floors)}.</p><button class="btn" id="join">Cancel</button>`
          : near.length
            ? '<button class="btn" id="join">Combine with a neighbor</button>'
            : ''
    }`;
  const on = (id, fn) => {
    const x = document.getElementById(id);
    if (x) x.onclick = fn;
  };
  on('infoX', () => select(null));
  on('less', () => change({ do: 'remove', id: b.id }));
  on('more', () => change({ do: 'add', id: b.id }));
  on('convert', () => change({ do: 'convert', id: b.id }));
  on('join', () => join(!app.joining));
  // the card is drawn again after each change, so put the keyboard back where it was
  const back = held && (document.getElementById(held) || document.getElementById('more'));
  if (back) (back.disabled ? document.getElementById('more') : back).focus({ preventScroll: true });
}

/** Waiting for a tap on the neighbor to combine with. */
function join(on) {
  app.joining = on;
  drawSelection();
  info();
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
    ${row('Walk to the station', `${fmt(l.min)} min`)}
    ${row('Lot', `${fmt(l.sf)} sq ft`)}
    ${row('Today', `${l.n === 1 ? '1 building' : l.n + ' buildings'}, ${fmt(l.was)} ft`)}
    ${row('Hub massing', `${floors(b.floors)}, ${fmt(b.H)} ft`)}
    ${b.ptsFloors ? row('From points', floors(b.ptsFloors)) : ''}</dl>`;
  document.getElementById('infoX').onclick = () => select(null);
}

export function select(id) {
  app.joining = false;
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
    const hit = app.town.visible && ray.intersectObjects(app.pick)[0];
    const id = hit ? hit.object.userData.own[hit.faceIndex] : null;
    if (!app.joining) select(id);
    else if (neighbors(app.P, app.design.links, app.sel).includes(id)) change({ do: 'combine', id: app.sel, with: id });
  });
  addEventListener('keydown', (e) => e.key === 'Escape' && (app.joining ? join(false) : select(null)));
}

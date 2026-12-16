// Tap a downtown building to read its numbers.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { change } from '../changes.js';
import { fits, homesIn, neighbors, parkingArea, ruleOf } from '../layout/edits.js';
import { polyArea } from '../layout/clip.js';
import { DECK_LEVELS, ZONES } from '../rules/zones.js';
import { drawSelection } from '../scene/downtown.js';
import { renderer } from '../scene/renderer.js';

const fmt = (n) => Math.round(n).toLocaleString('en-US');
const floors = (n) => `${n} ${n === 1 ? 'floor' : 'floors'}`;

const row = (t, d) => `<dt>${t}</dt><dd>${d}</dd>`;

const size = (b) => `${fmt(b.foot.reduce((a, p) => a + polyArea(p), 0))} sq ft`;
const spaces = (n) => (n == null ? 'not counted in the model' : `${fmt(n)} spaces`);
const buildings = (n) => (n ? `${n} ${n === 1 ? 'building' : 'buildings'}` : 'Nothing');
const levels = (n) => `${n} ${n === 1 ? 'level' : 'levels'}`;
const tallness = (b) => (b.lot ? 'Surface parking' : `${fmt(b.H)} ft`);
const button = (id, label) => `<button class="btn" id="${id}">${label}</button>`;

/** Its zone in the regulating plan, and how tall the plan wants it there. */
const zone = (b) => {
  const r = ruleOf(b);
  return `${row('Zone in the plan', ZONES[b.zone].name)}
    ${row('The plan asks for', r ? `${r.floors[0]} to ${r.floors[1]} floors` : b.zone === 'deck' ? levels(DECK_LEVELS) : 'Not set')}`;
};

/** An original lot with no new building: what is there, and what can go on it. */
const openInfo = (b) => `<dl>
    ${row('Size', size(b))}
    ${row('On it now', buildings(b.houses.length))}
    ${row('Walk to the station', `${fmt(b.min)} min`)}
    ${zone(b)}</dl>
    <div class="btns">${button('putB', 'Add a building')}${button('putD', 'Add a deck')}</div>`;

/** The stack from the top down: how many floors of each use, with a button each way, and its color when the model shows uses. */
const USES = [
  ['homes', 'Homes', 'floor of homes'],
  ['parking', 'Parking', 'parking level'],
  ['shops', 'Shops', 'floor of shops'],
];
const COLOR = { homes: 'g0', parking: 'deck', shops: 'shops' };
const mix = (b) =>
  `<div class="mix">${USES.map(([use, label, one]) => {
    const n = { homes: homesIn(b), parking: b.park, shops: b.shops }[use],
      // the last floor of a building stays. The last parking level can go, down to surface parking
      last = n < 1 || (b.floors < 2 && use !== 'parking');
    return `<div class="row"><span>${app.S.color === 'use' ? `<i style="background:var(--${use === 'homes' && b.changed ? 'g1' : COLOR[use]})"></i>` : ''}${label}</span><span class="step"><button id="less-${use}" aria-label="Remove a ${one}" ${last ? 'disabled' : ''}>−</button><output id="n-${use}">${n}</output><button id="more-${use}" aria-label="Add a ${one}">+</button></span></div>`;
  }).join('')}</div>`;

function builtInfo(b) {
  const was = app.plan[b.id],
    parking = b.deck || b.lot,
    many = parking ? levels : floors,
    own = b.ids.every((i) => app.plan[i].open),
    near = neighbors(app.P, app.design.links, b.id).length;
  return `${mix(b)}<dl>
    ${row('Height', b.lot ? tallness(b) : `${tallness(b)}, ${many(b.floors)}`)}
    ${b.changed && !b.converted && !b.combined && !b.made ? row('As drawn', was.lot ? tallness(was) : `${fmt(was.H)} ft, ${(was.deck ? levels : floors)(was.floors)}`) : ''}
    ${zone(b)}
    ${b.park || b.lot ? row('Parking area', `${fmt(parkingArea(b))} sq ft`) : ''}
    ${b.stalls ? row('Parking', spaces(b.stalls)) : ''}
    ${b.lost === undefined ? '' : row('Parking removed', spaces(b.lost))}
    ${b.houses && b.houses.length ? row('Buildings removed', b.houses.length) : ''}
    ${row('Walk to the station', `${fmt(b.min)} min`)}
    ${row('Original lots', b.on.length)}</dl>
    ${
      app.joining
        ? `<p class="note">Tap a neighbor outlined in orange. ${b.lot ? 'The bigger parking lot stays flat' : `The ${parking ? 'bigger deck' : 'new building'} gets ${many(b.floors)}`}.</p>${button('join', 'Cancel')}`
        : `<div class="btns">${fits(b) ? '' : button('match', `Fit to ${ZONES[b.zone].floors ? b.zone : b.transect}`)}${parking ? button('putB', 'Replace with a building') : button('putD', 'Replace with a deck')}${near ? button('join', 'Combine with a neighbor') : ''}${own ? button('clear', b.ids.length > 1 ? 'Clear the lots' : 'Clear the lot') : ''}</div>`
    }`;
}

function designInfo(el, b) {
  const held = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : '';
  el.innerHTML = `<div class="ihead"><h2>${b.name}</h2><button id="infoX" aria-label="Close">×</button></div>${b.open ? openInfo(b) : builtInfo(b)}`;
  const on = (id, fn) => {
    const x = document.getElementById(id);
    if (x) x.onclick = fn;
  };
  on('infoX', () => select(null));
  for (const [use] of USES) {
    on(`less-${use}`, () => change({ do: 'less', id: b.id, use }));
    on(`more-${use}`, () => change({ do: 'more', id: b.id, use }));
  }
  on('putB', () => change({ do: 'put', id: b.id, as: 'building' }));
  on('putD', () => change({ do: 'put', id: b.id, as: 'deck' }));
  on('match', () => change({ do: 'match', id: b.id }));
  on('clear', () => change({ do: 'clear', id: b.id }));
  on('join', () => join(!app.joining));
  // the card is drawn again after each change, so put the keyboard back where it was
  const back = held && (document.getElementById(held) || document.getElementById('more-homes') || document.getElementById('putB'));
  if (back) (back.disabled ? document.getElementById(held.replace('less', 'more')) : back).focus({ preventScroll: true });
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
    let id = hit ? hit.object.userData.own[hit.faceIndex] : null;
    // a house that stays, or one on an open lot while the lots are not shown
    if (id === -1 || (id != null && app.S.view === 'design' && app.P[id].open && !app.S.lots)) id = null;
    if (!app.joining) select(id);
    else if (neighbors(app.P, app.design.links, app.sel).includes(id)) change({ do: 'combine', id: app.sel, with: id });
  });
  addEventListener('keydown', (e) => e.key === 'Escape' && (app.joining ? join(false) : select(null)));
}

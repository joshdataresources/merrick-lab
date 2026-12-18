// The card with the numbers of the building or parking that is picked, and what can be done to it.
import { app } from '../app.js';
import { change } from '../changes.js';
import { fits, groundOf, MOST_FLOORS, neighbors, parkingArea, ruleOf, spacesIn, spread } from '../layout/edits.js';
import { polyArea } from '../layout/clip.js';
import { DECK_LEVELS, ZONES } from '../rules/zones.js';
import { drawSelection } from '../scene/downtown.js';
import { setCount } from './handles.js';
import { spacesText } from './spaces.js';

const fmt = (n) => Math.round(n).toLocaleString('en-US');
const floors = (n) => `${n} ${n === 1 ? 'floor' : 'floors'}`;

const row = (t, d) => `<dt>${t}</dt><dd>${d}</dd>`;

const size = (b) => `${fmt(groundOf(b).reduce((a, p) => a + polyArea(p), 0))} sq ft`;
const spaces = (s) => spacesText([s]).replace('about', 'About');
const buildings = (n) => (n ? `${n} ${n === 1 ? 'building' : 'buildings'}` : 'No buildings');
const levels = (n) => `${n} ${n === 1 ? 'level' : 'levels'}`;
const tallness = (b) => (b.lot ? 'Surface parking' : `${fmt(b.H)} ft`);
const button = (id, label) => `<button class="btn" id="${id}">${label}</button>`;

/** The zone it stands in on the regulating plan, and how tall the plan wants it there. */
const zone = (b) => {
  if (!b.zone) return row('Zone in the plan', 'Not on a lot');
  const r = ruleOf(b),
    asks = b.zone === 'deck' && !r ? levels(DECK_LEVELS) : r ? `${r.floors[0]} to ${r.floors[1]} floors` : 'Not set';
  return row('Zone in the plan', ZONES[b.zone].name) + (b.deck || b.lot ? (b.zone === 'deck' ? row('The plan asks for', levels(DECK_LEVELS)) : '') : row('The plan asks for', asks));
};

/** An original lot with no new building: what is there, and what can go on it. */
const openInfo = (b) => `<dl>
    ${row('Size', size(b))}
    ${row('On it now', buildings(b.houses.length))}
    ${row('Walk to the station', `${fmt(b.min)} min`)}
    ${zone(b)}</dl>
    <div class="btns">${button('putB', 'Add a building')}${button('putD', 'Add parking')}</div>`;

/** Building or parking, and how many floors or levels. */
const shape = (b, parking) => `<div class="seg" role="group" aria-label="Type">
      <button id="putB" aria-pressed="${!parking}">Building</button><button id="putD" aria-pressed="${parking}">Parking</button>
    </div>
    <div class="row"><span>${parking ? 'Levels' : 'Floors'}</span><span class="step"><button id="less" aria-label="Remove a ${parking ? 'level' : 'floor'}" ${b.lot || (!parking && b.floors < 2) ? 'disabled' : ''}>−</button><input type="number" inputmode="numeric" id="count" min="${parking ? 0 : 1}" max="${MOST_FLOORS}" step="1" value="${b.floors}" aria-label="${parking ? 'Levels' : 'Floors'}" /><button id="more" aria-label="Add a ${parking ? 'level' : 'floor'}">+</button></span></div>`;

function builtInfo(b) {
  const was = app.plan[b.slot ?? b.id],
    parking = !!(b.deck || b.lot),
    many = parking ? levels : floors,
    near = neighbors(app.P, app.links, b.id).length;
  return `${shape(b, parking)}<dl>
    ${row('Covers', size(b))}
    ${row('Width and depth', `${spread(groundOf(b)).map(fmt).join(' by ')} ft`)}
    ${row('Height', b.lot ? tallness(b) : `${tallness(b)}, ${many(b.floors)}`)}
    ${b.floors !== was.floors && !b.converted && !b.combined && !b.made ? row('As drawn', was.lot ? tallness(was) : `${fmt(was.H)} ft, ${(was.deck ? levels : floors)(was.floors)}`) : ''}
    ${b.up ? row('Stands on', app.P[b.under].name) + row('Its roof is at', `${fmt(b.up + b.H)} ft`) : ''}
    ${b.at ? row('Moved', `${fmt(Math.hypot(...b.at))} ft`) : ''}
    ${zone(b)}
    ${parking ? row('Parking', spaces(spacesIn(b, app.perSpace))) + row('Parking area', `${fmt(parkingArea(b))} sq ft`) : ''}
    ${b.lost === undefined ? '' : row('Parking removed', spaces(b.lost))}
    ${b.houses && b.houses.length && !b.at ? row('Buildings removed', b.houses.length) : ''}
    ${b.min === undefined ? '' : row('Walk to the station', `${fmt(b.min)} min`)}
    ${row('Original lots', b.on.length)}</dl>
    ${
      app.joining
        ? `<p class="note">Tap a neighbor outlined in orange. ${b.lot ? 'The bigger parking lot stays flat' : `The ${parking ? 'bigger deck' : 'new building'} gets ${many(b.floors)}`}.</p>${button('join', 'Cancel')}`
        : `<div class="btns">${fits(b) ? '' : button('match', `Fit to ${ZONES[b.zone].floors ? b.zone : b.transect}`)}${near ? button('join', 'Combine with a neighbor') : ''}${b.at ? button('back', 'Put it back') : ''}${button('erase', 'Erase')}</div>`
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
  for (const what of ['less', 'more', 'match', 'back', 'erase']) on(what, () => change({ do: what, id: b.id }));
  const count = document.getElementById('count');
  if (count) {
    count.onchange = () => setCount(b.id, count.value) || (count.value = b.floors);
    count.onfocus = () => count.select();
  }
  // pressing the type it already is changes nothing
  on('putB', () => (b.open || b.deck || b.lot) && change({ do: 'put', id: b.id, as: 'building' }));
  on('putD', () => !b.deck && !b.lot && change({ do: 'put', id: b.id, as: 'deck' }));
  on('join', () => join(!app.joining));
  // the card is drawn again after each change, so put the keyboard back where it was
  const back = held && (document.getElementById(held) || document.getElementById('more') || document.getElementById('putB'));
  if (back) (back.disabled ? document.getElementById('more') : back).focus({ preventScroll: true });
}

/** Waiting for a tap on the neighbor to combine with. */
export function join(on) {
  app.joining = on;
  drawSelection();
  info();
  settle();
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

/** Puts what floats over the model in its place now, so a handle that just went away can't catch the next tap. */
const settle = () => app.frames.forEach((f) => f());

export function select(id) {
  app.joining = false;
  app.sel = id;
  drawSelection();
  info();
}

// The card with the numbers of the building, parking or lot that is picked, and what can be done to it.
import { app, onDesign } from '../app.js';
import { change, tryOut } from '../changes.js';
import { floorsAllowed, neighbors } from '../layout/board.js';
import { groundOf, MOST_FLOORS, parkingArea, spacesIn } from '../layout/edits.js';
import { polyArea } from '../layout/clip.js';
import { isBox, sizeText } from '../layout/shape.js';
import { ZONES } from '../rules/zones.js';
import { drawSelection } from '../scene/downtown.js';
import { setCount } from './handles.js';
import { spacesText } from './spaces.js';

const fmt = (n) => Math.round(n).toLocaleString('en-US');
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const floors = (n) => count(n, 'floor');
const levels = (n) => count(n, 'level');

const row = (t, d) => `<dt>${t}</dt><dd>${d}</dd>`;
const area = (polys) => polys.reduce((a, p) => a + polyArea(p), 0);
const spaces = (s) => spacesText([s]).replace('about', 'About');
const tallness = (b) => (b.lot ? 'Surface parking' : `${fmt(b.H)} ft`);
const button = (id, label) => `<button class="btn" id="${id}">${label}</button>`;
const seg = (label, list, on) => `<div class="seg" role="group" aria-label="${label}">${list.map(([id, l]) => `<button id="${id}" aria-pressed="${id === on}">${l}</button>`).join('')}</div>`;

/** "6 to 8 floors", or the side that is set. */
export function ruleText(r) {
  if (!r) return 'Not set';
  if (r.most > MOST_FLOORS - 1) return r.least > 1 ? `${floors(r.least)} or more` : 'Not set';
  return r.least === r.most ? floors(r.least) : `${r.least} to ${floors(r.most)}`;
}

/** The zone of the lots under it, which can be changed here too, and what the plan asks for there. */
const zone = (b) =>
  b.zone
    ? `<label class="row"><span>Zone</span><select id="zone">${Object.entries(ZONES).map(([k, z]) => `<option value="${k}" ${k === b.zone ? 'selected' : ''}>${z.name}</option>`).join('')}</select></label>`
    : '';
const asks = (b) => (!b.zone ? row('Zone', 'Not on a lot') : b.zone === 'deck' && !b.rule ? row('The plan asks for', `parking, ${levels(app.rules.deck.start)}`) : b.deck || b.lot ? '' : row('The plan asks for', ruleText(b.rule)));

/** Cutting it by numbers. The tool in the bar does it by hand. */
const parts = (b) => `<div class="row"><span>Cut into equal parts</span><span class="step"><input type="number" inputmode="numeric" id="parts" min="2" max="20" step="1" value="2" aria-label="Equal parts" /><button id="split" class="wide">Cut</button></span></div>${
  b.cells && b.cells.length > 1 && tryOut({ do: 'split', id: b.id, by: 'lots' }) ? button('byLot', 'Cut at the lot lines') : ''
}`;

/** A lot: what is there, and what can go on it. */
function lotInfo(b) {
  const free = area(b.free),
    all = area(b.foot),
    stay = b.stays.length;
  return `${zone(b)}<dl>
    ${row('Size', `${fmt(all)} sq ft`)}
    ${row('Width and depth', sizeText(b.foot))}
    ${b.build && free < 0.98 * all ? row('Open ground', `${fmt(free)} sq ft`) : ''}
    ${row('On it today', b.houses.length || stay ? [b.houses.length && count(b.houses.length, 'house'), stay && count(stay, 'other building')].filter(Boolean).join(', ') : 'No buildings')}
    ${row('Walk to the station', `${fmt(b.min)} min`)}
    ${asks(b)}</dl>
    ${
      app.S.view === 'plan'
        ? ''
        : b.build
          ? `${seg('What a block fills', [['fitLot', 'Whole lot'], ['fitBox', 'Straight box']], app.S.fit === 'box' ? 'fitBox' : 'fitLot')}<div class="btns">${button('putB', 'Add a building')}${button('putD', 'Add parking')}</div>`
          : '<p class="note">Nothing new is built in this zone. Pick another one above to build on this lot.</p>'
    }
    ${parts(b)}${joining(b, 'Merge with a neighbor')}`;
}

/** Merging from the card: press the button, then tap one of the neighbors. */
const joining = (b, label, more = '') =>
  app.joining
    ? `<p class="note">Tap a neighbor outlined in orange.</p>${button('join', 'Cancel')}`
    : `<div class="btns">${neighbors(app.state, b.id).some((i) => app.S.view === 'design' || app.P[i].cell) ? button('join', label) : ''}${more}</div>`;

/** Building or parking, and how many floors or levels. */
const shape = (b, parking) => `${seg('Type', [['putB', 'Building'], ['putD', 'Parking']], parking ? 'putD' : 'putB')}
    <div class="row"><span>${parking ? 'Levels' : 'Floors'}</span><span class="step"><button id="less" aria-label="Remove a ${parking ? 'level' : 'floor'}" ${floorsAllowed(b, b.floors - 1, app.hold) === b.floors ? 'disabled' : ''}>−</button><input type="number" inputmode="numeric" id="count" min="${parking ? 0 : 1}" max="${MOST_FLOORS}" step="1" value="${b.floors}" aria-label="${parking ? 'Levels' : 'Floors'}" /><button id="more" aria-label="Add a ${parking ? 'level' : 'floor'}" ${floorsAllowed(b, b.floors + 1, app.hold) === b.floors ? 'disabled' : ''}>+</button></span></div>`;

function builtInfo(b) {
  const was = app.plan[b.id],
    parking = !!(b.deck || b.lot),
    many = parking ? levels : floors,
    held = app.hold && !parking && b.rule && (b.floors <= b.rule.least || b.floors >= b.rule.most),
    off = !parking && b.rule && (b.floors < b.rule.least || b.floors > b.rule.most),
    fit = b.box !== undefined ? 'shapeBox' : 'shapeLot';
  return `${shape(b, parking)}
    ${held ? `<p class="note">${off ? `This zone is ${ruleText(b.rule)}, so it only goes that way.` : `This zone stops here.`} The rule can be changed or let go in the Plan view.</p>` : ''}
    ${zone(b)}<dl>
    ${row('Covers', `${fmt(area(groundOf(b)))} sq ft`)}
    ${row('Width and depth', sizeText(groundOf(b)))}
    ${row('Height', b.lot ? tallness(b) : `${tallness(b)}, ${many(b.floors)}`)}
    ${was && b.floors !== was.floors && !b.converted && !b.combined && !b.part ? row('As drawn', was.lot ? tallness(was) : `${fmt(was.H)} ft, ${(was.deck ? levels : floors)(was.floors)}`) : ''}
    ${b.up ? row('Stands on', app.P[b.under].name) + row('Its roof is at', `${fmt(b.up + b.H)} ft`) : ''}
    ${b.at && Math.hypot(...b.at) >= 1 ? row('Moved', `${fmt(Math.hypot(...b.at))} ft`) : ''}
    ${asks(b)}
    ${parking ? row('Parking', spaces(spacesIn(b, app.perSpace))) + row('Parking area', `${fmt(parkingArea(b))} sq ft`) : ''}
    ${b.lost === undefined ? '' : row('Parking removed', spaces(b.lost))}
    ${b.min === undefined ? '' : row('Walk to the station', `${fmt(b.min)} min`)}
    ${row('Lots', b.on.length)}</dl>
    ${!b.up && b.cells.length && (b.box !== undefined || !isBox(groundOf(b))) ? seg('Shape', [['shapeLot', 'Whole lot'], ['shapeBox', 'Straight box']], b.made ? fit : '') : ''}
    ${parts(b)}
    ${joining(b, 'Merge with a neighbor', `${off ? button('match', `Fit to ${ruleText(b.rule)}`) : ''}${b.at && Math.hypot(...b.at) >= 1 ? button('back', 'Put it back') : ''}${button('erase', 'Erase')}`)}`;
}

function designInfo(el, b) {
  const held = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : '';
  el.innerHTML = `<div class="ihead"><h2>${b.name}</h2><button id="infoX" aria-label="Close">×</button></div>${b.cell ? lotInfo(b) : builtInfo(b)}`;
  const $ = (id) => document.getElementById(id),
    on = (id, fn) => $(id) && ($(id).onclick = fn);
  on('infoX', () => select(null));
  for (const what of ['less', 'more', 'match', 'back', 'erase']) on(what, () => change({ do: what, id: b.id }));
  if ($('count')) {
    $('count').onchange = () => setCount(b.id, $('count').value) || ($('count').value = b.floors);
    $('count').onfocus = () => $('count').select();
  }
  if ($('zone')) $('zone').onchange = () => change({ do: 'zone', ids: b.cell ? [b.id] : b.cells, to: $('zone').value });
  // pressing the type it already is changes nothing
  const put = (as) => change({ do: 'put', id: b.id, as, fit: app.S.fit }, { pick: true });
  on('putB', () => (b.cell || b.deck || b.lot) && put('building'));
  on('putD', () => !b.deck && !b.lot && put('deck'));
  for (const [id, fit] of [['fitLot', 'lot'], ['fitBox', 'box']]) on(id, () => ((app.S.fit = fit), info()));
  on('shapeLot', () => change({ do: 'shape', id: b.id, fit: 'lot' }));
  on('shapeBox', () => change({ do: 'shape', id: b.id, fit: 'box' }));
  const cut = (o) => {
    const done = change(o);
    if ($('parts') && !done) $('parts').setAttribute('aria-invalid', 'true');
  };
  on('split', () => cut({ do: 'split', id: b.id, n: Math.round(+$('parts').value) || 0 }));
  on('byLot', () => cut({ do: 'split', id: b.id, by: 'lots' }));
  on('join', () => join(!app.joining));
  // the card is drawn again after each change, so put the keyboard back where it was
  const back = held && ($(held) || $('more') || $('putB'));
  if (back) (back.disabled ? $('infoX') : back).focus({ preventScroll: true });
}

/** Waiting for a tap on the neighbor to merge with. */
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
  if (onDesign()) return designInfo(el, app.P[app.sel]);
  const b = app.B[app.sel],
    l = b.lot,
    where = l.street === 'Merrick Ave' ? 'On Merrick Ave' : l.street === 'station drive' ? 'On the station drive' : 'On a side street';
  el.innerHTML = `<div class="ihead"><h2>${where}</h2><button id="infoX" aria-label="Close">×</button></div><dl>
    ${row('Walk to the station', `${fmt(l.min)} min`)}
    ${row('Lot', `${fmt(l.sf)} sq ft`)}
    ${row('Today', `${count(l.n, 'building')}, ${fmt(l.was)} ft`)}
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

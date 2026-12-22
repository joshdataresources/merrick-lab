// The card: the lot that is picked, its zone and the block on it, as one thing, and what can be done to them.
import { app, onBoard } from '../app.js';
import { hint, setLayer } from './blocks.js';
import { draw as drawDetail, enter } from './detail.js';
import { help, row as labeled } from './tip.js';
import { change, tryOut, would } from '../changes.js';
import { floorsAllowed, neighbors, standing } from '../layout/board.js';
import { groundOf, LEAST, MOST_FLOORS, parkingArea, spacesIn } from '../layout/edits.js';
import { polyArea } from '../layout/clip.js';
import { isPark } from '../layout/garden.js';
import { floorsOf } from '../layout/form.js';
import { isBox, sizeText } from '../layout/shape.js';
import { styleOf, STYLES } from '../look/facade.js';
import { ZONES } from '../rules/zones.js';
import { placeOf } from '../layout/board.js';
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

/** The zone, which can be changed here too, other than one that stays. */
const zone = (z, n = 1) =>
  ZONES[z].fixed
    ? `<dl>${row(n > 1 ? `Zone of its ${n} lots` : 'Zone', ZONES[z].name)}</dl>`
    : `<label class="row"><span>${n > 1 ? `Zone of its ${n} lots` : 'Zone'}</span><select id="zone">${Object.entries(ZONES)
        .filter(([, v]) => !v.fixed)
        .map(([k, v]) => `<option value="${k}" ${k === z ? 'selected' : ''}>${v.name}</option>`)
        .join('')}</select></label>`;
const asks = (z, r, parking) => (z === 'deck' ? row('The plan asks for', `parking, ${levels(app.rules.deck.start)}`) : parking ? '' : row('The plan asks for', ruleText(r)));

/** Cutting it by numbers, either way. The tool in the bar does it by hand. what: 'building', 'parking' or 'lot'. */
const parts = (b, what) => `<div class="row"><span>Cut the ${what === 'lot' ? 'lot' : 'block'} into${help(`Cuts it into parts of the same size, side by side or one behind the other. The Cut tool in the bar does it by hand.`, 'equal parts')}</span><span class="step"><input type="number" inputmode="numeric" id="parts" min="2" max="20" step="1" value="2" aria-label="Equal parts" />${[['split', 'Cut across the longer way', '<path d="M4 6h16v12H4zM12 3v18"/>'], ['splitTurn', 'Cut the other way', '<path d="M4 6h16v12H4zM1.500 12h21"/>']].map(([id, l, d]) => `<button id="${id}" aria-label="${l}" data-tip="${l}"><svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg></button>`).join('')}</span></div>${
  b.cells && b.cells.length > 1 && tryOut({ do: 'split', id: b.id, by: 'lots' }) ? button('byLot', 'Cut at the lot lines') : ''
}`;

/** What is on a lot now, in real life. */
const today = (list) => {
  const houses = list.reduce((a, c) => a + c.houses.length, 0),
    others = new Set(list.flatMap((c) => c.stays)).size;
  return row('There today', ([houses && count(houses, 'house'), others && count(others, 'other building')].filter(Boolean).join(', ') || 'No buildings') + (others ? help('It goes when something is built over it, and comes back when that leaves.', 'what is there today') : ''));
};

/** Merging from the card: press the button, then tap one of the neighbors. */
const joining = (b, label, more = '') =>
  app.joining ? `<p class="note">Tap a neighbor outlined in violet.</p>${button('join', 'Done')}` : `<div class="btns">${neighbors(app.state, b.id).some((i) => !!app.P[i].cell === !!b.cell) ? button('join', label) : ''}${more}</div>`;

/** The school fields: nothing is built there, so there is nothing to change on the card. */
const fieldsInfo = (b) => `<dl>${row('Size', `${fmt(area(b.foot))} sq ft`)}${row('Zone', ZONES[b.zone].name)}</dl>
    <p class="note">The ball fields and the playground are protected. Nothing is built on them, moved onto them or cut into them.</p>`;
/** Goes up close to a park, for its trees and its fountain. */
const garden = (b) => (isPark(b, app.parkGone) ? `<div class="btns"><button class="btn main" id="shapePark" data-tip="With or without trees, and with a fountain where you want it.">Design the park</button></div>` : '');
/** The main park: on the board until it is cleared on purpose, and back again. */
function parkInfo(b) {
  if (app.asking === 'park')
    return `<p class="note">Clear the main park? Its ground becomes a lot that you can build on, and the trees and paths go. You can bring it back as it is drawn.</p>
    <div class="btns">${button('parkYes', 'Clear it')}${button('parkNo', 'Keep it')}</div>`;
  return `${garden(b)}<dl>${row('Size', `${fmt(area(b.foot))} sq ft`)}${row('Zone', ZONES[b.zone].name)}</dl>
    <p class="note">The main park is protected. Nothing is built on it, moved onto it or cut into it.</p>
    <div class="btns">${button('parkOff', 'Clear main park')}</div>`;
}
const restore = (b) => (b.main || (app.parkGone && b.cells?.some((i) => app.P[i].main)) ? `<div class="btns">${button('parkOn', 'Restore main park')}</div>` : '');

/** A lot: its zone, its size and what can go on it. */
function lotInfo(b) {
  if (b.kept) return b.main ? parkInfo(b) : fieldsInfo(b);
  const free = area(b.free),
    all = area(b.foot),
    on = standing(app.P, b.id),
    built = on !== b.id ? app.P[on] : null,
    open = b.build && free > LEAST,
    fixed = ZONES[b.zone].fixed;
  return `${zone(b.zone)}${garden(b)}<dl>
    ${row('Size', `${fmt(all)} sq ft`)}
    ${row('Width and depth', sizeText(b.foot))}
    ${b.build && free < 0.98 * all ? row('Open ground', `${fmt(free)} sq ft`) : ''}
    ${built ? row('On it', built.lot ? 'Surface parking' : built.deck ? `Parking, ${levels(built.floors)}` : `Building, ${floors(built.floors)}`) : ''}
    ${today([b])}
    ${row('Walk to the station', `${fmt(b.min)} min`)}
    ${asks(b.zone, b.rule)}</dl>
    ${built ? `<div class="btns">${button('toMass', built.deck || built.lot ? 'Work on the parking' : 'Work on the building')}</div>` : ''}
    ${
      open
        ? `${seg('What a block fills', [['fitLot', 'Whole lot'], ['fitBox', 'Straight box']], app.S.fit === 'box' ? 'fitBox' : 'fitLot')}<div class="btns">${button('putB', 'Add a building')}${button('putD', 'Add parking')}</div>`
        : b.build
          ? ''
          : `<p class="note">${fixed ? `This lot stays ${ZONES[b.zone].short}, with its houses.` : 'Nothing new is built in this zone.'}${help(fixed ? `Give ${ZONES[b.zone].short} floors on the Zones tab to build here.` : 'Pick another zone above to build on this lot. What stands on it goes when something is built over it.', 'building here')}</p>`
    }
    ${app.S.layer === 'lot' ? `${parts(b, 'lot')}${joining(b, 'Merge with a lot beside it')}` : `<div class="btns">${button('toLot', 'Edit the lot')}</div>`}${restore(b)}`;
}

/** The look of a building. The plain looks do not show it. */
const style = (b) =>
  `${labeled('style', 'Style', 'The windows, colors, shops and balconies. A style never changes a height or a footprint.', `<select id="style">${Object.entries(STYLES)
    .map(([k, v]) => `<option value="${k}" ${k === styleOf(b) ? 'selected' : ''}>${v.name}</option>`)
    .join('')}</select>`)}${app.S.colors || app.S.white ? '<p class="note">White buildings and zone colors show no style.</p>' : ''}`;

/** Building or parking, its style, and how many floors or levels. */
const shape = (b, parking) => `${seg('Type', [['putB', 'Building'], ['putD', 'Parking']], parking ? 'putD' : 'putB')}${parking ? '' : style(b)}
    <div class="row"><span>${parking ? 'Levels' : 'Floors'}</span><span class="step"><button id="less" aria-label="Remove a ${parking ? 'level' : 'floor'}" ${floorsAllowed(b, b.floors - 1, app.hold) === b.floors ? 'disabled' : ''}>−</button><input type="number" inputmode="numeric" id="count" min="${parking ? 0 : 1}" max="${MOST_FLOORS}" step="1" value="${b.floors}" aria-label="${parking ? 'Levels' : 'Floors'}" /><button id="more" aria-label="Add a ${parking ? 'level' : 'floor'}" ${floorsAllowed(b, b.floors + 1, app.hold) === b.floors ? 'disabled' : ''}>+</button></span></div>`;

/** A block and the lots under it. */
function builtInfo(b) {
  const was = app.plan[b.id],
    parking = !!(b.deck || b.lot),
    many = parking ? levels : floors,
    held = app.hold && !parking && b.rule && (b.floors <= b.rule.least || b.floors >= b.rule.most),
    off = !parking && b.rule && (b.floors < b.rule.least || b.floors > b.rule.most),
    fit = b.box !== undefined ? 'shapeBox' : 'shapeLot',
    under = b.cells.map((i) => app.P[i]),
    ground = area(groundOf(b)),
    lots = area(under.flatMap((c) => c.foot)),
    away = b.at && Math.hypot(...b.at) >= 1;
  const stepped = !parking && floorsOf(b).some((l) => l.polys !== b.layers[0].polys && Math.abs(area(l.polys) - area(b.layers[0].polys)) > 1);
  return `${shape(b, parking)}
    ${held ? `<p class="note">${off ? `This zone is ${ruleText(b.rule)}, so it only goes that way.` : 'This zone stops here.'}${help('The numbers of the zone can be changed or let go on the Zones tab.', 'the rule')}</p>` : ''}
    ${parking ? '' : `<div class="btns"><button class="btn main" id="shapeFloors" data-tip="Step floors back, push them out, and give them windows and balconies of their own, inside the envelope of the zone.">Shape the floors</button></div>`}
    <dl>
    ${row('Height', b.lot ? tallness(b) : `${tallness(b)}, ${many(b.floors)}`)}
    ${stepped ? row('Floor area', `${fmt(floorsOf(b).reduce((s, l) => s + area(l.polys), 0))} sq ft`) : ''}
    ${Math.abs(ground - lots) > 0.01 * lots ? row('Covers', `${fmt(ground)} sq ft`) : ''}
    ${row('Width and depth', sizeText(groundOf(b)))}
    ${was && b.floors !== was.floors && !b.converted && !b.combined && !b.part ? row('As drawn', was.lot ? tallness(was) : `${fmt(was.H)} ft, ${(was.deck ? levels : floors)(was.floors)}`) : ''}
    ${b.up ? row('Stands on', app.P[b.under].name.replace(/^Parking$/, 'the parking deck')) + row('Its roof is at', `${fmt(b.up + b.H)} ft`) : ''}
    ${away ? row('Moved', `${fmt(Math.hypot(...b.at))} ft`) : ''}
    ${parking ? row('Parking', spaces(spacesIn(b, app.perSpace))) + row('Parking area', `${fmt(parkingArea(b))} sq ft`) : ''}
    ${b.lost === undefined ? '' : row('Parking removed', spaces(b.lost))}</dl>
    ${!b.up && b.cells.length && (b.box !== undefined || !isBox(groundOf(b)) || ground < 0.97 * lots) ? seg('Shape', [['shapeLot', 'Whole lot'], ['shapeBox', 'Straight box']], b.made ? fit : '') : ''}
    ${parts(b, parking ? 'parking' : 'building')}
    ${joining(b, 'Merge with a neighbor', `${off ? button('match', `Fit to ${ruleText(b.rule)}`) : ''}${away && would({ do: 'back', id: b.id }) ? button('back', 'Put it back') : ''}${button('erase', 'Erase')}`)}${
      under.length
        ? `<h2>${under.length > 1 ? `Its ${under.length} lots` : 'Its lot'}</h2>${zone(b.zone, under.length)}<dl>
    ${row('Size', `${fmt(lots)} sq ft`)}
    ${asks(b.zone, b.rule, parking)}
    ${today(under)}
    ${b.min === undefined ? '' : row('Walk to the station', `${fmt(b.min)} min`)}</dl>
    ${app.street ? '' : `<div class="btns">${button('toLot', under.length > 1 ? 'Edit the lots' : 'Edit the lot')}</div>`}`
        : ''
    }${restore(b)}`;
}

/** What it is called on the card. Plain blocks have no name of their own. */
function title(b) {
  if (b.cell) return b.main ? (app.parkGone ? 'Main park, cleared' : 'Main park') : (placeOf(b) ?? `${b.build && !b.stays.length && standing(app.P, b.id) === b.id ? 'Open lot' : 'Lot'}, ${ZONES[b.zone].short}`);
  if (!b.made) return b.name;
  const what = b.deck ? 'Parking deck' : b.lot ? 'Surface parking' : 'Building';
  return b.up ? `${what} on a parking deck` : b.cells.length > 1 ? `${what} on ${b.cells.length} lots` : b.zone && !(b.zone === 'deck' && b.deck) ? `${what}, ${ZONES[b.zone].short}` : what;
}

export function info() {
  if (app.detail) return drawDetail();
  const el = document.getElementById('info'),
    b = onBoard() ? app.P[app.sel] : null;
  el.hidden = !b;
  if (!b) return;
  const held = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : '';
  el.innerHTML = `<div class="ihead"><h2>${title(b)}</h2><button id="infoX" aria-label="Close">×</button></div>${b.cell ? lotInfo(b) : builtInfo(b)}`;
  const $ = (id) => document.getElementById(id),
    on = (id, fn) => $(id) && ($(id).onclick = fn);
  on('infoX', () => select(null));
  for (const what of ['less', 'more', 'match', 'back', 'erase']) on(what, () => change({ do: what, id: b.id }));
  if ($('count')) {
    $('count').onchange = () => setCount(b.id, $('count').value) || ($('count').value = b.floors);
    $('count').onfocus = () => $('count').select();
  }
  if ($('zone')) $('zone').onchange = () => change({ do: 'zone', ids: b.cell ? [b.id] : b.cells, to: $('zone').value });
  if ($('style')) $('style').onchange = () => change({ do: 'style', id: b.id, to: $('style').value });
  // pressing the type it already is changes nothing
  const put = (as) => change({ do: 'put', id: b.id, as, fit: app.S.fit }, { pick: true }) && setLayer('mass');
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
  on('splitTurn', () => cut({ do: 'split', id: b.id, n: Math.round(+$('parts').value) || 0, turn: true }));
  on('toLot', () => setLayer('lot'));
  on('toMass', () => setLayer('mass'));
  for (const what of ['shapeFloors', 'shapePark']) on(what, () => enter(b.id));
  on('byLot', () => cut({ do: 'split', id: b.id, by: 'lots' }));
  on('join', () => join(!app.joining));
  const ask = (what) => {
    app.asking = what;
    info();
    ($('parkNo') || $('parkOff'))?.focus();
  };
  on('parkOff', () => ask('park'));
  on('parkNo', () => ask(null));
  on('parkYes', () => change({ do: 'park', on: false }, { pick: true }));
  on('parkOn', () => change({ do: 'park', on: true }, { pick: true }));
  // the card is drawn again after each change, so put the keyboard back where it was
  const back = held && ($(held) || $('more') || $('putB'));
  // a button that just reached its end hands over to the card, so one more press does nothing
  if (back) (back.disabled ? el : back).focus({ preventScroll: true });
}

/** Waiting for a tap on the neighbor to merge with. */
export function join(on) {
  app.joining = on;
  if (app.tool === 'merge') hint();
  drawSelection();
  info();
  settle();
}

/** Puts what floats over the model in its place now, so a handle that just went away can't catch the next tap. */
const settle = () => app.frames.forEach((f) => f());

/** Picks a block or an open lot. lot: the lot that was tapped. It stays picked when the block on it goes. */
export function select(id, lot = null) {
  app.joining = false;
  app.asking = null;
  app.sel = id;
  app.lot = lot;
  if (app.tool === 'merge') hint();
  drawSelection();
  info();
  settle();
}

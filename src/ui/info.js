// The card on the left, under the tools: what is picked, what is on its lot, and what can be done to it. The menu at the top
// says whether that is a building, parking or a park, and picking another one puts that there instead.
import { app, onBoard } from '../app.js';
import { hint, setLayer } from './blocks.js';
import { fill } from './card.js';
import { draw as drawDetail, enter } from './detail.js';
import { help, row as labeled } from './tip.js';
import { change, stands, tryOut, would } from '../changes.js';
import { placeOf, standing, zoneBefore } from '../layout/board.js';
import { groundOf, LEAST, MOST_FLOORS, parkingArea, spacesIn } from '../layout/edits.js';
import { polyArea } from '../layout/clip.js';
import { isPark } from '../layout/garden.js';
import { HOME } from '../layout/homes.js';
import { PARKS } from '../layout/parks.js';
import { sizeText } from '../layout/shape.js';
import { canDrive, hasGate } from '../layout/gate.js';
import { RAMPS } from '../layout/ramps.js';
import { RAMP } from '../rules/zones.js';
import { addressOn, facing } from '../layout/streets.js';
import { floorsOf } from '../layout/form.js';
import known from '../data/streets.json';
import { mainNow, MAINS, USES } from '../layout/uses.js';
import { airOf, DECK_FACADES, FACADES, facadeOf, frontsOf, PARKING_FRONTS, SLAT, SLAT_GAPS, SLAT_SHOW, SLAT_SHOWS, SLAT_STUFF, SLAT_WIDTHS, SLATS, slatSize, STYLE_GROUPS, styleOf, STYLES, useOf } from '../look/facade.js';
import { garageNow, gateNow, lineNow, parkingLook, rampNow, roomForRamp, roomForSteps, townNow } from '../scene/decks.js';
import { roofNow } from '../scene/props.js';
import { ROOFS } from '../look/roofs.js';
import { ZONES } from '../rules/zones.js';
import { drawSelection } from '../scene/downtown.js';
import { setCount } from './handles.js';
import { allowed, floorsAt, limitsOf } from './limits.js';
import { showTools } from './panel.js';
import { spacesText } from './spaces.js';
import { boxed, useAreas, useBoxes, useCounts } from './uses.js';

const fmt = (n) => Math.round(n).toLocaleString('en-US');
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const floors = (n) => count(n, 'floor');
const levels = (n) => count(n, 'level');

const row = (t, d) => `<dt>${t}</dt><dd>${d}</dd>`;
const area = (polys) => polys.reduce((a, p) => a + polyArea(p), 0);
const spaces = (s) => spacesText([s]).replace('about', 'About');
const button = (id, label, tip = '', main = false) => `<button class="btn${main ? ' main' : ''}" id="${id}"${tip ? ` data-tip="${tip}"` : ''}>${label}</button>`;
const buttons = (...list) => (list.some(Boolean) ? `<div class="btns">${list.join('')}</div>` : '');
/** The part under the line: the facts, and what only comes up now and then. */
const specs = (list, more = '') => `<section><h3>Specifications</h3><dl>${list.filter(Boolean).join('')}</dl>${more}</section>`;

/** "6 to 8 floors", or the side that is set. */
export function ruleText(r) {
  if (!r) return 'Not set';
  if (r.most > MOST_FLOORS - 1) return r.least > 1 ? `${floors(r.least)} or more` : 'Not set';
  return r.least === r.most ? floors(r.least) : `${r.least} to ${floors(r.most)}`;
}

/** The zone, which can be changed here too. */
const zone = (z, n = 1) =>
  `<label class="row"><span>${n > 1 ? `Zone of its ${n} lots` : 'Zone'}</span><select id="zone">${Object.entries(ZONES)
    .map(([k, v]) => `<option value="${k}" ${k === z ? 'selected' : ''}>${v.name}</option>`)
    .join('')}</select></label>`;
const asks = (z, r, parking) => (z === 'deck' ? row('The plan asks for', `parking, ${levels(app.rules.deck.start)}`) : parking ? '' : row('The plan asks for', ruleText(r)));

/** What is on a lot now, in real life. */
const today = (list) => {
  const houses = list.reduce((a, c) => a + c.houses.length, 0),
    others = new Set(list.flatMap((c) => c.stays)).size;
  return row('There today', ([houses && count(houses, 'house'), others && count(others, 'other building')].filter(Boolean).join(', ') || 'No buildings') + (others ? help('It goes when something is built over it, and comes back when that leaves.', 'what is there today') : ''));
};
const walk = (b) => (b.min === undefined ? '' : row('Walk to the station', `${fmt(b.min)} min`));

// ---- What is on the lot: a building, parking or a park

const TYPES = { building: 'Building', home: 'Single family home', deck: 'Parking', park: 'Park' };
/** How many of the houses of today are still on a lot. */
const housesOn = (b) => b.houses.filter((i) => !app.housesGone.has(i)).length;
/** The type of what is picked, or nothing for a lot with none of them on it. */
function kindOf(b) {
  const on = b.cell ? app.P[standing(app.P, b.id)] : b;
  return on.cell ? (isPark(b, app.parkGone) ? (b.kind ?? 'park') : '') : on.deck || on.lot ? 'deck' : on.home ? 'home' : 'building';
}
/** The change that picking another type makes. */
function turnInto(b, as) {
  if (PARKS[as]) return PARKS[kindOf(b)] ? { do: 'garden', id: b.id, kind: as } : { do: 'makePark', ids: b.cell ? [b.id] : b.cells, kind: as, ...(app.S.square && { square: true }) };
  const id = b.cell ? standing(app.P, b.id) : b.id;
  return { do: 'put', id, as, fit: app.S.fit, ...floorsAt(id, as) };
}
const NOT = { building: 'Nothing can be built here in this zone. Give the lot another zone first.', home: 'There is no room for a home here, or the zone has no buildings.', deck: 'No parking can go here in this zone. Give the lot another zone first.', park: 'This can not become a park.', drawn: 'This park keeps the layout from your Blender design.' };
/** The menu for the type. One that this can't become is off, and the explanation says why. */
function type(b) {
  const on = PARKS[kindOf(b)] ? 'park' : kindOf(b),
    off = Object.keys(TYPES).filter((k) => k !== on && !would(turnInto(b, k))),
    houses = b.cell && b.zone === 'T2' ? housesOn(b) : 0;
  return `<h3>Modify object</h3>${labeled('type', 'Type', ['What stands here goes when you pick another one.', ...off.map((k) => NOT[k])].join(' '), `<select id="type">${on ? '' : `<option value="" selected>${houses ? `House${houses > 1 ? 's' : ''} of today` : b.build ? 'Open lot' : 'None'}</option>`}${Object.entries(TYPES).map(([k, l]) => `<option value="${k}" ${k === on ? 'selected' : ''} ${off.includes(k) ? 'disabled' : ''}>${l}</option>`).join('')}</select>`)}`;
}

/** The menu for the kind of a park. A park that is drawn in the design keeps its own. */
function parkType(b) {
  const on = kindOf(b),
    off = Object.keys(PARKS).filter((k) => k !== on && !would(turnInto(b, k)));
  return labeled('parkType', 'Park type', ['Each one has its own paths and planting.', off.length && NOT.drawn].filter(Boolean).join(' '), `<select id="parkType">${Object.entries(PARKS).map(([k, { name }]) => `<option value="${k}" ${k === on ? 'selected' : ''} ${off.includes(k) ? 'disabled' : ''}>${name}</option>`).join('')}</select>`);
}

/** What a block fills. The one that is there now can say neither, when it was stretched or moved. off: a choice that would change nothing. */
const cover = (ids, on, off = []) => `<fieldset class="radios"><legend>Lot coverage</legend>${[['Fill lot', ids[0]], ['Straight box', ids[1]]].map(([l, id]) => `<label${off.includes(id) ? ' class="off"' : ''}><input type="radio" name="cover" id="${id}" data-key="${id}" ${id === on ? 'checked' : ''} ${off.includes(id) ? 'disabled' : ''} />${l}</label>`).join('')}</fieldset>`;

/** The same for what stands on its lots: surface parking on its card, and a building or a deck up close. Nothing for one on a roof. */
export const coverage = (b) => {
  if (b.up || !b.cells.length) return '';
  const fit = b.box !== undefined ? 'shapeBox' : 'shapeLot',
    off = [['shapeLot', 'lot'], ['shapeBox', 'box']].filter(([id, to]) => !(b.made && id === fit) && !would({ do: 'shape', id: b.id, fit: to })).map(([id]) => id);
  return cover(['shapeLot', 'shapeBox'], b.made ? fit : '', off);
};

const menu = (id, list, on) => `<select id="${id}">${Object.entries(list).map(([k, v]) => `<option value="${k}" ${k === on ? 'selected' : ''}>${v.name}</option>`).join('')}</select>`;
/** The styles of buildings in their groups, for a menu. */
export const styleOptions = (on) => STYLE_GROUPS.map(([label, list]) => `<optgroup label="${label}">${list.map((k) => `<option value="${k}" ${k === on ? 'selected' : ''}>${STYLES[k].name}</option>`).join('')}</optgroup>`).join('');
const styleMenu = (id, on) => `<select id="${id}">${styleOptions(on)}</select>`;
/** Whether the board shows plain massing, with no facades. */
const plainLook = () => app.S.colors || app.S.white || app.S.uses;
/** The look of a building. The plain looks do not show it. */
const style = (b) =>
  `${labeled('style', 'Style', 'The walls, windows, shop fronts and balconies. It never changes what the floors are for, a height or a footprint.', styleMenu('style', styleOf(b)))}${app.S.colors || app.S.white ? '<p class="note">White mass and zone color show no style.</p>' : ''}`;
/** What is on its flat roof. */
const roof = (b) => labeled('roof', 'Roof', 'What is on the flat parts of its roof. It never changes a height or a footprint.', menu('roof', ROOFS, roofNow(b)));
/** What a building is for, other than its shops and its parking. */
const main = (b) => {
  const on = mainNow(b);
  return labeled('main', 'Use', 'What the floors are for, other than shops and parking. It never changes how the building looks.', menu('main', { ...(on === 'mixed' && { mixed: { name: 'Mixed' } }), ...Object.fromEntries(MAINS.map((k) => [k, { name: USES[k] }])) }, on));
};
const parked = (b) => floorsOf(b).filter((l) => useOf(b, l) === 'parking');
const NOTE = '<p class="note">White mass and the colors of zones and floor uses show no facade.</p>';
/** A menu of facades. on: the one there is now. It has the earlier look of matching parking only while that is what is there. */
const facades = (id, list, on) => menu(id, { ...(on === 'mixed' && { mixed: { name: 'Mixed' } }), ...(on === 'windows' && { windows: FACADES.windows }), ...Object.fromEntries(list.map((k) => [k, FACADES[k]])) }, on);
/** The slats of some parking: which way they run, what they are made of, how wide they are and how far apart. always: they have all of that from the start, and no usual one. facade: they go up over every floor, so a part of each can show between them. */
function slats(b, always, facade = always) {
  const size = slatSize(b, always),
    inches = (id, list, on) => menu(id, { ...(!always && { usual: { name: 'Usual' } }), ...Object.fromEntries(list.map((n) => [`w${n}`, { name: `${n} in` }])) }, on === undefined ? 'usual' : `w${on}`);
  return `${labeled('slats', 'Slats', always ? 'Which way the slats run.' : 'What fills the openings. All of them hide the cars and let air through.', menu('slats', SLATS, b.slats ?? SLAT))}
    ${labeled('slatOf', 'Material', 'What the slats are made of.', menu('slatOf', { ...(!always && { usual: { name: 'Usual' } }), ...SLAT_STUFF }, b.slatOf ?? (always ? 'wood' : 'usual')))}
    ${labeled('slatWide', 'Slat width', always ? 'How wide each slat is.' : 'How wide each slat is. The usual ones are folded, so nobody sees through.', inches('slatWide', SLAT_WIDTHS, size?.wide))}
    ${labeled('slatGap', 'Spacing', 'The gap between two slats. Wide gaps let in more air and show more of the cars.', inches('slatGap', SLAT_GAPS, size?.gap))}
    ${facade ? labeled('slatShow', 'Show floors', 'How much of each floor shows between the slats. With None they cover all floors in one piece.', menu('slatShow', Object.fromEntries(SLAT_SHOWS.map((n) => [`f${n}`, { name: n ? `${n} ft` : 'None' }])), `f${b.slatShow ?? 0}`)) : ''}`;
}
/** What a real one would need. The earlier look of matching parking has openings the size of windows, which can be too little for air. */
function air(b, all) {
  const open = all.map((l) => {
      const { kind, style, size } = parkingLook(b, l);
      return airOf(kind, l.y1 - l.y0, STYLES[style], size);
    }),
    low = Math.min(...open);
  if (low >= 0.2) return '';
  const what = open.every((v) => v < 0.2) ? 'each parking level' : `Parking F${open.indexOf(low) + 1}`;
  return `<p class="note">Only about ${Math.round(low * 100)}% of ${what} is open to the air. A real one would need fans.</p>`;
}
/** What a deck has around its levels. A paved lot has nothing there. */
function facade(b) {
  const own = facadeOf(b),
    { kind } = parkingLook(b, b.layers[0]);
  return `${labeled('facade', 'Facade', 'What goes around the levels. It hides the cars and lets air through. Match neighbors takes the walls of the closest building on the block. It never changes a height or a footprint.', facades('facade', DECK_FACADES, own === 'neighbors' && !b.slats ? 'windows' : own))}
    ${kind === 'match' || kind === 'slats' ? slats(b, kind === 'slats') : ''}
    ${own === 'neighbors' && kind === 'brick' ? '<p class="note">No building stands on this block, so this is brick.</p>' : ''}${air(b, b.layers)}${plainLook() ? NOTE : ''}`;
}
const TIP_PARK = 'What goes around the parking in this building. Match building goes on with its walls as columns and beams, with slats in the openings. It never changes a height or a footprint.';
/** What a building has around its parking: a menu for each parking floor, and one for all of them. */
function front(b) {
  const all = parked(b),
    on = frontsOf(b).slice(0, all.length);
  if (!all.length) return '';
  const every = on.every((f) => f === on[0]) ? on[0] : 'mixed',
    one = all.length < 2;
  return `${one ? labeled('front', 'Parking style', TIP_PARK, facades('front', PARKING_FRONTS, every)) : `<h3 class="next">Parking style${help(TIP_PARK, 'parking style')}</h3>${labeled('front', 'All floors', 'Gives every parking floor the same one.', facades('front', PARKING_FRONTS, every))}${on.map((f, i) => labeled(`front${i}`, `Parking F${i + 1}`, '', facades(`front${i}`, PARKING_FRONTS, f))).join('')}`}
    ${on.includes('match') || on.includes('slats') ? slats(b, !on.includes('match'), on.includes('slats')) : ''}
    ${drive(b)}${air(b, all)}${plainLook() ? NOTE : ''}`;
}
/** Whether cars drive in through the ground floor. Parking that starts there always has its opening. */
const drive = (b) =>
  canDrive(b)
    ? `<div class="boxes"><label><input type="checkbox" id="drive" ${b.drive ? 'checked' : ''} />Car opening</label>${help('An opening in the ground floor where cars drive in and up to the parking. It takes a piece of the front, and the floor area stays as counted. Drag the car on the model to move it.', 'the car opening')}</div>`
    : '';
/** The change that a menu of parking makes. Matching parking gets slats when it has none yet. */
function parkingPick(b, id, to) {
  if (id === 'slats') return { do: 'slats', id: b.id, to };
  if (id === 'slatWide' || id === 'slatGap') return { do: 'slatSize', id: b.id, ...(to === 'usual' ? { wide: null, gap: null } : { [id === 'slatWide' ? 'wide' : 'gap']: +to.slice(1) }) };
  if (id === 'slatOf') return { do: 'slatLook', id: b.id, of: to === 'usual' ? null : to };
  if (id === 'slatShow') return { do: 'slatLook', id: b.id, show: +to.slice(1) };
  const at = /^front(\d)$/.exec(id)?.[1];
  return { do: id === 'facade' ? 'facade' : 'front', id: b.id, to, ...(at !== undefined && { at: +at }), ...(['match', 'neighbors', 'slats'].includes(to) && { slats: SLAT }), ...(to === 'slats' && { show: SLAT_SHOW }) };
}
/** Where the ramp of a deck is. A place without room can't be picked. */
function ramp(b) {
  if (!b.floors) return '';
  const room = roomForRamp(b),
    on = rampNow(b)?.on ?? 'none';
  return `${labeled('ramp', 'Ramp', `Goes up from the ground to the top level. On a side it shows from outside, and you can drag it on the model to another place or another wall. The number of spaces stays the same.`, `<select id="ramp">${Object.entries(RAMPS).map(([k, { name }]) => `<option value="${k}" ${k === on ? 'selected' : ''} ${k === 'none' || room[k] ? '' : 'disabled'}>${name}</option>`).join('')}</select>`)}${room.inside || room.side ? '' : `<p class="note">A straight ramp is ${RAMP.l} ft long, and there is no room for one here.</p>`}`;
}
/** The street that cars come from. */
function way(b) {
  if (!hasGate(b)) return '';
  const gate = gateNow(b);
  return row(
    'Cars drive in from',
    gate
      ? `${gate.street || (b.drawn ? 'The road along the station' : 'A street without a name')}${b.drawn ? '' : help(`The opening starts on the narrowest street, away from Merrick Ave and Sunrise Hwy where it can. Drag the car on the model to move it along the wall, or to another wall on a street.`, 'where cars drive in')}`
      : `No street${help('None of its walls on a street has room for an opening, so none is drawn.', 'where cars drive in')}`,
  );
}

/** How many floors or levels. */
const counter = (b, parking, tip) => stepper(parking ? 'Number of levels' : 'Number of floors', tip && help(tip, 'the rule'), { one: parking ? 'level' : 'floor', many: parking ? 'Levels' : 'Floors', n: b.floors, least: parking ? 0 : 1, can: (n) => allowed(b, n) !== b.floors });
/** A number with a button on both sides. can(n): whether it would change to n. */
const stepper = (label, tip, { one, many, n, least, most = MOST_FLOORS, can }) =>
  `<div class="row"><span>${label}${tip || ''}</span><span class="step"><button id="less" aria-label="Remove a ${one}" ${can(n - 1) ? '' : 'disabled'}>−</button><input type="number" inputmode="numeric" id="count" min="${least}" max="${most}" step="1" value="${n}" aria-label="${many}" /><button id="more" aria-label="Add a ${one}" ${can(n + 1) ? '' : 'disabled'}>+</button></span></div>`;

/** How many levels of parking a park can have under it: as many as a deck, as long as the numbers hold. */
const mostUnder = () => (app.hold && limitsOf({ deck: true })?.most) || MOST_FLOORS;
/** How much a park is raised for parking, whether steps go up to it, and what is around that parking. Not for a park from the drawing. */
function raisedBy(b) {
  const n = b.raised ?? 0,
    under = garageNow(b),
    room = !n || roomForSteps(b);
  if (b.main || b.kept || (!n && !would({ do: 'raise', id: b.id, n: 1 }))) return '';
  return `${stepper('Parking levels', help('Raises the park, with this many levels of parking under it. At 0 it is on the ground.', 'parking under a park'), { one: 'level', many: 'Parking levels', n, least: 0, most: mostUnder(), can: (k) => k >= 0 && k <= Math.max(mostUnder(), n - 1) })}
    <div class="boxes"><label class="${n && room ? '' : 'off'}"><input type="checkbox" id="steps" ${n && room && b.steps !== false ? 'checked' : ''} ${n && room ? '' : 'disabled'} />${under?.cut ? 'Steps to the raised part' : 'Steps up from the street'}</label></div>
    ${room ? '' : '<p class="note">There is no room for steps on a side with a street.</p>'}${under ? facade(under) : ''}`;
}

// ---- The cards

/** The school fields: nothing is built there, so there is nothing to change on the card. */
const fieldsInfo = (b) => specs([row('Size', `${fmt(area(b.foot))} sq ft`), row('Zone', ZONES[b.zone].name)], '<p class="note">The ball fields and the playground are protected. Nothing is built on them, moved onto them or cut into them.</p>');

const HELD = { school: 'School', clinic: 'Clinic', chapel: 'Churches', church: 'Churches', firehouse: 'Firehouse', library: 'Library' };
/** The lot of a building that can't be changed. */
const heldInfo = (b) => specs([row('Size', `${fmt(area(b.foot))} sq ft`), row('Zone', ZONES[b.zone].name), walk(b)], `<p class="note">${b.held.length > 1 ? 'The two churches stay as they are' : stands(b.held[0]).slice(0, -1)}. Nothing is built over ${b.held.length > 1 ? 'them' : 'it'}, and the lot can't be changed.</p>`);

/** How far the parking under a park goes in. */
function goes(g) {
  const line = lineNow(app.P[g.id]);
  if (!line) return '';
  const tip = g.drawn ? 'Drag the arrow on the model to set how far it goes in from its back wall. The park on top of it stays as it is.' : 'Drag the arrow on the model to raise only a part of the park. The rest stays at street level, with the steps between them.';
  return row(g.drawn ? 'Parking goes in' : 'Raised part', `${fmt(line.deep)} of ${fmt(line.whole)} ft${help(tip, g.drawn ? 'how far the parking goes in' : 'the raised part')}`);
}
/** The parking under a park. */
const below = (g) =>
  [
    g.drawn ? '' : row('Raised', `${fmt(g.top)} ft`),
    row('Parking under it', levels(g.floors)),
    goes(g),
    row('Parking', spaces(spacesIn(g, app.perSpace))),
    row('Parking area', `${fmt(parkingArea(g))} sq ft`),
    way(g),
    g.steps ? row('Steps up from', g.cut ? 'Its part at street level' : g.steps.street || 'A street without a name') : '',
  ].join('');
/** A park. The main one is on the board until it is cleared on purpose, and back again. */
function parkInfo(b) {
  if (app.asking === 'park')
    return `<div class="inner"><p class="note">Clear the main park? Its ground becomes a lot that you can build on, and the trees and paths go. You can bring it back as it is drawn.</p>
    ${buttons(button('parkYes', 'Clear it'), button('parkNo', 'Keep it'))}</div>`;
  const before = zoneBefore(app.state, b),
    clear = b.main ? button('parkOff', 'Clear') : b.kept ? '' : button('clearPark', 'Clear', `Takes the park off the board. The lot stays, ${before && before !== 'public' ? `${ZONES[before].short} again` : 'as public ground'}.`);
  const under = garageNow(b);
  return `<div class="inner">${b.kept ? '' : type(b)}<h3>Park details</h3>
    ${b.kept ? '' : parkType(b) + zone(b.zone)}
    ${raisedBy(b)}
    ${buttons(button('shapePark', 'Modify park design details', 'Trees, bushes, paths, benches, a fountain and a gazebo, and another arrangement of them.', true), clear)}</div>
    ${specs([row('Size', `${fmt(area(b.foot))} sq ft`), row('Width and depth', sizeText(b.foot)), under && below(under), b.kept ? row('Zone', ZONES[b.zone].name) : today([b]), walk(b)], b.main ? '<p class="note">The main park is protected. Nothing is built on it, moved onto it or cut into it.</p>' : '')}`;
}
const restore = (b) => (b.main || (app.parkGone && b.cells?.some((i) => app.P[i].main)) ? buttons(button('parkOn', 'Restore main park')) : '');

/** A lot: its zone, its size and what can go on it. */
function lotInfo(b) {
  if (PARKS[kindOf(b)]) return parkInfo(b);
  if (b.held) return heldInfo(b);
  if (b.kept) return fieldsInfo(b);
  const free = area(b.free),
    all = area(b.foot),
    on = standing(app.P, b.id),
    built = on !== b.id ? app.P[on] : null,
    open = b.build && free > LEAST && !built,
    houses = housesOn(b);
  return `<div class="inner">${type(b)}<h3>Lot details</h3>
    ${zone(b.zone)}
    ${open ? cover(['fitLot', 'fitBox'], app.S.fit === 'box' ? 'fitBox' : 'fitLot') : ''}
    ${
      open
        ? `<p class="note">${b.zone === 'T2' && houses ? `${count(houses, 'house')} of today ${houses > 1 ? 'stand' : 'stands'} here. Pick a type above to put it in ${houses > 1 ? 'their' : 'its'} place.` : 'Nothing is on this lot. Pick a type above to put it here.'}</p>`
        : b.build
          ? ''
          : `<p class="note">Nothing new is built in this zone.${help('Pick another zone to build on this lot. What stands on it goes when something is built over it.', 'building here')}</p>`
    }
    ${built ? buttons(button('erase', 'Clear', 'Takes what stands on the lot off the board. The lot stays.')) : ''}</div>
    ${specs(
      [
        row('Width and depth', sizeText(b.foot)),
        row('Size', `${fmt(all)} sq ft`),
        b.build && free > 100 && free < 0.98 * all && row('Open ground', `${fmt(free)} sq ft`),
        built && row('On it', built.lot ? 'Surface parking' : built.deck ? `Parking, ${levels(built.floors)}` : `${built.home ? 'Single family home' : 'Building'}, ${floors(built.floors)}`),
        asks(b.zone, b.rule),
        today([b]),
        walk(b),
      ],
      restore(b),
    )}`;
}

const CLEAR = button('erase', 'Clear', 'Takes it off the board. The lot stays.');
/** What stays at the bottom of the card of a building while the rest scrolls. */
const DESIGN = buttons(button('shapeFloors', 'Modify building design details', 'Step floors back, push them out, and give them a use, windows and balconies of their own, inside the envelope of the zone.', true), CLEAR);
/** The same for a parking deck. */
const DESIGN_DECK = buttons(button('shapeFloors', 'Modify parking design details', 'Add levels or take them out, and pull the sides of each one in or out. The number of spaces follows.', true), CLEAR);
/** A single family home: up to three floors under a pitched roof, and nothing to pick for each floor. */
function homeInfo(b) {
  const under = b.cells.map((i) => app.P[i]),
    lots = area(under.flatMap((c) => c.foot));
  return `<div class="inner">${type(b)}<h3>Home details</h3>
    ${under.length ? zone(b.zone, under.length) : ''}
    ${style(b)}
    ${counter(b, false, b.floors >= HOME.most ? `A single family home has 1 to ${floors(HOME.most)}.` : '')}</div>
    ${specs(
      [
        row('Height', `${fmt(b.H)} ft, ${floors(b.floors)}${help('Up to the roof. The pitched roof comes on top of that.', 'the height')}`),
        row('Width and depth', sizeText(groundOf(b))),
        row('Size', `${fmt(area(groundOf(b)))} sq ft`),
        lots && row(under.length > 1 ? `Its ${under.length} lots` : 'Its lot', `${fmt(lots)} sq ft`),
        [...useAreas([b]), ...useCounts([b])].map(([t, d]) => row(t, d)).join(''),
        b.at && Math.hypot(...b.at) >= 1 && row('Moved', `${fmt(Math.hypot(...b.at))} ft`),
        under.length && today(under),
        walk(b),
      ],
    )}`;
}
/** A block and the lots under it. */
function builtInfo(b) {
  if (b.home) return homeInfo(b);
  const was = app.plan[b.id],
    parking = !!(b.deck || b.lot),
    many = parking ? levels : floors,
    lim = app.hold && limitsOf(b),
    off = lim && (b.floors < lim.least || b.floors > lim.most),
    held = lim && (b.floors >= lim.most || (b.floors <= lim.least && lim.least > (parking ? 0 : 1))),
    says = lim && `${parking ? 'Parking' : 'This zone'} is ${parking ? `${lim.least} to ${levels(lim.most)}` : ruleText(lim)}, so it ${off ? 'only goes that way' : 'stops here'}.`,
    free = 'The numbers can be changed or let go on the Zones tab.',
    under = b.cells.map((i) => app.P[i]),
    ground = area(groundOf(b)),
    lots = area(under.flatMap((c) => c.foot)),
    away = b.at && Math.hypot(...b.at) >= 1,
    facts = (list) => list.map(([t, d]) => row(t, d)).join('');
  return `<div class="inner">${type(b)}<h3>${parking ? 'Parking' : 'Building'} details</h3>
    ${under.length ? zone(b.zone, under.length) : ''}
    ${b.deck ? facade(b) + ramp(b) : parking ? '' : `${main(b)}${style(b)}${roof(b)}`}
    ${counter(b, parking, held && !off ? `${says} ${free}` : '')}
    ${off ? `<p class="note">${says}${help(free, 'the rule')}</p>` : ''}
    ${b.lot ? `${coverage(b)}${buttons(CLEAR)}` : b.deck ? '' : `${useBoxes(b, 'To set one floor at a time, go to Modify building design details.')}${front(b)}`}</div>
    ${specs(
      [
        row('Height', b.lot ? 'Surface parking' : `${fmt(b.H)} ft, ${many(b.floors)}`),
        row('Width and depth', sizeText(groundOf(b))),
        row('Size', `${fmt(ground)} sq ft`),
        lots && Math.abs(ground - lots) > 0.01 * lots && row(under.length > 1 ? `Its ${under.length} lots` : 'Its lot', `${fmt(lots)} sq ft`),
        !parking && facts([...useAreas([b]), ...useCounts([b])]),
        parking && row('Parking', spaces(spacesIn(b, app.perSpace))) + row('Parking area', `${fmt(parkingArea(b))} sq ft`),
        way(b),
        b.lost !== undefined && row('Parking removed', spaces(b.lost)),
        was && b.floors !== was.floors && !b.converted && !b.combined && !b.part && row('As drawn', was.lot ? 'Surface parking' : `${fmt(was.H)} ft, ${(was.deck ? levels : floors)(was.floors)}`),
        b.up && row('Stands on', app.P[b.under].name.replace(/^Parking$/, 'the parking deck')) + row('Its roof is at', `${fmt(b.up + b.H)} ft`),
        away && row('Moved', `${fmt(Math.hypot(...b.at))} ft`),
        under.length && asks(b.zone, b.rule, parking),
        under.length && today(under),
        under.length && walk(b),
      ],
      // what only comes up now and then
      `${buttons(
        !parking && b.rule && (b.floors < b.rule.least || b.floors > b.rule.most) ? button('match', `Fit to ${ruleText(b.rule)}`) : '',
        away && would({ do: 'back', id: b.id }) ? button('back', 'Put it back') : '',
        b.cells.length > 1 && tryOut({ do: 'split', id: b.id, by: 'lots' }) ? button('byLot', 'Cut at the lot lines') : '',
      )}${restore(b)}`,
    )}`;
}

/** The address its lots have today, with the ZIP code, or else the street that it faces, or two at a corner. Nothing where there is neither. */
function address(b) {
  const lots = b.cell ? b.foot : b.cells.flatMap((i) => app.P[i].foot),
    on = facing(lots, app.board.blocks, townNow().streets),
    is = addressOn(lots, on, known);
  return is ? `${is}, ${known.zip}` : on.slice(0, 2).join(' and ');
}

/** What it is called on the card: by its address, as the tabs below say what it is. Places keep the name they have. */
function title(b) {
  const on = address(b);
  if (b.cell) {
    if (b.main) return app.parkGone ? 'Main park, cleared' : 'Main park';
    const what = b.zone === 'park' ? (PARKS[b.kind] ?? PARKS.park).name : b.build && !b.stays.length && !(b.zone === 'T2' && housesOn(b)) && standing(app.P, b.id) === b.id ? 'Open lot' : 'Lot';
    const [held] = b.held || [];
    return placeOf(b) ?? (held !== undefined ? HELD[app.board.stays[held].is] : on ? `${what}, ${on}` : b.zone === 'park' ? what : `${what}, ${ZONES[b.zone].short}`);
  }
  if (!b.made) return b.name;
  const what = b.deck ? 'Parking deck' : b.lot ? 'Surface parking' : b.home ? 'Single family home' : 'Building',
    many = b.cells.length > 1 && `${b.cells.length} lots`;
  if (on) return b.up || many ? `${on} (${b.up ? 'on a parking deck' : many})` : on;
  return b.up ? `${what} on a parking deck` : many ? `${what} on ${many}` : b.zone && !(b.zone === 'deck' && b.deck) ? `${what}, ${ZONES[b.zone].short}` : what;
}

/** Raises a park by as many levels as were typed. */
function raiseTo(b, text) {
  const n = Math.round(parseFloat(text));
  return Number.isFinite(n) && n >= 0 && change({ do: 'raise', id: b.id, n: Math.min(n, mostUnder()) });
}

export function info() {
  if (app.detail) return drawDetail();
  const el = document.getElementById('info'),
    b = onBoard() ? app.P[app.sel] : null,
    was = el.dataset.id;
  el.hidden = !b;
  showTools();
  el.dataset.id = b ? b.id : '';
  if (!b) return;
  const held = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : '';
  fill(el, `<div class="ihead"><h2>${title(b)}</h2><button id="infoX" aria-label="Close">×</button></div>`, b.cell ? lotInfo(b) : builtInfo(b), was !== `${b.id}`, b.cell || b.lot ? '' : b.home ? buttons(CLEAR) : b.deck ? DESIGN_DECK : DESIGN);
  const $ = (id) => document.getElementById(id),
    on = (id, fn) => $(id) && ($(id).onclick = fn);
  on('infoX', () => select(null));
  const park = b.cell && $('steps');
  for (const what of ['match', 'back', 'clearPark']) on(what, () => change({ do: what, id: b.id }));
  for (const [what, by] of [['less', -1], ['more', 1]]) on(what, () => change(park ? { do: 'raise', id: b.id, n: (b.raised ?? 0) + by } : { do: what, id: b.id }));
  if ($('drive')) $('drive').onchange = () => change({ do: 'drive', id: b.id, on: $('drive').checked }) || info();
  if ($('ramp')) $('ramp').onchange = () => change({ do: 'ramp', id: b.id, to: $('ramp').value }) || info();
  if (park) park.onchange = () => change({ do: 'raise', id: b.id, steps: park.checked }) || info();
  on('erase', () => change({ do: 'erase', id: b.cell ? standing(app.P, b.id) : b.id }));
  if ($('count')) {
    $('count').onchange = () => (park ? raiseTo(b, $('count').value) : setCount(b.id, $('count').value)) || ($('count').value = park ? (b.raised ?? 0) : b.floors);
    $('count').onfocus = () => $('count').select();
  }
  for (const box of ['useShops', 'useSingle', 'usePark1', 'usePark2']) if ($(box)) $(box).onchange = (e) => change(boxed(box, e.target.checked, b)) || info();
  if ($('zone')) $('zone').onchange = () => change({ do: 'zone', ids: b.cell ? [b.id] : b.cells, to: $('zone').value });
  if ($('style')) $('style').onchange = () => change({ do: 'style', id: b.id, to: $('style').value, keep: true });
  if ($('roof')) $('roof').onchange = () => change({ do: 'roof', id: b.id, to: $('roof').value });
  if ($('main')) $('main').onchange = () => change({ do: 'main', id: b.id, to: $('main').value });
  for (const what of ['facade', 'front', 'front0', 'front1', 'slats', 'slatOf', 'slatWide', 'slatGap', 'slatShow']) if ($(what)) $(what).onchange = () => change(parkingPick(b, what, $(what).value));
  // what is new gets picked, and that is a building again
  if ($('type')) $('type').onchange = () => (change(turnInto(b, $('type').value), { pick: true }) ? !PARKS[$('type').value] && setLayer('mass') : info());
  if ($('parkType')) $('parkType').onchange = () => change(turnInto(b, $('parkType').value)) || info();
  for (const [id, fit] of [['fitLot', 'lot'], ['fitBox', 'box']]) on(id, () => ((app.S.fit = fit), hint()));
  // when there is no other shape for it, the mark goes back
  for (const [id, fit] of [['shapeLot', 'lot'], ['shapeBox', 'box']]) on(id, () => change({ do: 'shape', id: b.id, fit }) || info());
  for (const what of ['shapeFloors', 'shapePark']) on(what, () => enter(b.id));
  on('byLot', () => change({ do: 'split', id: b.id, by: 'lots' }));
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
  const back = held && ($(held) || $('more') || $('type'));
  // a button that just reached its end hands over to the card, so one more press does nothing
  if (back) (back.disabled ? el : back).focus({ preventScroll: true });
}

/** Waiting for a tap on the neighbor to merge with. */
export function join(on) {
  app.joining = on;
  hint();
  drawSelection();
  info();
  settle();
}

/** Puts what floats over the model in its place now, so a handle that just went away can't catch the next tap. */
const settle = () => app.frames.forEach((f) => f());

/** The main park only goes after the question on its card. */
export function askToClear(id) {
  select(id, id);
  app.asking = 'park';
  info();
  document.getElementById('parkNo')?.focus({ preventScroll: true });
}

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

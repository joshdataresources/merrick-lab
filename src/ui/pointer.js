// What a tap, a drag and a hover do on the model. It goes by the tool, and by what the tools work on: the buildings, or the
// lots under them. With Select, a tap picks, and a drag moves only what was picked before it. A drag on anything else slides
// the view, so nothing is moved by accident. With Move and Orbit, and while Space is held, there is only the view.
import THREE from '../three-global.js';
import { app, onBoard } from '../app.js';
import { change, stands, tryOut } from '../changes.js';
import { lotAt, neighbors, placeOf, riders, spot as place, standing, underLine, whyNot } from '../layout/board.js';
import { isPark } from '../layout/garden.js';
import { ZONES } from '../rules/zones.js';
import { polyArea } from '../layout/clip.js';
import { groundOf, shift } from '../layout/edits.js';
import { crossLine, sizeText, snapMove } from '../layout/shape.js';
import { across, around, carry, designOutline, fromMap, mark, showGhost, tint, toDesign } from '../scene/design.js';
import { buildDowntownScene } from '../scene/downtown.js';
import { settle, slideBy } from '../scene/cameras.js';
import { C } from '../scene/materials.js';
import { renderer, stage } from '../scene/renderer.js';
import { hint, say, setLayer, setTool } from './blocks.js';
import { leave, pickFloor } from './detail.js';
import { askToClear, join, select } from './info.js';
import { free, plain } from './keys.js';
import { place as putLabel } from './labels.js';
import { floorsAt } from './limits.js';
import { walked } from './panel.js';
import { tag } from './tag.js';
import * as street from '../view/street.js';
import { aimAt } from '../view/aim.js';

const SLOP = 6; // px. A press that moves less than this is a tap
const ray = new THREE.Raycaster(),
  floor = new THREE.Plane(new THREE.Vector3(0, 1, 0)),
  spot = new THREE.Vector3();
/* What is going on while the pointer is down: { x, y, pointer, id, grab, at, mode, view, slid }. grab: the point it was taken
   hold of in the scene, at: the same in the design's axes. mode: 'move', 'cover', 'cut', 'gather' or 'paint', or nothing when a
   drag slides the view. view: 'slide' or 'turn' when the press is for the view alone. slid: the view was dragged. */
let press = null;
const FAR = 5; // a view in perspective is not taken hold of further away than this many times what it looks at
// a point with an arrow around it, since no cursor of the browser says turn
const TURN = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#fff" stroke-width="4"><path d="M20 12a8 8 0 1 1-2.500-5.800M18 2v4.500h-4.500"/><circle cx="12" cy="12" r="1"/></g><g stroke="#0f172a" stroke-width="1.800"><path d="M20 12a8 8 0 1 1-2.500-5.800M18 2v4.500h-4.500"/><circle cx="12" cy="12" r="1"/></g></svg>')}") 12 12, move`;
/** Orbit is on, so a drag turns the view. The camera does that by itself. */
const turning = () => app.tool === 'orbit' && !app.hand;
/** Only the view can be moved now. */
const looking = () => app.hand || app.tool === 'move' || turning();

const area = (polys) => polys.reduce((a, p) => a + polyArea(p), 0);
const isMass = (id) => id != null && onBoard() && !app.P[id].cell;
const isGreen = (id) => id != null && onBoard() && isPark(app.P[id], app.parkGone);
/** Whether the tools work on the lots. The blocks that nobody changed go along with them. */
const onLots = () => app.S.layer === 'lot';
/** What something is called on the label beside the pointer. */
const kindOf = (b) => (b.cell ? (placeOf(b) ? `${placeOf(b)}, a lot` : `Lot, ${ZONES[b.zone].short}`) : b.deck || b.lot ? 'Parking' : b.home ? 'Single family home' : 'Building');
/** Why nothing can be done to a lot that is protected. */
const safe = (b) => (b.held ? stands(b.held[0]) : b.main ? 'The main park is protected. It can be cleared on its card.' : 'The ball fields and the playground of the school are protected.');
/** What stands on the ground there, or the open ground of a lot. */
const shapeOf = (b) => (!b.cell ? groundOf(b) : onLots() || !b.free.length ? b.foot : b.free);
const middle = (polys) => {
  const p = polys.flatMap((q) => q[0]);
  return [0, 1].map((k) => (Math.min(...p.map((c) => c[k])) + Math.max(...p.map((c) => c[k]))) / 2);
};
const tall = (b) => (b.cell ? 0 : (b.up || 0) + b.H);

function aim(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 }, app.cam);
}

/**
 * What is under the pointer: { id, lot, point, at }. id is the block there, or the lot when its ground was hit. A house or
 * a building that stays counts as its lot.
 */
function hit(e) {
  aim(e);
  if (!onBoard()) return { id: null };
  const own = (h) => h.object.userData.own[h.faceIndex],
    // a park is designed through the buildings in front of it, which are faint
    through = app.detail?.park && !app.street,
    h = ray.intersectObjects(app.pick).find((h) => !through || !(own(h) >= 0) || app.P[own(h)].cell);
  let point = h && h.point,
    id = h ? own(h) : -1;
  if (!h) {
    floor.constant = 0;
    if (!ray.ray.intersectPlane(floor, spot)) return { id: null };
    point = spot.clone();
  }
  const at = toDesign([point.x, point.z]),
    mass = id >= 0 && !app.P[id].cell ? (app.P[id].into ?? id) : null,
    lot = lotAt(app.P, at)?.id ?? null;
  return { id: mass ?? lot, lot, point, at };
}
/** With the lots picked to work on, the lot under the pointer also through the block on it. */
const forTool = (h) => (app.tool === 'paint' || app.tool === 'park' || (onLots() && ['select', 'cut', 'merge'].includes(app.tool)) ? { ...h, id: h.lot } : h);

/** The point on a level plane under the pointer, in the design's axes. */
export function onGround(e, y) {
  aim(e);
  floor.constant = -y;
  return ray.ray.intersectPlane(floor, spot) ? toDesign([spot.x, spot.z]) : null;
}

/** The lot, building or parking a block would land on. */
export const target = hit;

// ---- Dropping

const block = (ids, as, at) => (as === 'park' ? { do: 'makePark', ids, kind: 'park', start: app.S.park, ...(app.S.square && { square: true }) } : { do: 'drop', as, ids, at, fit: app.S.fit, ...floorsAt(ids[0], as) });
let shown = '';
/** Shows what dropping a block on some lots would give, with its size. null takes it away. */
export function preview(ids, as, at) {
  const key = ids ? `${as} ${as === 'park' ? app.S.park : app.S.fit} ${ids}` : '';
  if (key === shown) return;
  shown = key;
  if (as === 'label') return;
  if (as === 'park') return greened(ids);
  mark('hover', null);
  const v = ids && tryOut(block(ids, as, at)),
    b = v && v.made.length ? v.P[v.made[0]] : null;
  showGhost(b);
  tag(b ? `${sizeText(groundOf(b))}\n${b.floors} ${b.deck ? 'level' : 'floor'}${b.floors === 1 ? '' : 's'}` : null, b && middle(groundOf(b)), b ? b.H : 0);
}

/** The lots that would become a park, in green. */
function greened(ids) {
  const set = (ids || []).map((i) => app.P[i]).filter((b) => b.cell),
    g = set.length ? around([], C.zpark) : null;
  for (const b of set) g.add(...tint(b.foot, C.zpark, 0.55).children, ...designOutline(b, { color: C.zpark, px: 3 }).children);
  mark('hover', g);
  const b = set[0];
  tag(b ? (tryOut(block(ids, 'park')) ? `${set.length > 1 ? `${set.length} parks` : 'A park'}\n${Math.round(area(set.flatMap((c) => c.foot))).toLocaleString('en-US')} sq ft` : NO_PARK(b)) : null, b && middle(b.foot), 0);
}
/** Why a lot can't become a park. */
const NO_PARK = (b) => (b.zone === 'park' ? 'This is a park already' : b.held ? stands(b.held[0]).slice(0, -1) : b.kept ? 'This lot is protected' : 'This lot can not become a park');

/** Puts a block on the board and picks it, so it can be moved and stretched right away. */
export function drop(ids, as, at) {
  const b = app.P[ids[0]];
  if (as === 'park') {
    const done = change(block(ids, as), { pick: true });
    setTool('select');
    if (!done) say(`${NO_PARK(b)}.`);
    return select(done ? app.sel : b.id, done ? app.sel : b.id);
  }
  setLayer('mass');
  setTool('select');
  if (change(block(ids, as, at), { pick: true })) return;
  select(b.cell ? standing(app.P, b.id) : b.id, b.cell ? b.id : null);
  // the same type is there already, or the lot's zone has no buildings
  if (b.cell) say(b.kept ? safe(b) : b.build ? 'There is no room on this lot. Erase something first.' : 'This zone has no buildings. Give the lot another zone on its card to build here.');
}

// ---- Cutting

/** The cut for a line, or for a tap on one thing: { line, ids, v }. v is the board after it, or nothing when it can't be cut there. */
function cutFor(line, ids) {
  if (!line) return null;
  const on = (ids || underLine(app.state, line, onLots())).filter((i) => !!app.P[i].cell === onLots());
  return { line, ids: on, v: on.length ? tryOut({ do: 'cut', ids: on, line }) : null };
}
const tapCut = (id, at) => (id == null || !at || !!app.P[id].cell !== onLots() ? null : cutFor(crossLine(shapeOf(app.P[id]), at, app.cut.way === 'turn'), [id]));
const angled = () => app.tool === 'cut' && app.cut.way === 'angle';

/** Shows the line of a cut, and how big the parts get. */
function showCut(c, y = 0) {
  mark('cut', c ? across(c.line, y + 3, c.v ? C.com : C.now) : null);
  const on = c && c.line[0].map((v, k) => (v + c.line[1][k]) / 2);
  tag(c ? (c.v ? [`Cut ${onLots() ? 'the lot' : 'the building'}`, ...c.v.made.slice(0, 4).map((i) => sizeText(shapeOf(c.v.P[i])))].join('\n') : c.ids.length ? (c.ids.every((i) => app.P[i].held) ? stands(app.P[c.ids[0]].held[0]).slice(0, -1) : 'Too small to cut here') : NOTHING()) : null, on, y);
}

const NOTHING = () => (onLots() ? 'No lot to cut here' : 'No building here');
const OTHER = () => (onLots() ? 'Pick Edit buildings on the Build tab to cut what stands on it.' : 'Pick Edit lots on the Build tab to cut the lot.');
/** lot: the one that was tapped. A building that can't be changed stands on it. */
function makeCut(c, lot) {
  showCut(null);
  if (!c || !c.ids.length) return say(app.P[lot]?.held ? safe(app.P[lot]) : `${NOTHING()}. ${OTHER()}`);
  if (c && c.v) change({ do: 'cut', ids: c.ids, line: c.line.map((p) => p.map((v) => Math.round(v * 10) / 10)) });
  else say(c.ids.every((i) => app.P[i].held) ? safe(app.P[c.ids[0]]) : 'Both parts of a cut need at least 400 sq ft.');
  if (c.v) select(null);
}

/** A cut at an angle: the first tap is where the line starts, and the second one where it ends. at: the point that was tapped. y: how high. */
function cutPoint(e, { at, grab }) {
  const { from } = app.cut;
  app.cut.from = from ? null : { at, y: grab.y };
  hint();
  if (!from) return mark('cut', startMark());
  const to = onGround(e, from.y);
  if (to) makeCut(cutFor([from.at, to]) ?? { ids: [] });
}
/** A cross where a cut at an angle starts. */
function startMark() {
  const { at: [x, y], y: up } = app.cut.from,
    g = across([[x - 7, y - 7], [x + 7, y + 7]], up + 3, C.com);
  g.add(...across([[x - 7, y + 7], [x + 7, y - 7]], up + 3, C.com).children);
  return g;
}

// ---- Moving

/** Only what is picked can be dragged, so a drag to get around never takes a building along. */
const movable = (id) => app.tool === 'select' && id === app.sel && !app.joining && !app.detail && !onLots() && isMass(id);

function lift() {
  const b = app.P[press.id];
  press.on = true;
  app.held = press.id;
  mark('hover', null);
  // the edges it can line up with: the street edge first, then the lot lines, then the walls of what stands there
  const here = app.P.filter((m) => m.into === undefined && m.id !== b.id),
    with_ = (press.riders = app.riders = riders(app.state, b.id));
  press.near = [app.board.blocks, here.filter((m) => m.cell && m.build).flatMap((m) => m.foot), here.filter((m) => !m.cell && !m.up && !with_.includes(m.id)).flatMap(groundOf)];
  press.to = { by: [0, 0] };
  buildDowntownScene();
  renderer.domElement.style.cursor = 'grabbing';
}

/** Moves what is held with the pointer. Where there is no place for it, it waits at the last one that had room. */
function drag(e) {
  aim(e);
  floor.constant = -press.grab.y;
  if (!ray.ray.intersectPlane(floor, spot)) return;
  const b = app.P[press.id],
    own = groundOf(b),
    to = place(app.state, b.id, snapMove(own, press.near, fromMap([spot.x - press.grab.x, spot.z - press.grab.z])));
  press.held = !to;
  if (to) press.to = to;
  const { by, under, onto = null } = press.to,
    deck = under == null ? null : app.P[under];
  if (onto !== press.into) {
    press.into = onto;
    mark('merge', onto == null ? null : designOutline(app.P[onto], { color: C.com, px: 4 }));
  }
  carry(by, deck ? deck.H : 0);
  tag(
    onto != null ? `Let go to merge with ${nameOf(app.P[onto])}` : deck ? 'On the roof of the parking' : `${sizeText(own)}\n${press.held ? 'No room there' : `Moved ${Math.round(Math.hypot(...by))} ft`}`,
    middle(shift(own, by)),
    (deck ? deck.H : 0) + b.H,
  );
  app.shadows();
}
const nameOf = (b) => (b.made ? (b.deck || b.lot ? 'this parking' : 'this building') : b.name);

/** Lets go of what is being dragged. keep: false puts it back where it was. */
function letGo(keep) {
  const { id, to, lot } = press;
  press = null;
  app.held = null;
  app.riders = [];
  app.ctl.enabled = true;
  renderer.domElement.style.cursor = '';
  mark('merge', null);
  tag(null);
  const far = to && Math.hypot(...to.by) >= 1;
  // two that are side by side become one where they stand. Anything else joins where it was let go
  if (keep && far && to.onto != null && change({ do: 'merge', ids: [to.onto, id], by: to.by }, { pick: true })) return;
  if (keep && far && to.onto == null && change({ do: 'move', id, by: to.by })) return;
  app.lot = lot;
  buildDowntownScene();
}

// ---- Sliding the view

/** Slides the view, so that what was taken hold of stays under the pointer. */
function slide(e) {
  if (!press.slid) {
    press.slid = true;
    settle();
    for (const m of ['cut', 'merge', 'hover']) mark(m, null);
    showGhost(null);
    tag(null);
    hovered = null;
    renderer.domElement.style.cursor = 'grabbing';
    press.last = { clientX: press.x, clientY: press.y };
    press.from = under(press.last);
  }
  const to = press.from && under(e);
  if (to) slideBy(press.from.x - to.x, press.from.z - to.z);
  // over the sky there is no place to hold, so it goes by how big things are in the middle
  else if (!press.from) {
    const m = app.cam.matrixWorld.elements,
      ft = (app.cam.isOrthographicCamera ? (2 * app.f) / app.cam.zoom : 2 * app.cam.position.distanceTo(app.ctl.target) * Math.tan((app.cam.fov * Math.PI) / 360)) / app.VH,
      l = Math.hypot(m[0], m[2]),
      [x, y] = [e.clientX - press.last.clientX, e.clientY - press.last.clientY].map((v) => (v * ft) / l);
    slideBy(-m[0] * x + m[2] * y, -m[2] * x - m[0] * y);
  }
  press.last = e;
}
/** The point under the pointer at the height of what was taken hold of, or nothing for the sky and what is too far away. */
function under(e) {
  aim(e);
  floor.constant = -(press.grab?.y ?? 0);
  if (!ray.ray.intersectPlane(floor, spot)) return null;
  const { cam, ctl } = app;
  return cam.isOrthographicCamera || spot.distanceTo(cam.position) < FAR * cam.position.distanceTo(ctl.target) ? spot.clone() : null;
}
/** Lets a drag slide the view that starts on something over the model, such as a name. */
export function slideFrom(e) {
  stop();
  press = { x: e.clientX, y: e.clientY, pointer: e.pointerId, mode: null, ids: [], view: 'slide' };
}

// ---- Pressing

const MODE = { select: 'move', building: 'cover', deck: 'cover', park: 'paint', cut: 'cut', merge: 'gather', paint: 'paint' };

function down(e) {
  // a second finger zooms, so what the first one holds goes back
  stop();
  // with Orbit the right button slides the view
  const right = e.button === 2 && turning() && !app.street;
  if (!e.isPrimary || (e.button && !right) || e.target !== renderer.domElement) return;
  if (app.street) return street.down(e);
  const h = forTool(hit(e)),
    base = { x: e.clientX, y: e.clientY, pointer: e.pointerId, mode: null, ids: [], grab: h.point };
  if (looking()) return void (press = { ...base, view: turning() && !right ? 'turn' : 'slide' });
  if (app.detail) return void (press = base);
  const    b = h.id == null ? null : app.P[h.id],
    // a block is for lots that can be built on. Over the others a drag slides the view
    idle = !b || (app.tool === 'select' && !movable(h.id)) || ((app.tool === 'building' || app.tool === 'deck') && b.cell && !b.build) || (app.tool === 'merge' && !!b.cell !== onLots()),
    mode = idle ? null : MODE[app.tool];
  mark('hover', null);
  press = { ...base, id: h.id, lot: h.lot, at: h.at, mode: mode || null, ids: [h.id] };
  if (app.tool === 'stand') aimAt(isMass(h.id) ? null : h.at);
  // the view holds still while a mass is held, or lots are being covered
  app.ctl.enabled = !mode;
  if (mode) settle();
  if (mode === 'cover') preview(press.ids, app.tool, press.at);
  if (app.tool === 'park' && mode) preview(press.ids, 'park');
  else if (mode === 'gather' || mode === 'paint') gathered();
  if (mode === 'cut' && !angled()) showCut(tapCut(h.id, h.at), tall(app.P[h.id]));
}

/** Takes back whatever is going on. */
function stop() {
  if (press && press.on) letGo(false);
  if (press) app.ctl.enabled = true;
  if (press?.slid) cursor();
  press = null;
  preview(null);
  for (const m of ['cut', 'merge', 'hover']) mark(m, null);
  tag(null);
}

/** Outlines what a drag has touched so far. */
function gathered() {
  const g = around([], C.com);
  for (const i of press.ids) g.add(...designOutline(app.P[i], { color: C.join, px: 4 }).children);
  mark('merge', g);
  if (app.tool !== 'merge') return;
  const n = press.ids.length,
    v = n > 1 && tryOut({ do: 'merge', ids: press.ids }),
    b = v && v.P[press.id],
    first = app.P[press.id];
  // what they become, before it is let go
  if (b && !b.cell) showGhost(b);
  tag(
    b ? `${n} ${onLots() ? 'lots' : b.deck ? 'decks' : 'buildings'} become one\n${onLots() ? ZONES[b.zone].short : `${b.floors} ${b.deck ? 'levels' : 'floors'}`}, ${sizeText(shapeOf(b))}` : `${kindOf(first)}\nDrag to the one beside it`,
    middle(shapeOf(first)),
    tall(first),
  );
}
/** Why two can't be merged, in words. */
const WHY = {
  apart: 'They are not side by side.',
  type: 'A building and parking do not merge. Switch one of them on its card first.',
  level: 'One of them stands on a deck.',
  between: 'Something else stands between them.',
  kept: 'That lot is protected.',
  zone: 'Nothing is built in that zone.',
  home: 'A single family home stays by itself. Change its type on the card first.',
};
const why = (i, j) => (app.P[i].held || app.P[j].held ? safe(app.P[i].held ? app.P[i] : app.P[j]) : app.P[i].cell !== app.P[j].cell ? (onLots() ? 'Pick a lot.' : 'There is no building there.') : WHY[whyNot(app.state, i, j)]);
/** Merges, says what became of it, and waits for one more to add. */
function mergeNow(ids) {
  if (!change({ do: 'merge', ids }, { pick: true })) return false;
  if (app.tool === 'merge' && app.sel != null && neighbors(app.state, app.sel).some((i) => !!app.P[i].cell === onLots())) join(true);
  return true;
}

function move(e) {
  if (app.street) return street.move(e);
  if (!press || e.pointerId !== press.pointer) return;
  const far = Math.hypot(e.clientX - press.x, e.clientY - press.y) > SLOP;
  if (!press.mode) return void (press.view !== 'turn' && (press.slid || far || looking()) && slide(e));
  if (press.mode === 'move') {
    if (!press.on) {
      if (!far) return;
      lift();
    }
    return drag(e);
  }
  if (press.mode === 'cut') {
    if (!far) return;
    const to = onGround(e, press.grab.y);
    if (!to) return;
    press.cut = cutFor([press.at, to]);
    return showCut(press.cut, press.grab.y);
  }
  const { id } = forTool(hit(e));
  if (id == null || press.ids.includes(id)) return press.mode === 'gather' && press.no != null && ((press.no = null), gathered());
  if (press.mode === 'paint') {
    press.ids.push(id);
    return app.tool === 'park' ? preview(press.ids, 'park') : gathered();
  }
  if (press.mode === 'gather') {
    if (press.no === id) return;
    if (!!app.P[id].cell !== onLots() || !press.ids.some((i) => neighbors(app.state, i).includes(id))) {
      // it says why not, right where the pointer is
      press.no = id;
      return tag(`Can't merge these\n${why(press.ids[press.ids.length - 1], id)}`, middle(shapeOf(app.P[id])), tall(app.P[id]));
    }
    press.no = null;
    press.ids.push(id);
    return gathered();
  }
  const ids = [...press.ids, id],
    // the first one may have this type already, and then the block on it just grows
    [size, was] = [ids, press.ids].map((l) => {
      const v = tryOut(block(l, app.tool, press.at)),
        b = v ? v.P[v.made[0]] : app.P[press.id];
      return b.cell ? 0 : area(groundOf(b));
    });
  // a lot across the street can't be covered by the same one
  if (size < was + 100) return;
  press.ids = ids;
  preview(ids, app.tool, press.at);
}

function up(e) {
  if (app.street) return street.up(e, SLOP) && fromStreet(e);
  if (!press || e.pointerId !== press.pointer) return;
  if (press.on) return letGo(true);
  const p = press,
    far = p.slid || Math.hypot(e.clientX - p.x, e.clientY - p.y) > SLOP;
  stop();
  if (p.view) return;
  if (p.mode === 'cover') return drop(p.ids, app.tool, p.at);
  if (angled() && !far) return cutPoint(e, p);
  if (p.mode === 'cut') {
    app.cut.from = null;
    hint();
    return makeCut(far ? p.cut : tapCut(p.id, p.at), far ? null : p.lot);
  }
  if (app.tool === 'park' && p.mode) return drop(p.ids, 'park');
  if (p.mode === 'paint') {
    if (change({ do: 'zone', ids: p.ids, to: app.paint })) return;
    select(onLots() ? p.id : standing(app.P, p.id), p.id);
    if (app.P[p.id].kept) say(safe(app.P[p.id]));
    return;
  }
  if (p.mode === 'gather') {
    // a tap on one, then on the one next to it, does the same as a drag over both. The next tap adds one more
    if (p.ids.length > 1) return void mergeNow(p.ids);
    if (app.sel != null && app.joining && app.sel !== p.id) {
      if (mergeNow([app.sel, p.id])) return;
      if (!far) say(`Can't merge these. ${why(app.sel, p.id)}`);
    }
    if (far && p.no != null) return say(`Can't merge these. ${why(p.id, p.no)}`);
    select(p.id, p.lot);
    if (neighbors(app.state, p.id).some((i) => !!app.P[i].cell === onLots())) join(true);
    else say('There is nothing beside it to merge with.');
    return;
  }
  if (far) return;
  if (app.detail) return pickFloor(hit(e));
  const { id, lot } = forTool(hit(e));
  if (app.tool === 'merge') return say(`${onLots() ? 'There is no lot' : 'There is no building'} there. ${onLots() ? 'Pick Edit buildings on the Build tab to merge those.' : 'Pick Edit lots on the Build tab to merge lots.'}`);
  if (app.tool === 'cut') return makeCut(null, hit(e).lot);
  if (app.tool === 'stand') return stand(e);
  if (app.tool === 'label') return putLabel(hit(e).at);
  // the tap was on a lot that can't be built on
  if ((app.tool === 'building' || app.tool === 'deck') && id != null) return drop([id], app.tool, p.at);
  if (app.tool === 'erase') {
    if (isMass(id)) erase(id);
    else if (app.P[lot]?.held) say(safe(app.P[lot]));
    else if (isGreen(id)) eraseGreen(id);
  } else if (id != null && app.P[id].cell) select(onLots() ? id : standing(app.P, id), id);
  else select(id, lot);
}

/** Goes down to the sidewalk or the street that was tapped. */
function stand(e) {
  const { id, point, at } = hit(e);
  aimAt(null);
  if (isMass(id) || !point || street.footing(at) === null || !street.stand(street.start(at))) return say('There is no sidewalk or street there. Tap one to stand on it.');
  select(null);
  setTool('select');
  walked();
}
/** A tap on the street picks a building, or walks to that place. */
function fromStreet(e) {
  const h = hit(e),
    { id, lot, at, point } = h;
  if (isMass(id)) {
    if (!app.detail) select(id, lot);
    else if (id === app.detail.id) pickFloor(h);
  }
  else if (at && street.holds(at, point.y)) street.stand(at);
  else if (!app.detail) select(null);
}

export function erase(id) {
  select(null);
  change({ do: 'erase', id });
}
/** The same for a park. The main one only goes after the question on its card. */
function eraseGreen(id) {
  if (app.P[id].main) return askToClear(id);
  select(null);
  change({ do: 'clearPark', id });
}

// ---- Hovering, with a mouse

let hovered = null;
/** The hand that slides the view and the arrow that turns it, where there is only the view. */
const cursor = () => (renderer.domElement.style.cursor = app.street || !looking() ? '' : turning() ? TURN : 'grab');
/** Shows what the tool would do to what is under the pointer, and how big that is. */
function look(e) {
  if (looking() && !app.street) return void cursor();
  const { id, at } = forTool(hit(e)),
    b = id == null ? null : app.P[id],
    style = renderer.domElement.style;
  if (app.street) return void (style.cursor = isMass(id) && (!app.detail || id === app.detail.id) ? 'pointer' : 'grab');
  if (app.detail) return void (style.cursor = id === app.detail.id && (!app.detail.park || b.fountain) ? 'pointer' : '');
  style.cursor = app.tool === 'stand' || app.tool === 'label' ? 'crosshair' : movable(id) ? 'grab' : app.tool === 'select' ? (isMass(id) && !onLots() ? 'pointer' : '') : b && (app.tool !== 'erase' || !b.cell || isGreen(id)) ? (app.tool === 'cut' ? 'crosshair' : 'pointer') : '';
  // the target goes where one would stand, and what is under it does not matter
  if (app.tool === 'stand') return void aimAt(isMass(id) ? null : at);
  if (app.tool === 'building' || app.tool === 'deck') return preview(b && (!b.cell || b.build) ? [id] : null, app.tool, at);
  if (app.tool === 'park') return preview(b ? [id] : null, 'park');
  if (angled()) {
    const { from } = app.cut,
      to = from && onGround(e, from.y);
    return to ? showCut(cutFor([from.at, to]), from.y) : undefined;
  }
  if (app.tool === 'cut') {
    if (b && !!b.cell === onLots()) return showCut(tapCut(id, at), tall(b));
    showCut(null);
    return b && tag(NOTHING(), middle(shapeOf(b)), tall(b));
  }
  if (app.tool === 'label') return;
  const key = b ? `${id} ${app.tool} ${app.sel}` : null;
  if (key === hovered) return;
  hovered = key;
  const show = b && (app.tool !== 'erase' || !b.cell || isGreen(id)) && (app.tool !== 'merge' || !!b.cell === onLots()) && id !== app.sel;
  // a building is outlined, and a lot is filled in too, so it is clear which of the two it is
  const g = show && designOutline(b.cell ? { ...b, foot: shapeOf(b) } : b, { color: b.cell ? C.lots3d : C.meas });
  if (show && b.cell) g.add(...tint(shapeOf(b), C.lots3d).children);
  mark('hover', g || null);
  tag(show ? `${kindOf(b)}\n${sizeText(shapeOf(b))}\n${Math.round(area(shapeOf(b))).toLocaleString('en-US')} sq ft` : null, show && middle(shapeOf(b)), show ? tall(b) : 0);
}

function hover() {
  let last = null;
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons || press) return;
    if (!last)
      requestAnimationFrame(() => {
        if (!press && last) look(last);
        last = null;
      });
    last = last_ = e;
  });
  renderer.domElement.addEventListener('pointerleave', () => {
    last = null;
    if (!press) clear();
  });
}
let last_ = null;
export const WAYS = ['across', 'turn', 'angle'];
/** How a tap cuts: straight across, square to that, or at an angle between two taps. */
export function cutWay(way) {
  app.cut = { way, from: null };
  stop();
  hint();
  if (last_ && app.tool === 'cut') look(last_);
}
/** Takes away what hovering shows, for when the board or the tool changes under the pointer. */
export function clear() {
  hovered = null;
  app.cut.from = null;
  aimAt(null);
  if (!press) (stop(), cursor());
}

export function init() {
  // ahead of the camera's own listeners, which are on the canvas
  stage.addEventListener('pointerdown', down, true);
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', stop);
  hover();
  addEventListener('keydown', (e) => {
    // the arrows of a menu or of the time stay with it
    if (app.street && !e.target.closest?.('input, select, textarea') && street.key(e.key)) return e.preventDefault();
    if ((e.key === 'r' || e.key === 'R') && free(e) && plain(e) && app.tool === 'cut') cutWay(WAYS[(WAYS.indexOf(app.cut.way) + 1) % WAYS.length]);
    if (e.key === 'Escape') {
      if (press && press.mode) stop();
      else if (app.cut.from) (clear(), hint());
      else if (looking()) setTool('select');
      else if (app.detail) leave();
      else if (app.tool !== 'select') setTool('select');
      else if (app.joining) join(false);
      else select(null);
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && free(e) && !app.street && !app.detail) {
      if (isMass(app.sel)) erase(app.sel);
      else if (isGreen(app.sel)) eraseGreen(app.sel);
    }
  });
}

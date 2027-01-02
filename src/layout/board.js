/*
 * Pure: the board after every change. Lots are cells that stay where they are. Buildings and parking are masses that
 * stand on them. A change is a small object like { do: 'cut', id, line }, and step() gives the next state of the board.
 * Changes that make no sense are skipped. In ft, in the design's own axes.
 *
 * It opens with a plain block on every lot that has a rule: the lot's own shape, at the zone's starting floors. fill is
 * true for such a block for as long as nobody changes it, and it goes along with its lot. Its style, or the facade of a
 * deck and the place where cars drive in, is only a look, so it keeps going along when that is all that changed, and the block
 * that takes its place keeps the look. The masses of the Blender model are off the board until they are asked for.
 *
 * Every lot and mass has one number: first the masses in the Blender model, then the lots in the plan, then whatever is
 * made, in order. into is undefined for what is on the board, null for what is gone, and a number for a part of another one.
 */
import { DECK_FACADES, PARKING_FRONTS, SLAT_GAPS, SLAT_LOOKS, SLAT_SHOWS, SLAT_STUFF, SLAT_WIDTHS, SLATS, STYLES, withFront, withSlats } from '../look/facade.js';
import { ROOFS } from '../look/roofs.js';
import { changeRule, limitsIn, newIn, planRules, ruleIn, ZONES } from '../rules/zones.js';
import { common, join, meets, minus, overlap, polyArea, sweep } from './clip.js';
import { addFloor, combine, floorsFor, groundOf, inside, landing, LEAST, match, MOST_FLOORS, ON_STAY, parkingArea, pull, put, rampOf, recount, removeFloor, restacked, roofOf, setFloors, shift, spacesIn } from './edits.js';
import { fits, nudge } from './fit.js';
import { dress, floorsOf, moveWall, strip, wallAt } from './form.js';
import { isPark } from './garden.js';
import { canDrive, hasGate } from './gate.js';
import { PART } from './garage.js';
import { RAMPS } from './ramps.js';
import { HOME, homeFloors, homeOn, HOME_LOOKS } from './homes.js';
import { PARKS, STARTS, startsWith } from './parks.js';
import { between, bounds, boxIn, cutBy, linesOf, turned } from './shape.js';
import { freed, mainNow, MAINS, ownUses, stacked, stackFits, stackOf, useOn, USES } from './uses.js';

const SLIVER = 25; // sq ft
const HALF = 0.5; // share of a lot under a building that is too much for a new one to take its place
const FREE = 0.75; // share of a lot that has to be free to count as an open lot
const ON_LOT = 0.2; // share of a lot, or of a mass, that counts as standing on it. Same as tools/build_design.py
const MOST_PARTS = 20;
const TEXT = 40; // letters on a label
const WIDE = 60; // ft. Two buildings on one block this far apart can still become one, with the ground between them
const ONTO = 0.25; // share of a mass that has to lie over another one for the two to become one

const sum = (list) => list.reduce((a, b) => a + b, 0);
const area = (polys) => sum(polys.map(polyArea));
const isParking = (b) => !!(b.deck || b.lot);
const here = (b) => !!b && b.into === undefined;
const isMass = (b) => here(b) && !b.cell;
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const lacking = (b, keys) => Object.fromEntries(Object.entries(b).filter(([k]) => !keys.includes(k)));

/** A value worked out once for an object, for as long as that object is around. */
const once = (fn) => {
  const known = new WeakMap();
  return (k) => {
    if (!known.has(k)) known.set(k, fn(k));
    return known.get(k);
  };
};
const boxOf = once((poly) => bounds([poly]));
const areaOf = once(area);
const apart = (a, b) => a[0] >= b[2] || b[0] >= a[2] || a[1] >= b[3] || b[1] >= a[3];

/** The board with the lots of the plan and nothing on them. */
export function start(board) {
  const { plan, lots, usual } = board,
    first = [
      ...plan.map((b) => ({ ...b, ids: [b.id], spaces: isParking(b) ? spacesIn(b, usual.perSpace) : undefined, perSpace: b.stalls ? parkingArea(b) / b.stalls : undefined })),
      ...lots.map((l) => ({ ...l, ids: [l.id] })),
    ];
  return {
    board,
    things: first.map((b) => (b.cell ? b : { ...b, into: null })),
    first, // the lots as in the plan, and the masses as in the Blender model
    main: lots.find((l) => l.main)?.id,
    parkGone: false, // the main park is protected until it is cleared
    rules: planRules(),
    hold: true, // new floors stay within the zone's numbers
    homeSize: null, // the average size of a home in sq ft, which only the user can say
    filled: false, // lots follow the rules: one that gets a zone with a rule gets its block too
    empty: true,
    loaded: false, // the Blender design is on the board
    lines: {}, // a new one for every change to the lot lines
    labels: [], // names that the user put on the board: { id, text, at }
    made: [], // what the last change made or changed
    t2: false, // T2 lots work like all others. On a board from before 2027-01-02 they do once it is changed again
  };
}
/** The board as it opens. */
export const opening = (board) => step(start(board), { do: 'fill' });

// ---- What is where

/** A mass where it was moved to. Its own shape is kept as drawn, so a later change still fits it. */
const inPlace = once((b) =>
  b.at && (b.at[0] || b.at[1])
    ? { ...b, ...(b.gate && { gate: b.gate.map((v, i) => v + b.at[i]) }), ...(b.rampAt && { rampAt: b.rampAt.map((v, i) => v + b.at[i]) }), foot: b.foot && shift(b.foot, b.at), ramp: b.ramp && b.ramp.map((v, i) => (i < 4 ? v + b.at[i % 2] : v)), layers: b.layers.map((l) => ({ ...l, polys: shift(l.polys, b.at) })) }
    : b,
);
const massesIn = once((things) => {
  const list = things.filter(isMass).map(inPlace);
  return list.map((b) => {
    const d = landing(list, b);
    return d ? { ...b, up: d.H, under: d.id } : b;
  });
});
const masses = (S) => massesIn(S.things);
const cellsIn = once((things) => things.filter((b) => b.cell && here(b)));
const cells = (S) => cellsIn(S.things);
const find = (S, id) => masses(S).find((b) => b.id === id);
/** The outlines on the ground of every mass but some. What stands on a deck is not on the ground. */
const grounds = (S, but = []) => masses(S).flatMap((b) => (b.up || but.includes(b.id) ? [] : groundOf(b)));

const stood = new WeakMap();
/** The lots under a mass, with the ground they share: [[lot, sq ft], ...]. The biggest comes first. */
function under(S, b) {
  const key = isParking(b) ? b.foot : b.layers,
    was = stood.get(key);
  if (was && was.lines === S.lines) return was.list.map(([id, a]) => [S.things[id], a]);
  const g = groundOf(b),
    box = bounds(g),
    list = cells(S)
      .filter((c) => c.foot.some((p) => !apart(boxOf(p), box)))
      .map((c) => [c, overlap(g, c.foot)])
      .filter(([, a]) => a > SLIVER)
      .sort((p, q) => q[1] - p[1]);
  stood.set(key, { lines: S.lines, list: list.map(([c, a]) => [c.id, a]) });
  return list;
}

/** The zone that most of a mass stands in, and the original lots it stands on. */
function place(S, b) {
  const list = under(S, b),
    own = area(groundOf(b)),
    on = list.filter(([c, a]) => a > ON_LOT * Math.min(own, areaOf(c.foot))).map(([c]) => c),
    by = {};
  for (const [c, a] of list) by[c.zone] = (by[c.zone] || 0) + a;
  return {
    zone: Object.keys(by).sort((p, q) => by[q] - by[p])[0],
    on: [...new Set(on.flatMap((c) => c.on))],
    cells: on.map((c) => c.id),
    transect: b.made || b.at ? undefined : b.transect,
    park: list.some(([c]) => c.park) || undefined,
  };
}

/** The name of the place a lot is, such as School: for as long as its zone is not one that is built on. Nothing for a plain lot. */
export const placeOf = (c) => (c.name !== 'Lot' && !ZONES[c.zone]?.build ? c.name : undefined);

/** The main park, for as long as it is not cleared, and the school fields always. Nothing is put on it, and it is not cut, joined or given a zone. */
const kept = (S, c) => (c.main ? !S.parkGone : !!c.kept);
/** Whether a lot stays in its zone, as the ones in T2 did in changes from before they worked like all others. */
const stuck = (S, c) => !!ZONES[c.zone].fixed && !S.t2;
/** The same board, with T2 lots that work like all others. */
export const opened = (S) => (S.t2 ? S : { ...S, t2: true });
/** A lot can be built on when its zone holds buildings or decks, or was given a height, and in the parks along Sunrise. */
const buildable = (S, c) => !kept(S, c) && !!(ZONES[c.zone].build || (ZONES[c.zone].fixed && S.t2) || ruleIn(S.rules, c.zone) || c.park || c.main);

const lands = new WeakMap();
/** All ground that can be built on, up to the street edge: the lots that can be built on, joined where they meet. */
function landOf(S) {
  const list = cells(S).filter((c) => buildable(S, c)),
    key = list.map((c) => c.id).join();
  if (!lands.has(S.lines)) lands.set(S.lines, new Map());
  const known = lands.get(S.lines);
  if (!known.has(key)) known.set(key, list.length ? join(list.flatMap((c) => c.foot)) : []);
  return known.get(key);
}

const left = new WeakMap();
/** The ground of a lot that nothing stands on. */
function freeIn(c, list) {
  const on = list.filter((p) => c.foot.some((q) => !apart(boxOf(p), boxOf(q)))),
    was = left.get(c.foot);
  if (was && same(was.on, on)) return was.free;
  const free = on.length ? minus(c.foot, on).filter((p) => polyArea(p) > SLIVER) : c.foot;
  left.set(c.foot, { on, free });
  return free;
}

const drawn = new WeakMap();
/** The lot lines around a lot, without what is under one building. */
function linesSeen(c, list) {
  const on = list.filter((g) => g.some((p) => c.foot.some((q) => !apart(boxOf(p), boxOf(q))))),
    was = drawn.get(c.foot);
  if (was && same(was.on, on)) return was.lines;
  const lines = linesOf(c.foot, on);
  drawn.set(c.foot, { on, lines });
  return lines;
}
const groundsOf = once((things) => massesIn(things).filter((b) => !b.up).map(groundOf));

/** Everything on the board, by number, with the zone and the lots under each mass and the free ground on each lot. */
export function show(S) {
  const P = S.things.map((b) => b),
    list = grounds(S);
  for (const b of masses(S)) {
    const at = place(S, b);
    P[b.id] = { ...b, ...at, changed: S.things[b.id] !== S.first[b.id], min: b.at || !b.min ? nearest(S, b) : b.min, rule: ruleOn(S, { ...b, ...at }) };
  }
  const over = groundsOf(S.things);
  for (const c of cells(S)) {
    const build = buildable(S, c);
    P[c.id] = { ...c, build, kept: kept(S, c) || undefined, free: build ? freeIn(c, list) : [], lines: linesSeen(c, over), rule: ruleIn(S.rules, c.zone) };
  }
  return { P, rules: S.rules, hold: S.hold, homeSize: S.homeSize, cleared: S.empty, loaded: S.loaded, parkGone: S.parkGone, labels: S.labels, made: S.made };
}
/** The walk from the closest lot it stands on. */
const nearest = (S, b) => under(S, b).reduce((m, [c]) => (m === undefined ? c.min : m), undefined);

// ---- The plan's rules

/** The rule where a mass stands: { least, most, start }. A single family home has numbers of its own in every zone. On a lot marked for a deck, the zone in the model decides. */
const ruleOn = (S, b) => (isParking(b) || b.home ? undefined : ruleIn(S.rules, b.zone) || (b.zone === 'deck' ? ruleIn(S.rules, b.transect) : undefined));

/** The number of floors that a mass may get. A building outside its zone's numbers can only come closer to them. */
export function floorsAllowed(b, n, hold) {
  const to = floorsFor(b, n);
  if (!hold || !b.rule || isParking(b)) return to;
  return Math.min(Math.max(b.rule.most, b.floors), Math.max(Math.min(b.rule.least, b.floors), to));
}

/** Whether a lot gets a block when the board is filled: it has a rule, or is for a deck, and no building that stays is in the way. */
const filling = (S, c) =>
  buildable(S, c) && !!ZONES[c.zone].build && (c.zone === 'deck' || !!ruleIn(S.rules, c.zone)) && !S.board.stays.some((s) => !s.main && stands(s, c));
/** True when a building that stays covers a fair part of a lot, or so much of it is there that a block would take it down. */
const stands = (s, c) => {
  const a = overlap(s.ground, c.foot);
  return a > ON_STAY * areaOf(s.ground) || a > ON_LOT * areaOf(c.foot);
};

/** The plain block of a lot: the lot's own shape, at the floors or levels that its zone starts with. No zone in the plan has a setback. */
const block = (S, id, c) =>
  tidy({
  ...put({ id, ids: [id], name: '', open: true, floors: 0, H: 0, foot: c.foot, layers: [], made: true }, c.zone === 'deck' ? 'deck' : 'building', S.board.usual, { zone: c.zone }, S.rules),
  auto: true,
  fill: c.id,
});
/** A deck has its ramp opening, and a building has none. */
function tidy(b) {
  const ramp = rampOf(b);
  return String(ramp) === String(b.ramp) ? b : { ...b, ramp };
}

/**
 * After a change to the plan: the blocks that nobody changed go along with their lots, and a lot that gets a zone with a
 * rule gets a block. was: the board before. wants: whether a lot gets a block when it had none. Buildings that were put
 * there by hand only follow with their floors.
 */
function follow(S, was, wants = (c) => was.things[c.id]?.zone !== c.zone || !ruleIn(was.rules, c.zone)) {
  if (S.filled) {
    const things = [...S.things],
      mine = new Map(things.filter((b) => here(b) && b.fill !== undefined).map((b) => [b.fill, b])),
      moved = (c) => was.things[c.id] !== c || (was.parkGone !== S.parkGone && c.main),
      ruled = (c) => JSON.stringify(was.rules[c.zone]) !== JSON.stringify(S.rules[c.zone]);
    const todo = cells(S).filter((c) => moved(c) || ruled(c));
    // a block goes when its lot changed or is gone. What stays in the way of a new one is only what was made by hand
    for (const [i, b] of mine) if (!here(things[i]) || todo.includes(things[i])) things[b.id] = { ...things[b.id], into: null };
    const hand = grounds({ ...S, things: [...things] });
    for (const c of todo) {
      const b = mine.get(c.id);
      if (!(b || wants(c)) || !filling(S, c) || overlap(hand, c.foot) > SLIVER) continue;
      const id = b ? b.id : things.length;
      things[id] = { ...block(S, id, c), ...looksOf(b) };
    }
    S = { ...S, things };
  }
  const things = [...S.things];
  for (const b of masses(S)) {
    if (!b.made || b.fill !== undefined) continue;
    const own = things[b.id],
      r = ruleOn(S, { ...b, ...place(S, b) }),
      n = b.auto ? (b.deck ? S.rules.deck.start : r && r.start) : S.hold && r ? Math.min(r.most, Math.max(r.least, b.floors)) : undefined;
    if (n && n !== b.floors) things[b.id] = setFloors(own, n, S.board.usual);
  }
  return { ...S, things };
}

// ---- Changes

const next = (S, set, o = {}) => {
  const things = [...S.things];
  // a block that somebody changed no longer goes along with its lot
  for (const b of set) things[b.id] = b.cell ? b : tidy(b.fill === undefined ? b : { ...b, fill: undefined });
  return { ...S, things, made: set.filter(here).map((b) => b.id), ...o };
};
/** The shape where it stands now, with nothing left to go back to. */
const settled = (b) => stay(inPlace(b));
/** The same for a mass that is in its place already. */
const stay = (b) => ({ ...b, up: undefined, under: undefined, at: b.at && [0, 0], was: undefined, base: undefined, turned: undefined, stalls: undefined });

const holds = (polys, at) => !!at && polys.find((p) => overlap([p], [[[[at[0] - 1, at[1] - 1], [at[0] + 1, at[1] - 1], [at[0] + 1, at[1] + 1], [at[0] - 1, at[1] + 1]]]]) > 1);
const biggest = (polys) => polys.reduce((m, p) => (!m || polyArea(p) > polyArea(m) ? p : m), null);

/** The gaps between lots or masses, as far as they can be built on. */
const gaps = (S, list, wide) => common(list.flatMap((a, i) => list.slice(i + 1).flatMap((b) => between(a, b, wide) || [])), landOf(S));

/**
 * The ground that a new mass gets on some lots, and what has to go for it. One small building on a lot makes room. Where
 * more stands, or something bigger, that stays and the rest of the lot is used. at: the point that was tapped.
 */
function roomOn(S, list, at) {
  const feet = list.flatMap((c) => c.foot),
    onGround = masses(S).filter((b) => !b.up),
    gone = [];
  for (const c of list) {
    const on = onGround.map((b) => [b, overlap(groundOf(b), c.foot)]).filter(([, a]) => a > SLIVER),
      mine = on.filter(([b]) => overlap(groundOf(b), feet) > HALF * area(groundOf(b)));
    if (mine.length === 1 && sum(on.map(([, a]) => a)) < HALF * area(c.foot)) gone.push(mine[0][0].id);
  }
  const others = grounds(S, gone),
    free = minus(list.length > 1 ? join([...feet, ...gaps(S, list.map((c) => c.foot))]) : feet, others).filter((p) => polyArea(p) > LEAST),
    foot = holds(free, at) || biggest(free);
  return foot && { foot: [foot], gone };
}

/** The plain block that still goes along with a lot. */
const blockOn = (S, id) => S.things.find((b) => b.fill === id && here(b));

/** A new building or parking on some ground. fit: 'box' puts the biggest straight box on it, and nothing else fills it. */
function make(S, id, foot, as, fit) {
  const box = fit === 'box' ? boxIn(foot) : null,
    ground = box ? [box] : foot,
    bare = { id, ids: [id], name: '', open: true, floors: 0, H: 0, foot: ground, layers: [], made: true },
    at = place(S, bare),
    b = put({ ...bare, park: at.park }, as, S.board.usual, at, S.rules);
  return { ...b, min: undefined, auto: true, box: box ? turned(box) : undefined, park: undefined };
}

/** The lot that a small building gives up when something new is dropped on it, or nothing. */
function seat(S, b) {
  const [c, a] = under(S, b)[0] || [];
  if (!c || b.up || !buildable(S, c) || a < HALF * area(groundOf(b))) return undefined;
  const all = masses(S).filter((m) => !m.up && overlap(groundOf(m), c.foot) > SLIVER);
  return all.filter((m) => overlap(groundOf(m), c.foot) > HALF * area(groundOf(m))).length === 1 && sum(all.map((m) => overlap(groundOf(m), c.foot))) < HALF * area(c.foot) ? c : undefined;
}

/** Lots that hang together, starting from the first one. */
function linked(list) {
  const out = list.slice(0, 1);
  for (let more = list.slice(1); ; ) {
    const c = more.find((d) => out.some((e) => between(d.foot, e.foot)));
    if (!c) return out;
    out.push(c);
    more = more.filter((d) => d !== c);
  }
}

/** A new building at the floors that came along with it, where its zone has no rule that says how many. */
const started = (S, b, n) => (Number.isInteger(n) && n > 0 && !isParking(b) && !ruleOn(S, { ...b, ...place(S, b) }) ? setFloors(b, n, S.board.usual) : b);

function drop(S, { ids, as, fit, at, n }) {
  if (!Array.isArray(ids) || (as !== 'building' && as !== 'deck')) return S;
  const found = ids.map((i) => S.things[i]).filter(here);
  if (!found.length || !here(S.things[ids[0]])) return S;
  const on = found.map((b) => (b.cell ? b : (isParking(b) !== (as === 'deck') && ids.length < 2 ? undefined : seat(S, find(S, b.id))) || b));
  if (!on[0].cell || on.some((b) => !b.cell)) {
    // the other type in place of what is there, then one block over all of them
    let T = S;
    for (const b of on) if (!b.cell) T = switchTo(T, b.id, as);
    const first = on.find((b) => !b.cell);
    T = merge(T, [first.id, ...on.filter((b) => b !== first).map((b) => b.id)]);
    return T === S ? S : { ...T, made: [first.id] };
  }
  const list = linked([...new Set(on.filter((c) => c.cell && buildable(S, c)))]),
    room = list[0] === on[0] && roomOn(S, list, at);
  if (!room) return S;
  const id = S.things.length,
    T = next(S, room.gone.map((i) => ({ ...S.things[i], into: null })));
  return next(T, [started(T, make(T, id, room.foot, as, fit), n)]);
}

/** A building where parking is, or parking where a building is, on the same ground. */
function switchTo(S, id, as) {
  const b = S.things[id],
    w = find(S, id),
    c = put(b, as, S.board.usual, { ...w, ...place(S, w) }, S.rules);
  // a building on the roof has to come off first
  if (c === b || onRoof(S, id).length) return S;
  // the old one comes back where this one stands
  if (c === b.turned) return next(S, [c.at === b.at ? c : { ...c, at: b.at }]);
  return next(S, [{ ...c, auto: !!c.made }]);
}

/** Cuts a lot or a mass along a line. The biggest part keeps its number and the others get new ones. */
function cut(S, id, parts) {
  const b = S.things[id];
  if (b.home || !parts || parts.length < 2 || parts.some((p) => area(p) < LEAST)) return S;
  parts = [...parts].sort((p, q) => area(q) - area(p));
  const ids = parts.map((_, i) => (i ? S.things.length + i - 1 : id));
  if (b.cell) {
    if (kept(S, b)) return S;
    const filled = !!blockOn(S, id);
    // the fountain and the gazebo stay with the biggest part
    return follow(next(S, parts.map((foot, i) => ({ ...b, id: ids[i], ids: [ids[i]], foot, cut: true, ...(i && b.fountain && { fountain: undefined }), ...(i && b.gazebo && { gazebo: undefined }) })), { lines: {} }), S, () => filled);
  }
  const w = settled(b),
    all = sum(parts.map(area)),
    root = b.part || { name: b.name, n: 1 },
    count = { ...S.parts },
    key = root.key ?? id;
  const made = parts.map((g, i) => {
    const k = i ? (count[key] = (count[key] || 1) + 1) : root.n,
      s = area(g) / all;
    return {
      ...recount({ ...w, layers: w.layers.map((l) => ({ ...l, polys: common(l.polys, g).filter((p) => polyArea(p) > SLIVER) })).filter((l) => l.polys.length) }),
      id: ids[i],
      ids: [ids[i]],
      foot: w.foot && common(w.foot, g),
      name: b.made ? b.name : `${root.name}, part ${k}`,
      part: { name: root.name, n: k, key },
      spaces: b.spaces && { n: b.spaces.n * s, about: true },
      lost: b.lost && { n: b.lost.n * s, about: true },
      box: undefined,
    };
  });
  return next(S, made, { parts: count });
}

/** Parts of the same length, across the longer way, or along it with turn. */
function evenly(polys, n, turn) {
  const a = turned(biggest(polys)),
    u = [Math.cos(a), Math.sin(a)],
    v = [-u[1], u[0]],
    reach = (d) => {
      const at = polys.flatMap((p) => p[0].map(([x, y]) => x * d[0] + y * d[1]));
      return [Math.min(...at), Math.max(...at)];
    },
    [U, V] = [reach(u), reach(v)],
    [d, e, D, E] = U[1] - U[0] >= V[1] - V[0] !== !!turn ? [u, v, U, V] : [v, u, V, U];
  let parts = [polys];
  for (let i = 1; i < n; i++) {
    const at = D[0] + ((D[1] - D[0]) * i) / n,
      line = [E[0] - 5, E[1] + 5].map((k) => [d[0] * at + e[0] * k, d[1] * at + e[1] * k]);
    parts = parts.flatMap((p) => cutBy(p, line) || [p]);
  }
  return parts;
}

/** One part for each lot that it stands on. Corners too small to stand alone, and alleys, go with the part next to them. */
function byLot(S, b) {
  const g = groundOf(b),
    on = under(S, b).map(([c]) => common(g, c.foot)),
    parts = on.filter((p) => area(p) >= LEAST),
    rest = [...on.filter((p) => p.length && area(p) < LEAST).flat(), ...minus(g, on.flat(), true)];
  if (parts.length < 2) return null;
  for (const r of rest) {
    const touch = parts.map((p) => sum([[1, 0], [-1, 0], [0, 1], [0, -1]].map((d) => overlap(shift([r], d), p))));
    const i = touch.indexOf(Math.max(...touch));
    parts[i] = join([...parts[i], r]);
  }
  return parts;
}

/** The ground of a mass, or what is free on a lot. */
const ownGround = (S, b) => (b.cell ? freeIn(b, grounds(S)) : groundOf(b));

/** Joins lots, or masses, into the first one. A mass also takes in an open lot beside it. */
function merge(S, ids) {
  if (!Array.isArray(ids) || ids.length < 2) return S;
  let T = S;
  for (let todo = ids.slice(1); ; ) {
    const a = T.things[ids[0]];
    if (!here(a)) return S;
    const j = todo.find((i) => i !== a.id && here(T.things[i]) && canMerge(T, a.id, i));
    if (j === undefined) return T === S ? S : { ...T, made: [a.id] };
    todo = todo.filter((i) => i !== j);
    T = joinTwo(T, a, T.things[j]);
  }
}

/** Whether two can become one: they are side by side, on the same level, and not a lot with a mass to take into it. */
const canMerge = (S, i, j) => whyNot(S, i, j) === null;

/**
 * Why two can not become one, or null when they can: 'kept' for the main park and the school fields, 'zone' for a lot in a zone that stays or that
 * is not built on, 'type' for a building and parking, 'home' for a single family home, 'level' for one that stands on a deck, 'apart' when they are not side
 * by side on one block, and 'between' when something else stands there.
 */
export function whyNot(S, i, j) {
  const [a, b] = [i, j].map((k) => (S.things[k].cell ? S.things[k] : find(S, k)));
  if (a.cell) {
    if (!b.cell) return 'type';
    if (kept(S, a) || kept(S, b)) return 'kept';
    // a lot in a zone that stays only becomes one with a lot in the same zone
    if (a.zone !== b.zone && (stuck(S, a) || stuck(S, b))) return 'zone';
    return between(a.foot, b.foot) ? null : 'apart';
  }
  if (b.cell && kept(S, b)) return 'kept';
  if (b.cell && !buildable(S, b)) return 'zone';
  // a home is for one family, so it stays by itself
  if (a.home || b.home) return 'home';
  if (b.cell ? a.up : a.under !== b.under) return 'level';
  const g = ownGround(S, b);
  if (!g.length) return 'between';
  const alley = between(groundOf(a), g),
    wide = !alley && !a.up && !b.cell && bridge(S, a, b);
  if (!alley && !wide) return 'apart';
  // a building and parking stay apart. One of them can be switched first
  if (!b.cell && isParking(a) !== isParking(b)) return 'type';
  // nothing else stands in the alley between them
  return links(wide || minus(alley, a.up ? [] : grounds(S, [a.id, b.id]), true), groundOf(a), g) ? null : 'between';
}
const links = (strips, a, b) => strips.some((s) => meets(s, a) && meets(s, b));
/** The ground between two masses on one block that are further apart than an alley, or nothing when a street runs there. */
function bridge(S, a, b) {
  const land = gaps(S, [groundOf(a), groundOf(b)], WIDE);
  return links(land, groundOf(a), groundOf(b)) && minus(land, grounds(S, [a.id, b.id]), true);
}

function joinTwo(S, a, b) {
  if (a.cell) {
    const filled = blockOn(S, a.id) || blockOn(S, b.id),
      strips = common(between(a.foot, b.foot), S.board.blocks);
    return follow(next(S, [{ ...a, foot: join([...a.foot, ...b.foot, ...strips]), on: [...new Set([...a.on, ...b.on])], ids: [...a.ids, ...b.ids], cut: true }, { ...b, into: a.id }], { lines: {} }), S, () => !!filled);
  }
  const A = settled(a),
    B = b.cell ? { ...b, foot: ownGround(S, b), open: true } : settled(b),
    others = grounds(S, [a.id, b.id]),
    near = a.up || b.cell || between(groundOf(A), groundOf(B)),
    strips = near ? minus(a.up ? between(groundOf(A), groundOf(B)) : gaps(S, [groundOf(A), groundOf(B)]), others, true) : bridge(S, A, B),
    c = { ...combine(A, B, strips, S.board.usual), id: a.id, part: undefined, box: undefined, min: undefined };
  // the look of its parking comes along with it
  if (b.slats && !b.deck && !stackOf(a)?.parking && stackOf(b)?.parking) Object.assign(c, { front: b.front, ...Object.fromEntries(SLAT_LOOKS.filter((k) => b[k] !== undefined).map((k) => [k, b[k]])) });
  return next(S, b.cell ? [c] : [c, { ...b, into: a.id }]);
}

/** What stands on the roof of a deck. */
const onRoof = (S, id) => masses(S).filter((m) => m.under === id);
/** What goes along when a deck is moved: what stands on its roof, and the homes that are drawn along it. */
const along = (S, b) => {
  const spot = (m) => String(m.at || [0, 0]);
  return isParking(b) ? masses(S).filter((m) => m.id !== b.id && (m.under === b.id || (m.along === b.id && spot(m) === spot(b)))) : [];
};

/** Whether a move ends over another mass of the same type, so the two become one. */
function onto(S, b, at) {
  const list = masses(S).filter((m) => m.id !== b.id && m.under === b.under && isParking(m) === isParking(b)),
    own = area(at);
  return list.map((m) => [m, overlap(at, groundOf(m)) / Math.min(own, area(groundOf(m)))]).filter(([, s]) => s > ONTO).sort((p, q) => q[1] - p[1])[0]?.[0];
}

/**
 * Where a mass ends up when it is let go after a move: { by, under, onto }. by is the move that it really makes, so that
 * it stands on lots and off everything else. under: the deck it stands on then. onto: the mass of the same type that it
 * becomes one with. Nothing when there is no place for it near there.
 */
export function spot(S, id, by) {
  const b = find(S, id);
  if (!b) return null;
  const own = groundOf(b),
    at = shift(own, by);
  if (!isParking(b)) {
    const deck = masses(S).filter((d) => d.deck && overlap(at, roofOf(d)) > area(own) / 2).sort((p, q) => q.H - p.H)[0];
    if (deck) {
      const to = nudge(own, roofOf(deck), onRoof(S, deck.id).filter((m) => m.id !== id).flatMap(groundOf), by);
      return to && { by: to, under: deck.id };
    }
  }
  const other = onto(S, b, at);
  if (other) return { by, onto: other.id };
  const group = along(S, b),
    to = nudge([...own, ...group.filter((m) => !m.up).flatMap(groundOf)], landOf(S), grounds(S, [id, ...group.map((m) => m.id)]), by);
  return to && { by: to };
}

/** A mass moved, with everything that goes along with it. */
const slide = (S, id, by) => next(S, [find(S, id), ...along(S, find(S, id))].map(({ id: i }) => ({ ...S.things[i], at: [0, 1].map((k) => Math.round(((S.things[i].at?.[k] || 0) + by[k]) * 10) / 10) })));

/**
 * A mass that was let go over another one of its type. Side by side, they become one where they stand. Otherwise the
 * moved one is taken in where it was let go, as far as it is on lots and off everything else there.
 */
function mergeOver(S, to, id, by) {
  if (!isMass(S.things[to]) || !isMass(S.things[id])) return S;
  if (canMerge(S, to, id)) return merge(S, [to, id]);
  if (isParking(S.things[to]) !== isParking(S.things[id])) return S;
  const T = slide(S, id, by),
    w = find(T, id),
    over = [...minus(groundOf(w), landOf(T), true), ...common(groundOf(w), grounds(T, [to, id]))],
    c = w.up ? w : without(w, over),
    U = c && merge(next(T, [c]), [to, id]);
  return c && here(U.things[to]) && U.things[id].into === to ? U : S;
}

/** A mass, as it stands, without the part on some ground. Nothing when too little is left. */
function without(b, polys) {
  const w = stay(b),
    off = (g) => minus(g, polys),
    c = recount({ ...w, foot: w.foot && off(w.foot), layers: w.layers.map((l) => ({ ...l, polys: off(l.polys) })).filter((l) => l.polys.length), box: undefined, min: undefined });
  return area(groundOf(c)) < LEAST || (!isParking(c) && !c.layers.length) ? null : c;
}

/** Whether a deck still has a roof under everything that stands on it. */
const carries = (S, c) => onRoof(S, c.id).every((m) => overlap(groundOf(m), shift(roofOf(c), c.at || [0, 0])) >= 0.98 * area(groundOf(m)));

/** One side moved. Nothing else moves, and it stays off the streets and off what stands beside it. */
function stretch(S, id, side, by) {
  const b = S.things[id],
    w = find(S, id),
    deck = w.under !== undefined && find(S, w.under),
    away = (b.at || [0, 0]).map((v) => -v),
    room = deck ? roofOf(deck) : landOf(S),
    others = deck ? masses(S).flatMap((m) => (m.under === w.under && m.id !== id ? groundOf(m) : [])) : grounds(S, [id]),
    c = pull(b, side, by, shift(room, away), shift(others, away));
  return c === b || !carries(S, c) ? S : next(S, [c]);
}

/** The whole lot under a mass, or the biggest straight box in it. */
function reshape(S, id, fit) {
  const b = find(S, id),
    list = under(S, b).filter(([c, a]) => buildable(S, c) && a > ON_LOT * Math.min(area(groundOf(b)), areaOf(c.foot))).map(([c]) => c);
  if (b.up || !list.length) return S;
  const feet = linked(list),
    whole = biggest(minus(common(join([...feet.flatMap((c) => c.foot), ...gaps(S, feet.map((c) => c.foot)), ...groundOf(b)]), landOf(S)), grounds(S, [id])));
  if (!whole || (fit !== 'box' && fit !== 'lot')) return S;
  const box = fit === 'box' && boxIn([whole]),
    c = { ...restacked(settled(S.things[id]), [box || whole], S.board.usual), box: box ? turned(box) : undefined };
  return next(S, [c]);
}

/** What a building can fill: { foot, least, most, H }. foot: its lots without what else stands there. most: the floors of its zone, and H how high those are. Without a rule there is no height. */
export function envelopeOf(S, id) {
  const b = find(S, id),
    own = groundOf(b),
    deck = b.under !== undefined && find(S, b.under),
    list = under(S, b).filter(([c, a]) => buildable(S, c) && a > ON_LOT * Math.min(area(own), areaOf(c.foot))).map(([c]) => c),
    land = deck ? roofOf(deck) : list.length ? common(join([...list.flatMap((c) => c.foot), ...gaps(S, list.map((c) => c.foot)), ...own]), landOf(S)) : own,
    others = deck ? masses(S).flatMap((m) => (m.under === b.under && m.id !== id ? groundOf(m) : [])) : grounds(S, [id]),
    // what stands over a line already is part of it, so it never has to go back
    foot = join([...minus(land, others, true), ...b.layers.flatMap((l) => l.polys)]).filter((p) => overlap([p], own) > 1),
    rule = ruleOn(S, { ...b, ...place(S, b) }),
    tops = floorsOf(b).map((f) => f.y1);
  if (!rule) return { foot, least: undefined, most: undefined, H: undefined };
  const { ground, upper } = S.board.usual,
    // the floors it has, and the usual height for the rest
    H = (n) => tops[n - 1] ?? (tops.length ? tops[tops.length - 1] + (n - tops.length) * upper : ground + (n - 1) * upper);
  return { foot, least: rule.least, most: rule.most > MOST_FLOORS - 1 ? undefined : rule.most, H: rule.most > MOST_FLOORS - 1 ? undefined : H(rule.most), low: H(rule.least) };
}

/** A wall of a building or a deck moved on some of its floors, inside the envelope. */
function wall(S, b, { from, to, wall: line, by }) {
  const away = (b.at || [0, 0]).map((v) => -v),
    own = shift([[line]], away)[0][0],
    room = shift(envelopeOf(S, b.id).foot, away);
  return moveWall(b, from, to, own, by, room);
}

/**
 * A lot line moved. Out, the lot takes the ground from the lots beside it, and in, they take it. The street edge, the main park,
 * the school fields and the line between a zone that stays and another one do not move. What is left of a lot has to be worth building on, or it goes along.
 */
function line(S, a, { wall: line, by }) {
  const w = !kept(S, a) && wallAt(a.foot, line);
  if (!w || !by) return S;
  const near = cells(S).filter((c) => c !== a && !kept(S, c) && (c.zone === a.zone || !(stuck(S, c) || stuck(S, a)))),
    s = strip(line, w.n, by),
    set = [];
  let own;
  if (by > 0) {
    const from = near.filter((c) => overlap([s], c.foot) > 1),
      won = join([...a.foot, ...common([s], from.flatMap((c) => c.foot))]).filter((p) => overlap([p], a.foot) > 1);
    own = won;
    for (const c of from) {
      const rest = minus(c.foot, won, true).filter((p) => polyArea(p) > SLIVER);
      if (area(rest) < LEAST) {
        own = join([...own, ...c.foot]);
        set.push({ ...c, into: a.id });
      } else if (area(rest) < area(c.foot) - 1) set.push({ ...c, foot: rest, cut: true });
    }
  } else {
    // each of the lots beside it takes what is in front of it
    let left = common([s], a.foot);
    for (const c of near) {
      const got = left.length && c.foot.some((p) => overlap([strip(line, w.n, 2)], [p]) > 1) ? common(left, c.foot.flatMap((p) => sweep(p, w.n.map((v) => v * by)))) : [];
      if (area(got) < 1) continue;
      left = minus(left, got, true);
      set.push({ ...c, foot: join([...c.foot, ...got]), cut: true });
    }
    own = minus(a.foot, set.flatMap((c) => c.foot), true).filter((p) => polyArea(p) > SLIVER);
    if (area(own) < LEAST || own.length > a.foot.length) return S;
  }
  if (!set.length) return S;
  return { ...follow(next(S, [{ ...a, foot: own, cut: true }, ...set], { lines: {} }), S, () => false), made: [a.id] };
}

const ids = (S, list) => (Array.isArray(list) ? list.filter((i) => here(S.things[i])) : []);
const isPoint = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const isLine = (l) => Array.isArray(l) && l.length === 2 && l.every(isPoint);

/** The board after one more change. The same board when the change does nothing. */
export function step(S, o) {
  if (!o.t2 || S.t2) return changed(S, o);
  const to = opened(S),
    T = changed(to, o);
  return T === to ? S : T;
}
function changed(S, o) {
  const b = S.things[o.id],
    usual = b?.home ? homeFloors(S.board.usual) : S.board.usual;
  // the whole board
  if (o.do === 'fill') return fill(S);
  if (o.do === 'empty') return { ...S, things: S.things.map((x) => (x.cell || !here(x) ? x : { ...x, into: null })), empty: true, filled: false, loaded: false, made: [] };
  // the buildings of the Blender file. There is no button for it since 2027-01-02, and a board that was saved before then can have it
  if (o.do === 'blender') {
    // it is there, and nothing was changed since
    if (S.loaded && S.asLoaded === S.things) return S;
    const things = S.things.map((x, i) => (x.cell ? x : S.first[i] && !S.first[i].cell ? S.first[i] : { ...x, into: null })),
      T = offKept({ ...S, things, empty: false, filled: false, loaded: true, parts: undefined, made: [] });
    return { ...T, asLoaded: T.things };
  }
  if (o.do === 'park') {
    if (S.parkGone !== !!o.on) return S;
    const T = o.on ? offKept(parkBack({ ...S, parkGone: false, lines: {} })) : { ...S, parkGone: true, lines: {} };
    return { ...follow(T, S), made: [S.main] };
  }
  // the plan
  if (o.do === 'rule') return S.rules[o.zone] && o.set ? follow({ ...S, rules: { ...S.rules, [o.zone]: changeRule(S.rules[o.zone], o.set, o.zone === 'deck' ? 0 : 1) }, made: [] }, S) : S;
  if (o.do === 'applyRule') return applyRule(S, o.zone);
  if (o.do === 'hold') return S.hold === !!o.on ? S : { ...S, hold: !!o.on, made: [] };
  if (o.do === 'homeSize') return (o.n === null || (Number.isFinite(o.n) && o.n > 0)) && o.n !== S.homeSize ? { ...S, homeSize: o.n, made: [] } : S;
  if (o.do === 'zone') {
    const set = ids(S, o.ids).map((i) => S.things[i]).filter((c) => c.cell && c.zone !== o.to && !kept(S, c) && !stuck(S, c));
    return ZONES[o.to] && !stuck(S, { zone: o.to }) && set.length ? follow(next(S, set.map((c) => ({ ...unmade(c), zone: o.to })), { lines: {} }), S) : S;
  }
  if (o.do === 'makePark') return makePark(S, o.ids, o);
  if (o.do === 'label') return label(S, o);
  if (o.do === 'keep') {
    // the user's own layout protects a lot for good. What stands on it goes. A house lot stays T2 here too
    const set = ids(S, o.ids).map((i) => S.things[i]).filter((c) => c.cell && !kept(S, c));
    return set.length ? { ...offKept(follow(next(S, set.map((c) => ({ ...c, zone: ZONES[c.zone].fixed ? c.zone : 'public', name: o.name || c.name, kept: true })), { lines: {} }), S)), made: set.map((c) => c.id) } : S;
  }
  if (o.do === 'plan') {
    const was = planRules(),
      // a lot that is protected stays so, with all the ground it has in the plan
      drawn = (x, i) => (x.kept && S.first[i] ? (x.foot === S.first[i].foot ? x : { ...S.first[i], kept: true }) : S.first[i]);
    if (S.hold && !S.parkGone && S.things.every((x, i) => !x.cell || x === drawn(x, i)) && Object.keys(was).every((z) => ['least', 'most', 'start'].every((k) => was[z][k] === S.rules[z][k]))) return S;
    const things = S.things.map((x, i) => (x.cell ? (drawn(x, i) ?? { ...x, into: null }) : x));
    return follow(offKept({ ...S, things, rules: planRules(), hold: true, parkGone: false, lines: {}, made: [] }), S, () => true);
  }
  // lots and masses
  if (o.do === 'drop') return drop(S, o);
  if (o.do === 'merge') {
    return o.by && Array.isArray(o.ids) ? mergeOver(S, o.ids[0], o.ids[1], o.by) : merge(S, o.ids);
  }
  if (o.do === 'cut') {
    if (!isLine(o.line)) return S;
    let T = S;
    const made = [];
    for (const i of ids(S, o.ids)) {
      const x = S.things[i],
        U = cut(T, i, cutBy(x.cell ? x.foot : groundOf(find(S, i)), o.line));
      if (U !== T) made.push(...U.made);
      T = U;
    }
    return T === S ? S : { ...T, made };
  }
  if (!here(b)) return S;
  if (o.do === 'endPark') return endPark(S, b);
  if (o.do === 'clearPark') return clearPark(S, b);
  if (o.do === 'put' && (o.as === 'home' || b.home)) return home(S, b, o);
  if (o.do === 'put') return b.cell ? putOn(S, b, o) : o.as === 'building' || o.as === 'deck' ? switchTo(S, o.id, o.as) : S;
  if (o.do === 'split') {
    const n = Math.min(MOST_PARTS, Math.round(o.n));
    if (o.by === 'lots') return b.cell ? S : cut(S, o.id, byLot(S, find(S, o.id)));
    return n > 1 ? cut(S, o.id, evenly(b.cell ? b.foot : groundOf(find(S, o.id)), n, o.turn)) : S;
  }
  if (o.do === 'garden') return garden(S, b, o);
  if (o.do === 'raise') return raise(S, b, o);
  if (o.do === 'deep') return deepen(S, b, o);
  // what is around the parking under a park, and where the cars go in, as for a deck below
  if (b.cell && b.raised && ['facade', 'slats', 'slatSize', 'slatLook', 'gate'].includes(o.do)) return dressUnder(S, b, o);
  if (o.do === 'line') return b.cell && isLine(o.wall) && Number.isFinite(o.by) ? line(S, b, o) : S;
  if (b.cell) return S;
  const byHand = b.made && { auto: false },
    // no level goes out from under what stands on the roof
    keep = (c, more) => (c === b || (b.deck && c.deck && !carries(S, c)) ? S : next(S, [more ? { ...c, ...more } : c])),
    // parking with something on its roof stays a deck
    least = onRoof(S, o.id).length ? 1 : 0,
    to = (n) => floorsAllowed({ ...b, rule: ruleOn(S, { ...b, ...place(S, find(S, b.id)) }) }, n, S.hold);
  if (o.do === 'style') {
    // the common style is what a building has without one of its own
    const { style, ...plain } = b,
      to = o.to === 'common' ? undefined : o.to;
    if (isParking(b) || !Object.hasOwn(STYLES, o.to) || style === to) return S;
    // keep: what the floors are for stays as it is. Without it, as on a board from before the two were apart, a building that
    // nothing was picked for gets the uses that come with the style
    if (o.keep) return { ...S, things: S.things.map((x) => (x === b ? withLooks(b, { ...ownUses(b), style: to }) : x)), made: [b.id] };
    return { ...S, things: S.things.map((x) => (x === b ? (to ? { ...plain, style: to } : plain) : x)), made: [b.id] };
  }
  // the looks of parking: what goes around it, and where the cars go in. The usual ones leave nothing behind
  const looks = (set) => {
      const to = Object.entries(set).filter(([k, v]) => `${b[k]}` !== `${v}`);
      return to.length ? { ...S, things: S.things.map((x) => (x === b ? withLooks(b, Object.fromEntries(to)) : x)), made: [b.id] } : S;
    },
    // a change from before there were slats has none, so an old board looks the way it did
    slats = Object.hasOwn(SLATS, `${o.slats}`) ? o.slats : undefined,
    parks = (c) => stackOf(c)?.parking || 0;
  if (o.do === 'facade') return b.deck && DECK_FACADES.includes(o.to) ? looks({ facade: o.to === DECK_FACADES[0] ? undefined : o.to, slats: b.slats ?? (SLATTED.includes(o.to) ? slats : undefined), slatShow: showing(b, o) }) : S;
  if (o.do === 'front') return parks(b) && PARKING_FRONTS.includes(o.to) && (o.at === undefined || (Number.isInteger(o.at) && o.at >= 0 && o.at < parks(b))) ? looks({ ...withFront(b, o.to, o.at, slats), slatShow: showing(b, o) }) : S;
  if (o.do === 'slats') return b.slats && (b.deck || parks(b)) && Object.hasOwn(SLATS, `${o.to}`) ? looks({ slats: o.to }) : S;
  if (o.do === 'slatSize') return b.slats && (b.deck || parks(b)) && isSize(o) ? looks(sized(b, o)) : S;
  if (o.do === 'slatLook') return b.slats && (b.deck || parks(b)) && isSlat(o) ? looks(slatPick(b, o)) : S;
  // a way in through the ground floor for the parking over it
  if (o.do === 'drive') return !o.on || canDrive(find(S, b.id)) ? looks({ drive: o.on ? true : undefined }) : S;
  if (o.do === 'gate') return o.at === null || (isPoint(o.at) && hasGate(find(S, b.id))) ? looks({ gate: o.at?.map((v, i) => Math.round((v - (b.at?.[i] || 0)) * 10) / 10) }) : S;
  // where the ramp of a deck is. at: a point on the wall it is along
  if (o.do === 'ramp') return b.deck && Object.hasOwn(RAMPS, `${o.to}`) && (o.at === undefined || isPoint(o.at)) ? looks({ rampOn: o.to, ...(o.at && { rampAt: o.at.map((v, i) => Math.round((v - (b.at?.[i] || 0)) * 10) / 10) }) }) : S;
  if (o.do === 'roof') return !isParking(b) && !b.open && !b.home && Object.hasOwn(ROOFS, `${o.to}`) ? looks({ roofing: o.to }) : S;
  if (o.do === 'erase') return next(S, [{ ...b, into: null }]);
  if (o.do === 'more') return to(b.floors + 1) > b.floors ? keep(addFloor(b, usual), byHand) : S;
  if (o.do === 'less') return b.floors - 1 >= least && to(b.floors - 1) < b.floors ? keep(removeFloor(b, usual), byHand) : S;
  if (o.do === 'floors') return Number.isInteger(o.n) && o.n >= least && to(o.n) !== b.floors ? keep(setFloors(b, to(o.n), usual), byHand) : S;
  if (o.do === 'match') return keep(fitted(S, o.id));
  if (o.do === 'move') {
    const to = Array.isArray(o.by) && o.by.every(Number.isFinite) && o.by.length === 2 && spot(S, o.id, o.by);
    return to && Math.hypot(...to.by) >= 0.1 && to.onto === undefined ? slide(S, o.id, to.by) : S;
  }
  if (o.do === 'back') return b.at ? back(S, b) : S;
  if (o.do === 'pull') return Number.isFinite(o.by) && o.by ? stretch(S, o.id, o.side, o.by) : S;
  if (o.do === 'shape') return reshape(S, o.id, o.fit);
  if (b.lot) return S;
  // floor by floor, or level by level. from and to are counted from the ground, which is 0
  const floors = Number.isInteger(o.from) && Number.isInteger(o.to) && o.from >= 0 && o.to >= o.from;
  if (o.do === 'wall') return floors && isLine(o.wall) && Number.isFinite(o.by) && o.by ? keep(wall(S, b, o)) : S;
  if (o.do === 'plain') return keep(plain(S, b));
  // a home is a home on every floor
  if (b.deck || b.home) return S;
  if (o.do === 'face') return floors && (o.style == null || Object.hasOwn(STYLES, o.style)) ? keep(((c) => (c !== b && o.keep ? withLooks(c, ownUses(b)) : c))(dress(b, o.from, o.to, { face: o.style ?? undefined }))) : S;
  if (o.do === 'balcony') return floors && (o.n == null || [0, 1, 2].includes(o.n)) ? keep(dress(b, o.from, o.to, { balcony: o.n ?? undefined })) : S;
  // what the floors are for: some of them, or shops and parking from the ground up. New parking that matches has slats
  const slatted = (c) => (slats && !b.slats && parks(c) > parks(b) ? withLooks(c, withSlats(c, slats)) : c),
    // and a way in, when the change says so
    opened = (c) => (o.drive === true && !b.drive && parks(c) > parks(b) ? withLooks(c, { drive: true }) : c);
  if (o.do === 'use') return floors && (o.use == null || Object.hasOwn(USES, o.use)) ? keep(opened(slatted(useOn(b, o.from, o.to, o.use ?? undefined, usual)))) : S;
  if (o.do === 'main') {
    if (isParking(b) || b.open || !MAINS.includes(o.to) || mainNow(b) === o.to) return S;
    const set = { ...ownUses(b), main: o.to },
      c = freed(b, usual);
    // like a style, it leaves a block that nobody changed with its lot
    return c === b ? looks(set) : keep(withLooks(c, set));
  }
  // one store on the whole ground floor, or the usual row of shops
  if (o.do === 'single') return stackOf(b)?.shops ? looks({ single: o.on ? true : undefined }) : S;
  if (o.do === 'stack') return stackFits(b, o) ? keep(opened(slatted(stacked(b, o, usual)))) : S;
  return S;
}

/** A block with another look, or without one of its own. What it goes back to when a floor is taken out, or when it changes its type, gets it too. */
function withLook(b, key, to) {
  const { [key]: _, ...c } = b;
  if (to !== undefined) c[key] = to;
  for (const k of ['was', 'base', 'turned']) if (c[k]) c[k] = withLook(c[k], key, to);
  return c;
}

/** The facades of a deck that have slats. */
const SLATTED = ['neighbors', 'slats'];
/** A size that slats can have: one of each list, or null for both, which are the usual ones. */
const isSize = ({ wide, gap }) => (wide === null && gap === null) || ((wide !== undefined || gap !== undefined) && (wide === undefined || SLAT_WIDTHS.includes(wide)) && (gap === undefined || SLAT_GAPS.includes(gap)));
const sized = (b, { wide, gap }) => ({ slatWide: wide === undefined ? b.slatWide : (wide ?? undefined), slatGap: gap === undefined ? b.slatGap : (gap ?? undefined) });

/** What slats can be made of, or null for the usual ones, and how many ft of each floor can show between them. */
const isSlat = ({ of, show }) => (of !== undefined || show !== undefined) && (of == null || Object.hasOwn(SLAT_STUFF, `${of}`)) && (show === undefined || SLAT_SHOWS.includes(show));
const slatPick = (b, { of, show }) => ({ slatOf: of === undefined ? b.slatOf : (of ?? undefined), slatShow: show ?? b.slatShow });
/** A new facade of slats shows a part of each floor when the change says so. One from before there was a choice does not, and neither does one that already has a pick. */
const showing = (b, { to, show }) => b.slatShow ?? (to === 'slats' && SLAT_SHOWS.includes(show) ? show : undefined);

/** The same for some looks at once. */
const withLooks = (b, set) => Object.entries(set).reduce((c, [k, v]) => withLook(c, k, v), b);
/** The looks of a block, and what it says about its uses, which stay when it is drawn again. */
const looksOf = (b) => Object.fromEntries(['style', 'main', 'ground', 'facade', ...SLAT_LOOKS, 'gate', 'drive', 'rampOn', 'rampAt', 'roofing', 'single'].filter((k) => b?.[k] !== undefined).map((k) => [k, b[k]]));

const isKind = (kind) => Object.hasOwn(PARKS, `${kind}`);
/** What a park can have, or not. */
const HAS = ['trees', 'bushes', 'paths', 'benches', 'fountain', 'gazebo', 'kind', 'seed', 'square'];
/** What one with parking under it has, whatever its type is: how many levels, its steps, how far that goes in, and what a deck has. */
const UNDER = ['raised', 'steps', 'deep', 'facade', ...SLAT_LOOKS, 'gate'];
/**
 * What a park of some kind starts with. seed: which arrangement, so lots side by side do not look alike. square: at right angles.
 * start: one of STARTS, or all of it.
 */
const laid = (c, kind, { seed = c.id + 1, square, start } = {}) => ({ ...Object.fromEntries(HAS.map((k) => [k, undefined])), kind, seed, square: square || undefined, ...((Object.hasOwn(STARTS, `${start}`) && STARTS[start]) || startsWith(kind, c.foot, seed)) });

/** A lot without what it got when it was made a park, or when its park was erased. */
function unmade(c) {
  if (!c.bare && !c.cleared) return c;
  const { bare, before, cleared, ...rest } = c;
  return lacking(rest, UNDER);
}
/**
 * Lots that become a park. What stands on them goes, also what is there today, and a building that reaches over onto another
 * lot is cut back to that one. House lots stay what they are, and so does what is protected. kind: one of PARKS, which comes
 * with paths and more. A change from before there were kinds has none, and says itself whether there are paths and a fountain.
 * start: what a new one has, one of STARTS. With that, a lot that is a park already starts over, but not one that is drawn. square: laid out at right angles.
 */
function makePark(S, list, { paths, fountain, kind, start, square }) {
  const on = (c) => masses(S).some((b) => overlap(groundOf(b), c.foot) > 1),
    to = (c) => laid(c, kind, { seed: c.zone === 'park' ? c.seed : undefined, square, start }),
    other = (c) => isKind(kind) && start && !isDrawn(S, c) && ((v) => HAS.some((k) => String(v[k]) !== String(c[k])))(to(c)),
    open = (c) => c.zone !== 'park' || (!c.bare && !(start && isDrawn(S, c))) || on(c) || other(c),
    set = ids(S, list).map((i) => S.things[i]).filter((c) => c.cell && !c.main && !kept(S, c) && !stuck(S, c) && open(c));
  if (!set.length) return S;
  // it remembers its zone, to go back to. One that was painted as a park has none
  const T = next(S, set.map((c) => ({ ...lacking(c, ['cleared']), zone: 'park', bare: true, ...(c.zone !== 'park' && { before: c.zone }), ...(isKind(kind) ? to(c) : { ...(paths && { paths: true }), ...(fountain && { fountain: true }) }) })), { lines: {} });
  return { ...follow(clearOff(T, set.flatMap((c) => c.foot)), S), made: set.map((c) => c.id) };
}
/** The zone that a park had before it was one, or has in the plan. Nothing when it always was a park, or for the main park. */
export function zoneBefore(S, c) {
  if (!c.cell || c.zone !== 'park' || c.main || kept(S, c)) return undefined;
  const z = c.before ?? S.first[c.id]?.zone;
  return z && z !== 'park' && !stuck(S, { zone: z }) ? z : undefined;
}
/** A park that is a lot again, with its zone from before. */
function endPark(S, c) {
  const to = zoneBefore(S, c);
  if (!to) return S;
  const rest = lacking(unmade(c), HAS);
  return { ...follow(next(S, [{ ...rest, zone: to }], { lines: {} }), S), made: [c.id] };
}
/**
 * A park that is erased. Its lot stays, with nothing on it: in the zone it had before it was a park, or public ground when
 * it always was one. What stood there before the park stays gone.
 */
function clearPark(S, c) {
  if (!c.cell || c.zone !== 'park' || c.main || kept(S, c)) return S;
  return { ...next(S, [{ ...lacking(unmade(c), HAS), zone: zoneBefore(S, c) ?? 'public', cleared: true }], { lines: {} }), made: [c.id] };
}

/**
 * A park that is raised by n levels of parking under it, or by none. Its steps come with it, and steps: false leaves them out.
 * What stands on its lot goes. The two parks that are drawn stay as they are.
 */
function raise(S, c, { n = c.raised ?? 0, steps = c.steps !== false }) {
  const most = (S.hold && limitsIn(S.rules, 'deck')?.most) || MOST_FLOORS,
    to = Math.min(n, most);
  if (!c.cell || !isPark(c, S.parkGone) || isDrawn(S, c) || kept(S, c) || !Number.isInteger(n) || n < 0) return S;
  if (to === (c.raised ?? 0) && (!to || steps === (c.steps !== false))) return S;
  if (!to) return next(S, [lacking(c, UNDER)]);
  const T = next(S, [{ ...lacking(c, ['raised', 'steps']), bare: true, raised: to, ...(!steps && { steps: false }) }]);
  return { ...(c.raised ? T : clearOff(T, c.foot)), made: [c.id] };
}

/** How far the parking under a park goes in from its back, in ft, or null for all of it. In any park but the main one, only that part is raised. */
function deepen(S, c, { to }) {
  const deep = to === null ? undefined : Math.round(to);
  if (!c.cell || !(c.raised || (c.main && !S.parkGone)) || (deep !== undefined && !(Number.isFinite(to) && deep >= PART.least)) || deep === c.deep) return S;
  return next(S, [{ ...lacking(c, ['deep']), ...(deep !== undefined && { deep }) }]);
}
/** A look of the parking under a park. The usual one leaves nothing behind. */
function dressUnder(S, c, o) {
  const to = { ...c };
  if (o.do === 'facade' && DECK_FACADES.includes(o.to)) Object.assign(to, { facade: o.to === DECK_FACADES[0] ? undefined : o.to, slats: c.slats ?? (SLATTED.includes(o.to) && Object.hasOwn(SLATS, `${o.slats}`) ? o.slats : undefined), slatShow: showing(c, o) });
  if (o.do === 'slatLook' && c.slats && isSlat(o)) Object.assign(to, slatPick(c, o));
  if (o.do === 'slats' && c.slats && Object.hasOwn(SLATS, `${o.to}`)) to.slats = o.to;
  if (o.do === 'slatSize' && c.slats && isSize(o)) Object.assign(to, sized(c, o));
  if (o.do === 'gate' && (o.at === null || isPoint(o.at))) to.gate = o.at?.map((v) => Math.round(v * 10) / 10);
  if (UNDER.every((k) => `${to[k]}` === `${c[k]}`)) return S;
  return next(S, [{ ...lacking(c, UNDER), ...Object.fromEntries(UNDER.filter((k) => to[k] !== undefined).map((k) => [k, to[k]])) }]);
}

/** A building or parking on a lot. In a park it ends the park first, and then the plain block that comes back may be all there is to do. */
function putOn(S, c, o) {
  const T = buildable(S, c) ? S : endPark(S, c),
    block = T !== S && blockOn(T, c.id);
  if (!block) return drop(T, { ids: [c.id], as: o.as, fit: o.fit, n: o.n });
  return o.as === 'deck' ? switchTo(T, block.id, 'deck') : { ...T, made: [block.id] };
}

/** A label put on the board, moved, renamed, or taken away with an empty text. */
function label(S, { id, text, at }) {
  const was = S.labels.find((l) => l.id === id);
  if (id !== undefined && !was) return S;
  const to = text === undefined ? was?.text : `${text}`.trim().slice(0, TEXT),
    p = Array.isArray(at) && at.length === 2 && at.every(Number.isFinite) ? at.map((v) => Math.round(v * 10) / 10) : was?.at,
    n = (S.named || 0) + 1;
  if (!p || (!was && !to) || (was && to === was.text && same(p, was.at))) return S;
  if (!was) return { ...S, named: n, labels: [...S.labels, { id: n, text: to, at: p }], made: [] };
  return { ...S, labels: S.labels.flatMap((l) => (l !== was ? [l] : to ? [{ id, text: to, at: p }] : [])), made: [] };
}

/** The parks that are drawn in the Blender design, with paths of their own: the main one and the square west of the station. */
const isDrawn = (S, c) => c.id === S.main || S.board.stays.some((s) => s.park && !s.main && overlap(s.ground, c.foot) > SLIVER);
/**
 * What a park has. trees: false takes them all out. fountain: true puts one where it fits, a point inside the park puts it
 * there, and false takes it away. bushes, paths, benches and gazebo: true or false. kind: one of PARKS, and the park starts over with
 * what that comes with. seed: another arrangement of what it has. square: at right angles, or in curves. A drawn park has its own, and keeps it.
 */
function garden(S, b, o) {
  if (!isPark(b, S.parkGone)) return S;
  const own = isDrawn(S, b),
    was = Object.fromEntries(HAS.map((k) => [k, b[k]])),
    to = { ...was, ...(isKind(o.kind) && o.kind !== b.kind && !own && laid(b, o.kind, b)) },
    spot = Array.isArray(o.fountain) && o.fountain.length === 2 && o.fountain.every(Number.isFinite) && b.foot.some((p) => inside(p, o.fountain));
  if (Number.isInteger(o.seed) && o.seed > 0 && !own) Object.assign(to, { seed: o.seed, kind: to.kind ?? 'park' });
  if (typeof o.square === 'boolean' && !own) Object.assign(to, { square: o.square || undefined, ...(o.square && { kind: to.kind ?? 'park', seed: to.seed ?? b.id + 1 }) });
  if (typeof o.trees === 'boolean') to.trees = o.trees ? undefined : false;
  for (const k of ['bushes', 'paths', 'benches', 'gazebo', 'fountain']) if (typeof o[k] === 'boolean') to[k] = o[k] || undefined;
  if (spot) to.fountain = o.fountain.map((v) => Math.round(v * 10) / 10);
  if (HAS.every((k) => String(to[k]) === String(was[k]))) return S;
  return next(S, [{ ...lacking(b, HAS), ...Object.fromEntries(HAS.filter((k) => to[k] !== undefined).map((k) => [k, to[k]])) }]);
}

/**
 * Single family homes. On a lot, one where its house was or in the middle of it. In place of a building or parking, one on each
 * of the lots it stands on. A home that becomes something else makes room for it on its lot.
 */
function home(S, b, o) {
  if (o.as !== 'home') {
    if (o.as !== 'building' && o.as !== 'deck') return S;
    const lot = under(S, find(S, b.id)).map(([c]) => c)[0],
      T = lot && drop(next(S, [{ ...b, into: null }]), { ids: [lot.id], as: o.as, fit: o.fit, n: o.n });
    return T && T.made.length && here(T.things[T.made[0]]) ? T : S;
  }
  if (b.cell) {
    const T = buildable(S, b) ? S : endPark(S, b),
      block = T !== S && blockOn(T, b.id);
    return block ? homesFor(T, block) : homesOn(T, [T.things[b.id]]);
  }
  return homesFor(S, b);
}
/** Homes in place of a building or parking. What stands on a deck, or has something on it, stays. */
function homesFor(S, b) {
  const w = find(S, b.id);
  if (b.home || w.up || onRoof(S, b.id).length) return S;
  const lots = place(S, w).cells.map((i) => S.things[i]),
    bare = next(S, [{ ...b, into: null }]),
    T = homesOn(bare, lots);
  return T === bare ? S : T;
}
function homesOn(S, lots) {
  let T = S;
  const list = [];
  for (const c of lots.filter((x) => buildable(S, x))) {
    const free = biggest(freeIn(c, grounds(T))),
      box = free && homeOn(free, c.houses.map((i) => S.board.houses[i]).filter(Boolean));
    if (!box) continue;
    const id = T.things.length,
      b = put({ id, ids: [id], name: '', open: true, floors: HOME.start, H: 0, foot: [box], layers: [], made: true }, 'building', homeFloors(S.board.usual), {}, S.rules);
    T = next(T, [{ ...b, ...HOME_LOOKS, name: 'Single family home', home: true, min: undefined }]);
    list.push(id);
  }
  return list.length ? { ...T, made: list } : S;
}

/** The building or the deck with full floors on the ground it covers, and no floor with a look of its own. */
function plain(S, b) {
  const list = floorsOf(b),
    foot = list[0].polys;
  if (list.every((l) => l.face === undefined && l.balcony === undefined && Math.abs(overlap(l.polys, foot) - area(foot)) < 2 && Math.abs(area(l.polys) - area(foot)) < 2)) return b;
  return restacked(b, foot, b.home ? homeFloors(S.board.usual) : S.board.usual);
}

/** Back where it was before it was moved, when nothing else stands there by now. */
function back(S, b) {
  const list = [b, ...along(S, find(S, b.id)).map((m) => S.things[m.id])],
    all = list.map((m) => m.id),
    foot = list.filter((m) => !find(S, m.id).up).flatMap(groundOf);
  return overlap(foot, grounds(S, all)) > SLIVER * list.length ? S : next(S, list.map((m) => unmoved(S, m, b.at)));
}
/** by: how far it was moved. A drawn one with no other change is as drawn again. */
function unmoved(S, b, by) {
  const first = S.first[b.id],
    c = { ...b, at: [0, 1].map((k) => (b.at?.[k] || 0) - by[k]) };
  if (!c.at[0] && !c.at[1]) delete c.at;
  return first && Object.keys(c).length === Object.keys(first).length && Object.keys(c).every((k) => c[k] === first[k]) ? first : c;
}

/** A plain block on every lot that has a rule, and nothing else. The zones, the rules and the lot lines stay. */
function fill(S) {
  const list = cells(S).filter((c) => filling(S, c));
  if (S.filled && masses(S).length === list.length && masses(S).every((b) => b.fill !== undefined)) return S;
  const things = S.things.map((x) => (x.cell || !here(x) ? x : { ...x, into: null }));
  for (const c of list) things.push(block(S, things.length, c));
  return { ...S, things, filled: true, empty: false, loaded: false, parts: undefined, made: [] };
}

/** The main park as it is drawn, after it was cut, or joined with lots beside it. Those lots come back too. */
function parkBack(S) {
  const park = S.first[S.main],
    things = [...S.things],
    was = things[S.main];
  for (const c of cells(S)) {
    if (c.id === S.main || overlap(c.foot, park.foot) < SLIVER) continue;
    const rest = minus(c.foot, park.foot);
    things[c.id] = area(rest) < LEAST ? { ...c, into: null } : { ...c, foot: rest, ids: c.ids.filter((i) => i !== S.main) };
  }
  // the lots that were joined into it
  const inIt = (i) => {
    for (; typeof things[i]?.into === 'number'; i = things[i].into) if (things[i].into === S.main) return true;
    return false;
  };
  if (here(was)) things.forEach((c, i) => c.cell && i !== S.main && c.into === S.main && inIt(i) && overlap(c.foot, park.foot) < SLIVER && (things[i] = { ...c, into: undefined }));
  // what the user planted there, or took out, stays that way
  things[S.main] = { ...park, ...Object.fromEntries(HAS.filter((k) => was[k] !== undefined).map((k) => [k, was[k]])) };
  return { ...S, things };
}
/** The main park and the school fields with nothing over them. What stands partly on them is cut back. */
const offKept = (S) => clearOff(S, cells(S).filter((c) => kept(S, c)).flatMap((c) => c.foot));
/** Some ground with nothing over it. */
function clearOff(S, ground) {
  const things = [...S.things];
  if (!ground.length) return S;
  for (const b of masses(S)) if (overlap(groundOf(b), ground) > 1) things[b.id] = tidy(without(b, ground) || { ...S.things[b.id], into: null });
  return { ...S, things };
}

/**
 * The buildings in a zone that have another number of floors than a new one gets there: { n, list }. Plain blocks go along with the
 * number by themselves, so these were changed by hand. For 'deck', the parking decks
 * with another number of levels. Single family homes and surface parking are not in it, as they don't go by that number.
 */
export function offRule(S, zone) {
  const n = newIn(S.rules, zone);
  return { n, list: n ? masses(S).filter((b) => b.floors !== n && (zone === 'deck' ? b.deck : !isParking(b) && !b.home && place(S, b).zone === zone)) : [] };
}
/** All of them with that number. One whose roof carries something keeps its levels. */
function applyRule(S, zone) {
  if (!S.rules[zone]) return S;
  const { n, list } = offRule(S, zone),
    set = list.map(({ id }) => setFloors(S.things[id], n, S.board.usual)).filter((c) => c.floors !== S.things[c.id].floors && !(c.deck && onRoof(S, c.id).length));
  return set.length ? { ...next(S, set), made: [] } : S;
}

/** A building with a number of floors that its zone allows. */
function fitted(S, id) {
  const w = find(S, id);
  return match(S.things[id], S.board.usual, { ...w, ...place(S, w) }, S.rules);
}

/** What stands on a lot, or the lot itself when it is open. P is the board from show(). */
export function standing(P, id) {
  const c = P[id];
  let best = null;
  for (const b of P) {
    if (b.cell || b.into !== undefined || b.up || !b.cells.includes(id)) continue;
    const a = overlap(groundOf(b), c.foot);
    if (!best || a > best.a) best = { id: b.id, a };
  }
  return best ? best.id : id;
}
/** The lot at a point, in ft. */
export const lotAt = (P, at) => P.find((c) => c.cell && c.into === undefined && c.foot.some((p) => holdsPoint(p, at)));
const holdsPoint = (p, [x, y]) => {
  const b = boxOf(p);
  return x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && inside(p, [x, y]);
};
/** The numbers of everything that goes along when a deck is moved. */
export const riders = (S, id) => along(S, find(S, id)).map((m) => m.id);

/** Lots with a rule or for a deck, that are free and that no existing building stands on. */
export function openLots(S) {
  const list = grounds(S);
  return cells(S).filter(
    (c) =>
      filling(S, c) &&
      area(freeIn(c, list)) > Math.max(LEAST, FREE * areaOf(c.foot)),
  );
}

/** The masses and open lots that can be merged with one. For a lot, the lots beside it. */
export function neighbors(S, id) {
  const b = S.things[id];
  if (!here(b)) return [];
  const list = b.cell ? cells(S) : [...masses(S), ...cells(S).filter((c) => buildable(S, c))];
  return list.filter((m) => m.id !== id && canMerge(S, id, m.id)).map((m) => m.id);
}

/** What a cut would go through: the masses that the line crosses, or the lots when there are none, or when only those count. */
export function underLine(S, line, onlyLots = false) {
  const hit = (polys) => cutBy(polys, line),
    on = onlyLots ? [] : masses(S).filter((b) => hit(groundOf(b)));
  return (on.length ? on : cells(S).filter((c) => hit(c.foot))).map((b) => b.id);
}

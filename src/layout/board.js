/*
 * Pure: the board after every change. Lots are cells that stay where they are. Buildings and parking are masses that
 * stand on them. A change is a small object like { do: 'cut', id, line }, and step() gives the next state of the board.
 * Changes that make no sense are skipped. In ft, in the design's own axes.
 *
 * Every lot and mass has one number: first the masses that are drawn, then the lots in the plan, then whatever is made,
 * in order. into is undefined for what is on the board, null for what is gone, and a number for a part of another one.
 */
import { changeRule, planRules, ruleIn, ZONES } from '../rules/zones.js';
import { common, join, meets, minus, overlap, polyArea } from './clip.js';
import { addFloor, combine, floorsFor, groundOf, landing, LEAST, match, parkingArea, pull, put, recount, removeFloor, restacked, setFloors, shift, spacesIn } from './edits.js';
import { between, bounds, boxIn, cutBy, turned } from './shape.js';

const SLIVER = 25; // sq ft
const HALF = 0.5; // share of a lot under a building that is too much for a new one to take its place
const FREE = 0.75; // share of a lot that has to be free to count as an open lot
const ON_LOT = 0.2; // share of a lot, or of a mass, that counts as standing on it. Same as tools/build_design.py
const MOST_PARTS = 20;

const sum = (list) => list.reduce((a, b) => a + b, 0);
const area = (polys) => sum(polys.map(polyArea));
const isParking = (b) => !!(b.deck || b.lot);
const here = (b) => !!b && b.into === undefined;
const isMass = (b) => here(b) && !b.cell;
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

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

/** The board as it is drawn. */
export function start(board) {
  const { plan, lots, usual } = board,
    things = [
      ...plan.map((b) => ({ ...b, ids: [b.id], spaces: isParking(b) ? spacesIn(b, usual.perSpace) : undefined, perSpace: b.stalls ? parkingArea(b) / b.stalls : undefined })),
      ...lots.map((l) => ({ ...l, ids: [l.id] })),
    ];
  return {
    board,
    things,
    first: things, // what every later board is compared with
    rules: planRules(),
    hold: true, // new floors stay within the zone's numbers
    empty: false,
    lines: {}, // a new one for every change to the lot lines
    made: [], // what the last change made or changed
  };
}

// ---- What is where

/** A mass where it was moved to. Its own shape is kept as drawn, so a later change still fits it. */
const inPlace = once((b) => (b.at && (b.at[0] || b.at[1]) ? { ...b, foot: b.foot && shift(b.foot, b.at), layers: b.layers.map((l) => ({ ...l, polys: shift(l.polys, b.at) })) } : b));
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

/** A lot can be built on when its zone holds buildings or decks, or was given a height, and in the parks along Sunrise. */
const buildable = (S, c) => !!(ZONES[c.zone].build || ruleIn(S.rules, c.zone) || c.park);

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

/** Everything on the board, by number, with the zone and the lots under each mass and the free ground on each lot. */
export function show(S) {
  const P = S.things.map((b) => b),
    list = grounds(S);
  for (const b of masses(S)) {
    const at = place(S, b);
    P[b.id] = { ...b, ...at, changed: S.things[b.id] !== S.first[b.id], min: b.at || !b.min ? nearest(S, b) : b.min, rule: ruleOn(S, { ...b, ...at }) };
  }
  for (const c of cells(S)) {
    const build = buildable(S, c);
    P[c.id] = { ...c, build, free: build ? freeIn(c, list) : [], rule: ruleIn(S.rules, c.zone) };
  }
  return { P, rules: S.rules, hold: S.hold, cleared: S.empty, made: S.made };
}
/** The walk from the closest lot it stands on. */
const nearest = (S, b) => under(S, b).reduce((m, [c]) => (m === undefined ? c.min : m), undefined);

export const replay = (board, ops) => show(ops.reduce(step, start(board)));

// ---- The plan's rules

/** The rule where a mass stands: { least, most, start }. On a lot marked for a deck, the zone in the model decides. */
const ruleOn = (S, b) => (isParking(b) ? undefined : ruleIn(S.rules, b.zone) || (b.zone === 'deck' ? ruleIn(S.rules, b.transect) : undefined));

/** The number of floors that a mass may get. A building outside its zone's numbers can only come closer to them. */
export function floorsAllowed(b, n, hold) {
  const to = floorsFor(b, n);
  if (!hold || !b.rule || isParking(b)) return to;
  return Math.min(Math.max(b.rule.most, b.floors), Math.max(Math.min(b.rule.least, b.floors), to));
}

/** After a change to the plan: new buildings start over with their zone's number, and the ones set by hand stay within it. */
function follow(S) {
  const things = [...S.things];
  for (const b of masses(S)) {
    if (!b.made) continue;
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
  for (const b of set) things[b.id] = b;
  return { ...S, things, made: set.filter(here).map((b) => b.id), ...o };
};
/** The shape where it stands now, with nothing left to go back to. */
const settled = (b) => ({ ...inPlace(b), up: undefined, under: undefined, at: b.at && [0, 0], was: undefined, base: undefined, turned: undefined, stalls: undefined });

const holds = (polys, at) => !!at && polys.find((p) => overlap([p], [[[[at[0] - 1, at[1] - 1], [at[0] + 1, at[1] - 1], [at[0] + 1, at[1] + 1], [at[0] - 1, at[1] + 1]]]]) > 1);
const biggest = (polys) => polys.reduce((m, p) => (!m || polyArea(p) > polyArea(m) ? p : m), null);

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
    strips = list.flatMap((c, i) => list.slice(i + 1).flatMap((d) => between(c.foot, d.foot) || [])),
    free = minus(list.length > 1 ? join([...feet, ...strips]) : feet, others).filter((p) => polyArea(p) > LEAST),
    foot = holds(free, at) || biggest(free);
  return foot && { foot: [foot], gone };
}

/** A new building or parking on some ground. fit: 'box' puts the biggest straight box on it, and nothing else fills it. */
function make(S, id, foot, as, fit) {
  const box = fit === 'box' ? boxIn(foot) : null,
    ground = box ? [box] : foot,
    bare = { id, ids: [id], name: 'New building', open: true, floors: 0, H: 0, foot: ground, layers: [], made: true },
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

function drop(S, { ids, as, fit, at }) {
  if (!Array.isArray(ids) || (as !== 'building' && as !== 'deck')) return S;
  const found = ids.map((i) => S.things[i]).filter(here);
  if (!found.length || !here(S.things[ids[0]])) return S;
  const on = found.map((b) => (b.cell ? b : (isParking(b) !== (as === 'deck') && ids.length < 2 ? undefined : seat(S, find(S, b.id))) || b));
  if (!on[0].cell) {
    // the other type in place of what is there, and over the lots next to it
    let T = switchTo(S, on[0].id, as);
    for (const c of on.slice(1)) if (c.cell) T = merge(T, [on[0].id, c.id]);
    return T;
  }
  const list = linked([...new Set(on.filter((c) => c.cell && buildable(S, c)))]),
    room = list[0] === on[0] && roomOn(S, list, at);
  if (!room) return S;
  const id = S.things.length,
    T = next(S, room.gone.map((i) => ({ ...S.things[i], into: null })));
  return next(T, [make(T, id, room.foot, as, fit)]);
}

/** A building where parking is, or parking where a building is, on the same ground. */
function switchTo(S, id, as) {
  const b = S.things[id],
    w = find(S, id),
    c = put(b, as, S.board.usual, { ...w, ...place(S, w) }, S.rules);
  if (c === b) return S;
  // the old one comes back where this one stands
  if (c === b.turned) return next(S, [c.at === b.at ? c : { ...c, at: b.at }]);
  return next(S, [{ ...c, auto: !!c.made }]);
}

/** Cuts a lot or a mass along a line. The biggest part keeps its number and the others get new ones. */
function cut(S, id, parts) {
  const b = S.things[id];
  if (!parts || parts.length < 2 || parts.some((p) => area(p) < LEAST)) return S;
  parts = [...parts].sort((p, q) => area(q) - area(p));
  const ids = parts.map((_, i) => (i ? S.things.length + i - 1 : id));
  if (b.cell) {
    return next(
      S,
      parts.map((foot, i) => ({ ...b, id: ids[i], ids: [ids[i]], foot, cut: true })),
      { lines: {} },
    );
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

/** Parts of the same length, across the longer way. */
function evenly(polys, n) {
  const a = turned(biggest(polys)),
    u = [Math.cos(a), Math.sin(a)],
    v = [-u[1], u[0]],
    reach = (d) => {
      const at = polys.flatMap((p) => p[0].map(([x, y]) => x * d[0] + y * d[1]));
      return [Math.min(...at), Math.max(...at)];
    },
    [U, V] = [reach(u), reach(v)],
    [d, e, D, E] = U[1] - U[0] >= V[1] - V[0] ? [u, v, U, V] : [v, u, V, U];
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

/** True when two can become one: they are side by side, on the same level, and not a lot with a mass to take into it. */
function canMerge(S, i, j) {
  const [a, b] = [i, j].map((k) => (S.things[k].cell ? S.things[k] : find(S, k)));
  if (a.cell) return !!b.cell && !!between(a.foot, b.foot);
  if (b.cell && (a.up || !buildable(S, b))) return false;
  const g = ownGround(S, b);
  if ((a.under !== b.under && !b.cell) || !g.length) return false;
  const gap = between(groundOf(a), g);
  // nothing else stands in the alley between them
  return !!gap && minus(gap, a.up ? [] : grounds(S, [a.id, b.id]), true).some((s) => meets(s, groundOf(a)) && meets(s, g));
}

function joinTwo(S, a, b) {
  if (a.cell) return next(S, [{ ...a, foot: join([...a.foot, ...b.foot, ...between(a.foot, b.foot)]), on: [...new Set([...a.on, ...b.on])], ids: [...a.ids, ...b.ids], cut: true }, { ...b, into: a.id }], { lines: {} });
  const A = settled(a),
    B = b.cell ? { ...b, foot: ownGround(S, b), open: true } : settled(b),
    others = grounds(S, [a.id, b.id]),
    strips = minus(between(groundOf(A), groundOf(B)), others, true),
    c = { ...combine(A, B, strips, S.board.usual), id: a.id, part: undefined, box: undefined, min: undefined };
  return next(S, b.cell ? [c] : [c, { ...b, into: a.id }]);
}

/** One side moved. Nothing else moves, and it stays off the streets and off what stands beside it. */
function stretch(S, id, side, by) {
  const b = S.things[id],
    w = find(S, id),
    deck = w.under !== undefined && find(S, w.under),
    away = (b.at || [0, 0]).map((v) => -v),
    room = deck ? deck.foot : S.board.room,
    others = deck ? masses(S).flatMap((m) => (m.under === w.under && m.id !== id ? groundOf(m) : [])) : grounds(S, [id]),
    c = pull(b, side, by, shift(room, away), shift(others, away));
  return c === b ? S : next(S, [c]);
}

/** The whole lot under a mass, or the biggest straight box in it. */
function reshape(S, id, fit) {
  const b = find(S, id),
    list = under(S, b).filter(([c, a]) => buildable(S, c) && a > ON_LOT * Math.min(area(groundOf(b)), areaOf(c.foot))).map(([c]) => c);
  if (b.up || !list.length) return S;
  const feet = linked(list),
    strips = feet.flatMap((c, i) => feet.slice(i + 1).flatMap((d) => between(c.foot, d.foot) || [])),
    whole = biggest(minus(join([...feet.flatMap((c) => c.foot), ...strips, ...groundOf(b)]), grounds(S, [id])));
  if (!whole || (fit !== 'box' && fit !== 'lot')) return S;
  const box = fit === 'box' && boxIn([whole]),
    c = { ...restacked(settled(S.things[id]), [box || whole], S.board.usual), box: box ? turned(box) : undefined };
  return next(S, [c]);
}

const ids = (S, list) => (Array.isArray(list) ? list.filter((i) => here(S.things[i])) : []);
const isLine = (l) => Array.isArray(l) && l.length === 2 && l.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite));

/** The board after one more change. The same board when the change does nothing. */
export function step(S, o) {
  const { usual } = S.board,
    b = S.things[o.id];
  // the whole board
  if (o.do === 'reset') return { ...S, things: S.things.map((x, i) => (x.cell ? x : S.first[i] && !S.first[i].cell ? S.first[i] : { ...x, into: null })), empty: false, parts: undefined, made: [] };
  if (o.do === 'empty') return { ...S, things: S.things.map((x) => (x.cell || !here(x) ? x : { ...x, into: null })), empty: true, made: [] };
  if (o.do === 'fill') {
    let T = S;
    for (const c of openLots(S)) T = next(T, [make(T, T.things.length, [biggest(freeIn(c, grounds(S)))], c.zone === 'deck' ? 'deck' : 'building', o.fit)]);
    return T === S ? S : { ...T, made: [] };
  }
  if (o.do === 'matchAll') {
    const set = masses(S).map((m) => fitted(S, m.id)).filter((m) => m !== S.things[m.id]);
    return set.length ? { ...next(S, set), made: [] } : S;
  }
  // the plan
  if (o.do === 'rule') return S.rules[o.zone] && o.set ? follow({ ...S, rules: { ...S.rules, [o.zone]: changeRule(S.rules[o.zone], o.set) }, made: [] }) : S;
  if (o.do === 'hold') return S.hold === !!o.on ? S : { ...S, hold: !!o.on, made: [] };
  if (o.do === 'zone') {
    const set = ids(S, o.ids).map((i) => S.things[i]).filter((c) => c.cell && c.zone !== o.to);
    return ZONES[o.to] && set.length ? follow(next(S, set.map((c) => ({ ...c, zone: o.to })))) : S;
  }
  if (o.do === 'plan') {
    const was = planRules();
    if (S.hold && S.things.every((x, i) => !x.cell || x === S.first[i]) && Object.keys(was).every((z) => ['least', 'most', 'start'].every((k) => was[z][k] === S.rules[z][k]))) return S;
    const things = S.things.map((x, i) => (x.cell ? (S.first[i] ? S.first[i] : { ...x, into: null }) : x));
    return follow({ ...S, things, rules: planRules(), hold: true, lines: {}, made: [] });
  }
  // lots and masses
  if (o.do === 'drop') return drop(S, o);
  if (o.do === 'merge') {
    const T = o.by && isMass(S.things[o.ids?.[1]]) ? step(S, { do: 'move', id: o.ids[1], by: o.by }) : S,
      U = merge(T, o.ids);
    return U === T ? S : U;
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
  if (o.do === 'put') return b.cell ? drop(S, { ids: [o.id], as: o.as, fit: o.fit }) : o.as === 'building' || o.as === 'deck' ? switchTo(S, o.id, o.as) : S;
  if (o.do === 'split') {
    const n = Math.min(MOST_PARTS, Math.round(o.n));
    if (o.by === 'lots') return b.cell ? S : cut(S, o.id, byLot(S, find(S, o.id)));
    return n > 1 ? cut(S, o.id, evenly(b.cell ? b.foot : groundOf(find(S, o.id)), n)) : S;
  }
  if (b.cell) return S;
  const byHand = b.made && { auto: false },
    keep = (c, more) => (c === b ? S : next(S, [more ? { ...c, ...more } : c])),
    to = (n) => floorsAllowed({ ...b, rule: ruleOn(S, { ...b, ...place(S, find(S, b.id)) }) }, n, S.hold);
  if (o.do === 'erase') return next(S, [{ ...b, into: null }]);
  if (o.do === 'more') return to(b.floors + 1) > b.floors ? keep(addFloor(b, usual), byHand) : S;
  if (o.do === 'less') return to(b.floors - 1) < b.floors ? keep(removeFloor(b, usual), byHand) : S;
  if (o.do === 'floors') return Number.isInteger(o.n) && o.n >= 0 && to(o.n) !== b.floors ? keep(setFloors(b, to(o.n), usual), byHand) : S;
  if (o.do === 'match') return keep(fitted(S, o.id));
  if (o.do === 'move') return Array.isArray(o.by) && o.by.every(Number.isFinite) && o.by.length === 2 ? next(S, [{ ...b, at: [0, 1].map((k) => (b.at ? b.at[k] : 0) + o.by[k]) }]) : S;
  if (o.do === 'back') return b.at ? next(S, [unmoved(S, b)]) : S;
  if (o.do === 'pull') return Number.isFinite(o.by) && o.by ? stretch(S, o.id, o.side, o.by) : S;
  if (o.do === 'shape') return reshape(S, o.id, o.fit);
  return S;
}

/** Where it was before it was moved. A drawn one with no other change is as drawn again. */
function unmoved(S, b) {
  const first = S.first[b.id],
    c = { ...b };
  delete c.at;
  return first && Object.keys(c).length === Object.keys(first).length && Object.keys(c).every((k) => c[k] === first[k]) ? first : c;
}

/** A building with a number of floors that its zone allows. */
function fitted(S, id) {
  const w = find(S, id);
  return match(S.things[id], S.board.usual, { ...w, ...place(S, w) }, S.rules);
}

/** Lots with a rule or for a deck, that are free and that no existing building stands on. */
export function openLots(S) {
  const list = grounds(S);
  return cells(S).filter(
    (c) =>
      (c.zone === 'deck' || ruleIn(S.rules, c.zone)) &&
      ZONES[c.zone].build &&
      area(freeIn(c, list)) > Math.max(LEAST, FREE * areaOf(c.foot)) &&
      !S.board.stays.some((s) => overlap(s.ground, c.foot) > ON_LOT * area(s.ground)),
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

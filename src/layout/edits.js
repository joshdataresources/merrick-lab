/*
 * Pure: the design as drawn and a list of changes in, the changed design out. Heights in ft.
 * There are two types of mass, a building and parking. A change is { do: 'more' | 'less' | 'match' | 'clear' | 'back', id },
 * { do: 'put', id, as: 'building' | 'deck' }, { do: 'drop', ids, as }, { do: 'move', id, by: [x, y] },
 * { do: 'pull', id, side, by }, { do: 'erase', id }, { do: 'combine', id, with }, or
 * { do: 'empty' | 'fill' | 'matchAll' | 'reset' }.
 *
 * The records after the plan's own are what is left over of a lot that something covers only in part. slot says which lot.
 *
 * into says what became of a record: undefined is on the board, a number is part of that one, and null is off the board.
 * Changes saved by older versions also have { do: 'add' | 'remove' | 'convert', id } and { do: 'build', id, as }, and
 * the use of a floor, which is not read any more.
 */
import { DECK_LEVELS, ZONES } from '../rules/zones.js';
import { common, join, meets, minus, overlap, pairs, polyArea, sweep } from './clip.js';

const REAL_FLOOR = 7; // a layer lower than this is a step in the roof, not a floor
const SLIVER = 25; // sq ft
const ON_LOT = 0.2; // share of a lot, or of a mass, that counts as standing on it. Same as tools/build_design.py
const ON_HOUSE = 0.25; // share of a house under a mass that takes the house down. Same as tools/build_design.py
const near = (a, b) => Math.abs(a - b) < 0.5;
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const sum = (list) => list.reduce((a, b) => a + b, 0);
const at = (b, y) => b.layers.filter((l) => l.y0 < y && l.y1 > y);
const areaAt = (b, y) => sum(at(b, y).flatMap((l) => l.polys.map(polyArea)));
const tall = (l) => l.y1 - l.y0 >= REAL_FLOOR;

/** The floors stacked under the highest point, from the ground up: [[bottom, top], ...]. */
function stack(b) {
  const out = [];
  for (let y = b.H; y > 0.5; y = out[0][0]) {
    const l = b.layers.filter((m) => near(m.y1, y) && m.y0 < y - 0.5).sort((m, n) => n.y0 - m.y0);
    out.unshift([(l.find(tall) || l[0]).y0, y]);
  }
  return out;
}

/**
 * The floor to copy or take out: the highest one above the ground that is as big as the floor under it and
 * that nothing starts or stops partway up. What stands on it keeps its shape and moves up or down.
 */
function typical(b) {
  const floors = stack(b);
  for (let i = floors.length - 1; i > 0; i--) {
    const [y0, y1] = floors[i],
      clean = b.layers.every((l) => l.y1 < y0 + 0.5 || l.y0 > y1 - 0.5 || (near(l.y0, y0) && near(l.y1, y1)) || (l.y0 < y0 - 0.5 && l.y1 > y1 + 0.5));
    if (y1 - y0 >= REAL_FLOOR && clean && areaAt(b, (y0 + y1) / 2) > 0.98 * areaAt(b, (floors[i - 1][0] + floors[i - 1][1]) / 2)) return [y0, y1];
  }
  return null;
}

/** Marks the layers whose top can be seen: those with less above them than their own size. */
const roofs = (layers) =>
  layers.map((l) => {
    const above = sum(layers.filter((m) => near(m.y0, l.y1)).flatMap((m) => m.polys.map(polyArea)));
    return { ...l, roof: above < sum(l.polys.map(polyArea)) - SLIVER };
  });

const isParking = (b) => !!(b.deck || b.lot);
/** What a building or parking covers on the ground. */
export const groundOf = (b) => (b.foot && (isParking(b) || b.open) ? b.foot : b.layers.filter((l) => l.y0 === 0).flatMap((l) => l.polys));
/** How far some polygons reach from west to east and from south to north, in ft. */
export const spread = (polys) =>
  [0, 1].map((k) => {
    const at = polys.flatMap((p) => p[0].map((c) => c[k]));
    return Math.max(...at) - Math.min(...at);
  });
/** A changed shape: the count of parking spaces in the model and the use it was switched from no longer fit. */
const reshaped = (b, o) => ({ ...b, ...o, stalls: undefined, turned: undefined });
const oneFloor = (polys, y1) => [{ y0: 0, y1, polys, roof: true }];

/** What the plan asks for where a building stands. On a lot marked for a deck, the zone in the model decides. */
export const ruleOf = (b) => [ZONES[b.zone], b.zone === 'deck' && ZONES[b.transect]].find((z) => z && z.floors);

/** Full floors or levels on one outline, at the usual heights. */
function box(foot, floors, deck, usual) {
  let y = 0;
  const layers = Array.from({ length: floors }, (_, i) => ({ y0: y, y1: (y += deck ? usual.level : i ? usual.upper : usual.ground), polys: foot, roof: i === floors - 1 }));
  return { layers, H: y, floors };
}

/** One more floor, or one more parking level. Surface parking becomes a deck. */
export function addFloor(b, usual) {
  if (b.open) return b;
  if (b.was) return b.was; // put back what was just removed
  if (b.lot) return reshaped(b, { deck: true, lot: false, layers: oneFloor(b.foot, usual.level), H: usual.level, floors: 1, base: b });
  const mid = typical(b);
  let layers, h;
  if (mid) {
    const [y0, y1] = mid;
    h = y1 - y0;
    layers = b.layers.flatMap((l) => {
      if (l.y1 < y0 + 0.5) return [l];
      if (l.y0 > y1 - 0.5) return [{ ...l, y0: l.y0 + h, y1: l.y1 + h }];
      if (near(l.y0, y0) && near(l.y1, y1)) return [{ ...l, roof: false }, { ...l, y0: l.y0 + h, y1: l.y1 + h }];
      return [{ ...l, y1: l.y1 + h }];
    });
  } else {
    // only a ground floor, or nothing but steps above it: the new floor goes on top
    h = isParking(b) ? usual.level : usual.upper;
    const top = b.layers.filter((l) => near(l.y1, b.H));
    layers = [...b.layers.map((l) => (top.includes(l) ? { ...l, roof: false } : l)), ...top.map((l) => ({ ...l, y0: l.y1, y1: l.y1 + h, roof: true }))];
  }
  return reshaped(b, { layers, H: b.H + h, floors: b.floors + 1, base: b });
}

/** One floor less, down to one. Parking goes on down to a surface lot. */
export function removeFloor(b, usual) {
  if (b.open || b.lot || (b.floors < 2 && !b.deck)) return b;
  if (b.base) return b.base; // take out what was just added
  if (b.deck && b.floors < 2) return reshaped(b, { deck: false, lot: true, layers: [], H: 0, floors: 0, was: b });
  // the two-level deck is drawn as one tall level with parking on its roof
  if (b.deck && stack(b).length < 2) return reshaped(b, { layers: oneFloor(b.foot, usual.level), H: usual.level, floors: 1, was: b });
  const mid = typical(b);
  let layers, H;
  if (mid) {
    const [y0, y1] = mid,
      h = y1 - y0;
    H = b.H - h;
    layers = b.layers.flatMap((l) => {
      if (l.y1 < y0 + 0.5) return [l];
      if (l.y0 > y1 - 0.5) return [{ ...l, y0: l.y0 - h, y1: l.y1 - h }];
      if (near(l.y0, y0) && near(l.y1, y1)) return [];
      return [{ ...l, y1: l.y1 - h }];
    });
  } else {
    // nothing but steps left above the ground floor: take the highest one off
    const floors = stack(b),
      cut = floors[floors.length - 1][0];
    layers = b.layers.filter((l) => l.y0 < cut - 0.5).map((l) => (l.y1 > cut + 0.5 && near(Math.max(...floors.map((f) => f[0])), cut) && l.y1 >= b.H - 0.5 ? { ...l, y1: cut } : l));
    H = Math.max(...layers.map((l) => l.y1));
  }
  return reshaped(b, { layers: roofs(layers), H, floors: b.floors - 1, was: b });
}

/** Not a limit from the plan. It only keeps a slip of the keyboard from drawing thousands of floors. */
export const MOST_FLOORS = 99;

/** The closest number of floors or levels it can have. Parking can be a surface lot, with none. */
export const floorsFor = (b, n) => Math.min(MOST_FLOORS, Math.max(isParking(b) ? 0 : 1, n));

/** A building or parking with n floors or levels. */
export function setFloors(b, n, usual) {
  if (b.open || !Number.isInteger(n) || n < 0) return b;
  const to = floorsFor(b, n);
  while (b.floors < to) b = addFloor(b, usual);
  while (b.floors > to) b = removeFloor(b, usual);
  return b;
}

/** A first building, or a first level of parking, on an original lot that has none. It covers the whole lot. */
export function build(b, as, usual) {
  if (!b.open || (as !== 'building' && as !== 'parking')) return b;
  const deck = as === 'parking',
    H = deck ? usual.level : usual.ground;
  return { ...b, name: `New ${as}`, open: false, made: true, deck, layers: oneFloor(b.foot, H), H, floors: 1 };
}

/** Parking on every level, in sq ft. */
export function parkingArea(b) {
  if (b.lot) return sum(b.foot.map(polyArea));
  const levels = stack(b).map(([y0, y1]) => areaAt(b, (y0 + y1) / 2));
  // the two-level deck counts the open level on its roof, which has no height of its own
  return sum(levels) + Math.max(0, b.floors - levels.length) * levels[levels.length - 1];
}

/**
 * Parking spaces: { n, about }. As drawn, they are the stalls in the model. Otherwise n is a rough number from the
 * area, at the rate the same parking had in the model, or at the usual one (each, in sq ft for one space).
 */
export const spacesIn = (b, each) => (b.stalls ? { n: b.stalls, about: false } : { n: parkingArea(b) / (b.perSpace ?? each), about: true });

/** The same floors at the usual heights for a building or for parking. */
function restack(b, usual, parking) {
  let y = 0;
  return stack(b).map(([y0, y1], i, all) => {
    const from = y;
    y += parking ? usual.level : i ? usual.upper : usual.ground;
    return { y0: from, y1: y, polys: at(b, (y0 + y1) / 2).flatMap((l) => l.polys), roof: i === all.length - 1 };
  });
}

/** "Grocery building, now parking", or "Former long garage", or the first name again when the type is the first one again. */
function renamed(b, parking) {
  if (b.made) return { name: b.name.replace(/^New (building|parking)/, `New ${parking ? 'parking' : 'building'}`) };
  const first = b.first || { name: b.name, parking: !parking },
    back = first.parking === parking;
  return { first, converted: !back, name: back ? first.name : parking ? `${first.name}, now parking` : `Former ${first.name[0].toLowerCase()}${first.name.slice(1)}` };
}

/**
 * A building or a parking deck in place of what stands there, on the same ground. A building follows the zone it is
 * in, and a deck gets the plan's two levels. Switched back with nothing else changed, the old one returns.
 * where has the zone, which is a different one after a move.
 */
export function put(b, as, usual, where = b) {
  const deck = as === 'deck';
  if ((!deck && as !== 'building') || (!b.open && !b.lot && !!b.deck === deck)) return b;
  if (b.turned && isParking(b.turned) === deck) return b.turned;
  const r = ruleOf(where),
    foot = b.foot || join(groundOf(b)),
    name = b.open ? { name: `New ${deck ? 'parking' : 'building'}` } : b.lot && deck ? {} : renamed(b, deck),
    // the plan has no height for the parks, so houses there start as tall as on its house lots
    floors = r ? r.drawn : b.park ? ZONES.T3.drawn : Math.max(1, b.floors);
  return {
    ...reshaped(b, box(foot, deck ? DECK_LEVELS : floors, deck, usual)),
    ...name,
    foot,
    deck,
    lot: false,
    open: false,
    made: b.open || b.made,
    boxed: true,
    turned: b.open ? undefined : b,
    was: undefined,
    base: undefined,
    lost: deck ? undefined : b.spaces,
  };
}

/** The floors that would fit a building to a zone, or its own when there is no rule for it. */
function fitted(b, where) {
  const r = ruleOf(where);
  return !r || b.open || isParking(b) ? b.floors : Math.min(r.floors[1], Math.max(r.floors[0], b.floors));
}
/** True when there is nothing to fit: the building already follows its zone, or the plan has no rule for it. */
export const fits = (b) => fitted(b, b) === b.floors;

/** A building with as many floors as its zone asks for. */
export function match(b, usual, where = b) {
  const n = fitted(b, where);
  while (b.floors < n) b = addFloor(b, usual);
  while (b.floors > n) b = removeFloor(b, usual);
  return b;
}

/**
 * Parking becomes a building, or a building becomes parking, with the same shape and floors. Surface parking gets
 * one ground floor. Lots are combined this way, and changes saved by older versions use it.
 */
export function convert(b, usual) {
  if (b.open) return b;
  if (b.turned) return b.turned; // switched back with nothing else changed
  const parking = !isParking(b),
    layers = b.lot ? oneFloor(b.foot, usual.ground) : b.made || b.boxed ? restack(b, usual, parking) : b.layers;
  return {
    ...b,
    ...renamed(b, parking),
    turned: b,
    was: undefined,
    base: undefined,
    deck: parking,
    lot: false,
    foot: parking ? join(groundOf(b)) : b.foot,
    stalls: undefined,
    lost: parking ? undefined : b.spaces,
    layers,
    H: Math.max(...layers.map((l) => l.y1)),
    floors: b.lot ? 1 : Math.min(b.floors, stack(b).length),
  };
}

const listed = (n) => (n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`);

/** "Boulevard, lots 6 and 7" when the lots are numbered on one street, otherwise the first one's name. */
function nameOf(a, b) {
  const [p, q] = [a, b].map((x) => /^(.*), lots? ([\d, and]+)$/.exec(x.name));
  if (p && q && p[1] === q[1]) {
    const n = [...p[2].matchAll(/\d+/g), ...q[2].matchAll(/\d+/g)].map((m) => +m[0]).sort((x, y) => x - y);
    return `${p[1]}, lots ${listed(n)}`;
  }
  return a.name === 'Building' ? 'Combined building' : a.name.replace(/(, combined)?$/, ', combined');
}

/** One building, or one parking deck, on both lots, with the first one's use and floors. strips are the gaps between them. */
export function combine(a, b, strips, usual) {
  const parking = isParking(a);
  let c = b.open ? build(b, parking ? 'parking' : 'building', usual) : isParking(b) === parking ? b : convert(b, usual);
  while (c.floors < a.floors) c = addFloor(c, usual);
  while (c.floors > a.floors) c = removeFloor(c, usual);
  const A = stack(a),
    B = stack(c),
    polysAt = (x, [y0, y1]) => at(x, (y0 + y1) / 2).flatMap((l) => l.polys),
    joined = (p, q) => join([...p, ...q, ...strips.filter((s) => meets(s, p) && meets(s, q))]).filter((s) => polyArea(s) > SLIVER),
    layers = A.map(([y0, y1], i) => ({ y0, y1, polys: joined(polysAt(a, A[i]), polysAt(c, B[Math.min(i, B.length - 1)])), roof: true })),
    had = [a, b].flatMap((x) => x.spaces || []),
    spaces = had.length ? { n: sum(had.map((s) => s.n)), about: had.some((s) => s.about) } : undefined,
    // each part keeps its own rate, so together they have as many spaces as before
    ground = [a, c].map((x) => sum(groundOf(x).map(polyArea))),
    rates = [a, c].map((x) => x.perSpace ?? usual.perSpace);
  return {
    ...reshaped(a, { was: undefined, base: undefined, first: undefined }),
    name: nameOf(a, b),
    min: Math.min(a.min, b.min),
    ids: [...a.ids, ...b.ids],
    on: [...new Set([...a.on, ...b.on])],
    houses: [...new Set([...(a.houses || []), ...(b.houses || [])])],
    foot: joined(groundOf(a), groundOf(b)),
    layers: roofs(layers),
    spaces,
    perSpace: sum(ground) / sum(ground.map((g, i) => g / rates[i])),
    lost: parking ? undefined : spaces,
    combined: true,
    converted: a.converted || c.converted,
  };
}

const strips = (links, a, b) =>
  links.filter(([i, j]) => (a.ids.includes(i) && b.ids.includes(j)) || (a.ids.includes(j) && b.ids.includes(i))).flatMap((l) => l[2].map((p) => p.map(pairs)));

/** The buildings and parking that can be combined with one building. One that was moved is not next to anything. */
export function neighbors(P, links, id) {
  const a = P[id],
    home = (i) => (P[i].into === undefined ? i : P[i].into),
    near = (i) => home(i) !== null && !P[home(i)].at,
    out = new Set();
  for (const [i, j] of links) {
    if (home(i) === id && near(j)) out.add(home(j));
    if (home(j) === id && near(i)) out.add(home(i));
  }
  out.delete(id);
  return a && a.into === undefined && !a.at ? [...out] : [];
}

/**
 * The usual heights in the design as drawn: the middle value for ground floors, for upper floors and for parking
 * levels. perSpace is the sq ft for one parking space in the deck with as many levels as a new one gets.
 */
export function usualFloors(plan) {
  const two = plan.find((b) => b.deck && b.stalls && b.floors === DECK_LEVELS),
    s = plan.filter((b) => !isParking(b) && !b.open && !b.site).map(stack),
    heights = (f) => f.map(([y0, y1]) => Math.round((y1 - y0) * 10) / 10);
  return {
    ground: middle(s.map((f) => f[0][1])),
    upper: middle(s.flatMap((f) => heights(f.slice(1)))),
    // the decks with every level drawn
    level: middle(plan.filter((b) => b.deck && b.layers.length === b.floors).flatMap((b) => heights(stack(b)))),
    perSpace: two && parkingArea(two) / two.stalls,
  };
}

const shift = (polys, [dx, dy]) => polys.map((p) => p.map((r) => r.map(([x, y]) => [x + dx, y + dy])));

/** The original lots under a mass, and the zone that most of it is in. A mass in the street has neither. */
function standsOn(ground, lots) {
  const area = sum(ground.map(polyArea)),
    by = {},
    on = [];
  lots.forEach((l, k) => {
    const s = overlap(ground, [l.poly]);
    if (!s) return;
    by[l.z] = (by[l.z] || 0) + s;
    if (s > ON_LOT * Math.min(area, polyArea(l.poly))) on.push(k);
  });
  return { on, zone: Object.keys(by).sort((p, q) => by[q] - by[p])[0] };
}

/** The deck that a building was moved onto: the highest one with at least half of the building over it. Moving a deck lifts nothing that stayed. */
export function landing(P, b) {
  if (!b.at || isParking(b)) return undefined;
  const ground = groundOf(b),
    half = sum(ground.map(polyArea)) / 2;
  return P.filter((d) => d.deck && d.into === undefined && overlap(ground, d.foot) > half).sort((p, q) => q.H - p.H)[0];
}

/** A mass moved on the ground, in ft. */
export const moved = (b, by) => ({
  ...b,
  at: b.at ? [b.at[0] + by[0], b.at[1] + by[1]] : by,
  foot: b.foot && shift(b.foot, by),
  layers: b.layers.map((l) => ({ ...l, polys: shift(l.polys, by) })),
});

/** As much of a move as keeps the whole mass on the model, in tenths of a foot. base: [x0, y0, x1, y1]. */
export function keepOn(b, by, base) {
  const corners = groundOf(b).flatMap((p) => p[0]);
  return [0, 1].map((k) => {
    const at = corners.map((c) => c[k]),
      lo = Math.min(0, base[k] - Math.min(...at)),
      hi = Math.max(0, base[k + 2] - Math.max(...at));
    return Math.round(Math.min(hi, Math.max(lo, by[k])) * 10) / 10 || 0;
  });
}

const SIDES = { east: [1, 0], west: [-1, 0], north: [0, 1], south: [0, -1] };
const EDGE = 3; // ft. A tree in a park this close to what is built there goes too
const LEAST = 400; // sq ft. A building or parking is not pushed in below this
const SNAP = 8; // ft
const SLOTS = [1, 2, 3]; // up to this many more buildings or parking can share one lot with the first

/** The furthest point of some polygons on one side. */
const edge = (polys, [sx, sy]) => polys.reduce((m, p) => p[0].reduce((n, [x, y]) => Math.max(n, x * sx + y * sy), m), -Infinity);

/**
 * One side of a building or parking moved out (by above 0) or in, in ft, on every floor. Moving out, it stays on the
 * lots (room) and off what else stands there (others).
 */
export function pull(b, side, by, room, others) {
  const dir = SIDES[side];
  if (!dir || !by || b.open) return b;
  const step = dir.map((v) => v * by),
    known = new Map(),
    // everything past the line that the side is pushed in to
    line = edge(groundOf(b), dir) + by,
    far = 1e5,
    across = [dir[1], dir[0]],
    at = (along, side) => [0, 1].map((k) => dir[k] * along + across[k] * side),
    beyond = [[at(line, -far), at(line + far, -far), at(line + far, far), at(line, far)]];
  const reshape = (polys) => {
    // most floors have the same outline
    const key = JSON.stringify(polys);
    if (!known.has(key)) {
      let out;
      if (by < 0) out = minus(polys, [beyond]);
      else {
        const more = minus(common(polys.flatMap((p) => sweep(p, step)), room), [...others, ...polys.map((p) => [p[0]])], true);
        // a piece on the far side of a street or of another building does not belong to this one
        out = more.length ? join([...polys, ...more]).filter((p) => overlap([p], polys) > 1) : polys;
      }
      known.set(key, out);
    }
    return known.get(key);
  };
  const foot = b.foot && reshape(b.foot),
    layers = roofs(b.layers.map((l) => ({ ...l, polys: reshape(l.polys) })).filter((l) => l.polys.length));
  if (sum((b.lot ? foot : layers.filter((l) => l.y0 === 0).flatMap((l) => l.polys)).map(polyArea)) < LEAST) return b;
  const c = reshaped(b, { foot, layers, was: undefined, base: undefined, pulled: true, boxed: b.boxed });
  if (b.lot || layers.length === b.layers.length) return c;
  // a small top floor was pushed away
  c.H = Math.max(...layers.map((l) => l.y1));
  return { ...c, floors: stack(c).length };
}

/** A pull that ends at the edge of a lot or a building when it comes close to one. near: their outlines. */
export function snap(b, side, by, near) {
  const dir = SIDES[side],
    across = [dir[1], dir[0]].map(Math.abs),
    own = groundOf(b),
    from = edge(own, dir),
    [lo, hi] = [-edge(own, across.map((v) => -v)), edge(own, across)];
  const stops = near
    .filter((p) => edge(p, across) > lo + 5 && -edge(p, across.map((v) => -v)) < hi - 5)
    .flatMap((p) => [edge(p, dir), -edge(p, dir.map((v) => -v))])
    .map((v) => v - from)
    .filter((v) => Math.abs(v - by) < SNAP);
  return stops.length ? stops.reduce((p, q) => (Math.abs(p - by) < Math.abs(q - by) ? p : q)) : by;
}

/**
 * The design after every change, in order. Changes that make no sense are skipped. lots are the original ones with
 * their zones, and room is the ground that something can be stretched over.
 */
export function replay(plan, links, ops, lots = [], room = []) {
  const usual = usualFloors(plan),
    n = plan.length,
    start = plan.map((b) => ({
      ...b,
      ids: [b.id],
      changed: false,
      spaces: isParking(b) ? spacesIn(b, usual.perSpace) : undefined,
      perSpace: b.stalls ? parkingArea(b) / b.stalls : undefined,
      into: b.site ? null : undefined,
    }));
  for (const k of SLOTS)
    for (const b of plan)
      start.push({ id: n * k + b.id, slot: b.id, name: b.open || b.site ? b.name : 'Open ground', site: b.site, park: b.park, ids: [n * k + b.id], on: b.on, zone: b.zone, transect: b.transect, min: b.min, H: 0, floors: 0, open: false, into: null, houses: [], foot: [], layers: [], changed: false });
  const P = [...start],
    spot = {}; // how far each mass was moved. Its shape is kept as drawn until the end, so any change still fits it
  let plots,
    empty = false;
  const groundAt = (i) => (spot[i] ? shift(groundOf(P[i]), spot[i]) : groundOf(P[i]));
  const place = (i) => {
    if (!spot[i] && !P[i].pulled) return P[i];
    plots = plots || lots.map((l) => ({ z: l.z, poly: [pairs(l.p)] }));
    return standsOn(groundAt(i), plots);
  };
  /** What an open lot looks like with nothing on it, or the ground that something drawn stood on. */
  const bare = (i) => {
    const b = start[i];
    if (b.open || i >= n) return b;
    if (b.site) return { ...b, open: true, into: undefined };
    if (empty) return { ...b, into: null, layers: [] };
    return { ...b, name: 'Open ground', open: true, erased: true, lot: false, deck: false, layers: [], H: 0, floors: 0, stalls: undefined, spaces: undefined, houses: [], foot: b.foot || join(groundOf(b)) };
  };
  const free = (i) => P[i].into === undefined && !P[i].open && !!(spot[i] || P[i].pulled || i >= n);
  /** The ground of everything that was moved or stretched, or that shares a lot. Only those can lie over another lot. */
  const loose = () => P.flatMap((b, i) => (free(i) ? groundAt(i) : []));
  /** Opens what is left of each lot that something covers only in part, or was moved away from. */
  const offer = () => {
    const over = loose();
    for (let i = n; i < P.length; i++) if (P[i].open) P[i] = start[i];
    if (!over.length) return;
    for (let i = 0; i < n; i++) {
      const own = P[i].into === undefined ? i : P[i].into,
        lot = own === null || P[own].open || !free(own) ? null : bare(i);
      if (!lot || lot.into === null) continue;
      const foot = minus(lot.foot, over).filter((p) => polyArea(p) > LEAST),
        k = foot.length ? SLOTS.find((m) => P[n * m + i].into === null) : undefined;
      if (k) P[n * k + i] = { ...start[n * k + i], foot, open: true, into: undefined, erased: !lot.site && !start[i].open };
    }
  };
  const taken = (b, by = loose()) => overlap(b.foot, by) > SLIVER;
  const left = (b) => (taken(b) ? minus(b.foot, loose()) : b.foot);
  const join2 = (i, j) => {
    const a = P[i],
      b = P[j].open ? { ...P[j], foot: left(P[j]) } : P[j];
    if (!b.foot || b.foot.length) P[i] = combine(a, b, strips(links, a, b), usual);
    else return;
    for (const k of b.ids) P[k] = { ...P[k], into: i, layers: [] };
  };
  const beside = (i, j) => !spot[i] && !spot[j] && neighbors(P, links, i).includes(j);
  const onto = (i, as) => {
    const a = P[i],
      foot = a.open ? left(a) : a.foot;
    if (!a.open || foot.length) P[i] = put(foot === a.foot ? a : { ...a, foot }, as, usual, place(i));
  };
  for (const o of ops) {
    // what is left over depends on everything before, so it is worked out when a change needs it
    if (o.do === 'fill' || o.id >= n || (Array.isArray(o.ids) && o.ids.some((i) => i >= n))) offer();
    if (o.do === 'reset' || o.do === 'empty') {
      empty = o.do === 'empty';
      for (const i in spot) delete spot[i];
      start.forEach((b, i) => (P[i] = empty ? bare(i) : b));
    }
    if (o.do === 'fill' || o.do === 'matchAll')
      P.forEach((b, i) => {
        if (b.into !== undefined) return;
        if (o.do === 'matchAll') P[i] = match(b, usual, place(i));
        else if (b.open && (b.zone === 'deck' || ruleOf(b)) && !taken(b)) P[i] = put(b, b.zone === 'deck' ? 'deck' : 'building', usual);
      });
    const here = (i) => P[i] && P[i].into === undefined;
    if (o.do === 'drop' && Array.isArray(o.ids) && here(o.ids[0])) {
      const [i, ...rest] = o.ids;
      onto(i, o.as);
      // one lot at a time, starting with those that touch, until no more can be reached
      for (let n = P[i].open ? 0 : rest.length; n > 0; n--) {
        const j = rest.find((k) => here(k) && P[k].open && beside(i, k));
        if (j === undefined) break;
        join2(i, j);
      }
    }
    const a = P[o.id];
    if (!a || a.into !== undefined) continue;
    if (o.do === 'more' || o.do === 'add') P[o.id] = addFloor(a, usual);
    else if (o.do === 'less' || o.do === 'remove') P[o.id] = removeFloor(a, usual);
    else if (o.do === 'floors') P[o.id] = setFloors(a, o.n, usual);
    else if (o.do === 'put') onto(o.id, o.as);
    else if (o.do === 'match') P[o.id] = match(a, usual, place(o.id));
    else if (o.do === 'move' && !a.open && Array.isArray(o.by)) spot[o.id] = [0, 1].map((k) => (spot[o.id] ? spot[o.id][k] : 0) + o.by[k]);
    else if (o.do === 'back') delete spot[o.id];
    else if (o.do === 'pull' && !a.open) {
      const own = spot[o.id] || [0, 0],
        away = own.map((v) => -v),
        others = P.flatMap((b, i) => (b.into === undefined && !b.open && i !== o.id ? groundAt(i) : []));
      P[o.id] = pull(a, o.side, o.by, shift(room, away), shift(others, away));
    } else if (o.do === 'convert') P[o.id] = convert(a, usual);
    else if (o.do === 'build') P[o.id] = build(a, o.as, usual);
    else if ((o.do === 'erase' && !a.open) || (o.do === 'clear' && a.ids.every((i) => start[i].open))) {
      delete spot[o.id];
      for (const i of a.ids) P[i] = bare(i);
    } else if (o.do === 'combine' && !a.open && beside(o.id, o.with)) join2(o.id, o.with);
  }
  offer();
  const over = loose(),
    last = P.reduce((m, b, i) => (b.into === null ? m : i), 0);
  // nothing past the plan's own records when no lot is shared
  P.length = Math.max(n, last + 1);
  const out = P.map((b, i) => {
    if (b.into === null) return b;
    if (b.open) {
      if (b.into !== undefined || !taken(b, over)) return b;
      const foot = minus(b.foot, over);
      return foot.length ? { ...b, foot, taken: true } : { ...b, into: null };
    }
    if (spot[i]) return { ...moved(b, spot[i]), ...place(i), transect: undefined, min: undefined, home: b.foot, changed: true };
    if (b === start[i]) return b;
    return b.pulled && b.into === undefined ? { ...b, ...place(i), home: start[i].foot, changed: true } : { ...b, changed: true };
  });
  if (!Object.keys(spot).length) return out;
  return out.map((b) => {
    const d = landing(out, b);
    return d ? { ...b, up: d.H, under: d.id } : b;
  });
}

/** True when a point is inside a polygon and not in one of its holes. */
export const inside = (poly, [x, y]) =>
  poly.reduce((odd, r) => {
    r.forEach(([x0, y0], i) => {
      const [x1, y1] = r[(i + r.length - 1) % r.length];
      if (y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) odd = !odd;
    });
    return odd;
  }, false);

/** Moved or stretched, so it can stand on more than its own lots. */
const wide = (b) => b.into === undefined && !!(b.at || b.pulled);

/**
 * The trees, without the ones that stood on parking or an original lot that was changed, or where something was moved
 * to. Each tree starts with x and y in ft. hidden: the new buildings are not shown, so trees on a deck's roof go too.
 */
export function treesLeft(trees, P, hidden = false) {
  const gone = P.filter((b) => b.foot && !b.park && !(b.site && b.into === null) && (b.changed || b.erased || b.into !== undefined || (hidden && b.deck)))
      .flatMap((b) => b.home || b.foot)
      .concat(P.filter(wide).flatMap(groundOf)),
    // a park keeps its trees on the part that is not built on, except the ones right at the edge
    parks = P.filter((b) => b.park && !b.open && b.into === undefined).flatMap(groundOf),
    edge = [[0, 0], [EDGE, 0], [-EDGE, 0], [0, EDGE], [0, -EDGE]];
  if (!gone.length && !parks.length) return trees;
  return trees.filter((t) => !gone.some((p) => inside(p, t)) && !parks.some((p) => edge.some(([x, y]) => inside(p, [t[0] + x, t[1] + y]))));
}

/** The houses, by their place in the list, that stood on the original lots built on or where something was moved to. boxes: [x0, y0, x1, y1] for each. */
export function housesGone(P, boxes = []) {
  const gone = new Set(P.filter((b) => b.houses && b.into !== null && (!b.open || b.into !== undefined)).flatMap((b) => b.houses)),
    ground = P.filter(wide).flatMap(groundOf);
  if (ground.length)
    boxes.forEach(([x0, y0, x1, y1], h) => {
      if (overlap(ground, [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]]) > ON_HOUSE * (x1 - x0) * (y1 - y0)) gone.add(h);
    });
  return gone;
}

/*
 * Pure: what can be done to one building or one parking: floors, its type, its zone's height, a side moved, a neighbor
 * taken in. There are two types of mass, a building and parking. Heights in ft. board.js puts these together.
 */
import { HOME } from './homes.js';
import { DECK_LEVELS, MOST_PARKING, planRules, RAMP, ruleIn } from '../rules/zones.js';
import { common, join, meets, minus, overlap, polyArea, ringArea, sweep } from './clip.js';
import { bounds, boxIn, turn } from './shape.js';

const REAL_FLOOR = 7; // a layer lower than this is a step in the roof, not a floor
const SLIVER = 25; // sq ft
const near = (a, b) => Math.abs(a - b) < 0.5;
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const sum = (list) => list.reduce((a, b) => a + b, 0);
const at = (b, y) => b.layers.filter((l) => l.y0 < y && l.y1 > y);
const areaAt = (b, y) => sum(at(b, y).flatMap((l) => l.polys.map(polyArea)));
const tall = (l) => l.y1 - l.y0 >= REAL_FLOOR;

/** The floors stacked under the highest point, from the ground up: [[bottom, top], ...]. */
export function stack(b) {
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
const equal = (p, q) => p === q || (Math.abs(sum(p.map(polyArea)) - sum(q.map(polyArea))) < 1 && overlap(p, q) > sum(p.map(polyArea)) - 1);
/** The highest level of a deck, where a building can stand. The ground it covers when they are all the same. */
export function roofOf(b) {
  const top = b.deck ? b.layers.filter((l) => near(l.y1, b.H)).flatMap((l) => l.polys) : [];
  return !top.length || equal(top, b.foot) ? groundOf(b) : top;
}
/** The ground that every level of a deck covers. */
export const shared = (b) => b.layers.reduce((p, l) => (equal(l.polys, p) ? p : common(p, l.polys)), b.foot);
/** How far some polygons reach from west to east and from south to north, in ft. */
export const spread = (polys) =>
  [0, 1].map((k) => {
    const at = polys.flatMap((p) => p[0].map((c) => c[k]));
    return Math.max(...at) - Math.min(...at);
  });
/** A changed shape: the count of parking spaces in the model and the use it was switched from no longer fit. */
const reshaped = (b, o) => ({ ...b, ...o, stalls: undefined, turned: undefined });
const oneFloor = (polys, y1) => [{ y0: 0, y1, polys, roof: true }];

/** The rule where a building stands: { least, most, start }. On a lot marked for a deck, the zone in the model decides. */
export const ruleOf = (b, rules = planRules()) => ruleIn(rules, b.zone) || (b.zone === 'deck' ? ruleIn(rules, b.transect) : undefined);

/** How high a floor usually is, by its number from the ground. A parking floor is as high as a level of a deck. */
const usually = (usual, i, parking) => (parking ? usual.level : i ? usual.upper : usual.ground);
const useAt = (b, [y0, y1]) => at(b, (y0 + y1) / 2)[0]?.use;
/** What each floor of a building is for, from the ground up, or nothing when no floor has a use. See uses.js. */
function usesOf(b) {
  const list = isParking(b) || b.open ? [] : stack(b).map((f) => useAt(b, f));
  return list.some(Boolean) ? list : undefined;
}
/**
 * The floors of a building, one layer for each, with a use for each. A floor that becomes parking gets the height of a deck
 * level and remembers the one it had (high), and gets that back later. Everything above moves along.
 */
export function withUses(floors, uses, usual) {
  let up = 0;
  const cents = (v) => Math.round(v * 100) / 100;
  return floors.map((l, i) => {
    const at = Math.abs(up) > 0.001 ? { ...l, y0: cents(l.y0 + up), y1: cents(l.y1 + up) } : l,
      use = uses[i] ?? undefined;
    if (use === l.use) return at;
    const { use: was, high, ...rest } = at,
      h = l.y1 - l.y0,
      to = use === 'parking' ? usual.level : was === 'parking' ? (high ?? usually(usual, i)) : h;
    up += to - h;
    return { ...rest, ...(to !== h && { y1: cents(at.y0 + to) }), ...(use && { use }), ...(use === 'parking' && { high: h }) };
  });
}

/** Uses without more parking floors than that, from the ground up. The others go with the type of the building. */
const capped = (uses) => {
  let n = 0;
  return uses.map((u) => (u === 'parking' && ++n > MOST_PARKING ? undefined : u));
};

/** Full floors or levels on one outline, at the usual heights. uses: what they are for. With more floors than that, the rest are like the top one. */
function box(foot, floors, deck, usual, uses) {
  let y = 0;
  const list = uses && capped(Array.from({ length: floors }, (_, i) => uses[Math.min(i, uses.length - 1)]));
  const layers = Array.from({ length: floors }, (_, i) => {
    const use = list?.[i];
    return { y0: y, y1: (y += usually(usual, i, deck || use === 'parking')), polys: foot, roof: i === floors - 1, ...(use && { use }) };
  });
  return { layers, H: y, floors };
}

/** The same number of floors or levels on another outline. */
export const restacked = (b, foot, usual) => ({ ...reshaped(b, b.lot ? {} : box(foot, b.floors, !!b.deck, usual, usesOf(b))), foot, boxed: true });

/** The height and the floors of something whose shape was cut. */
export function recount(b) {
  if (b.lot) return b;
  const layers = roofs(b.layers),
    c = { ...b, layers, H: Math.max(0, ...layers.map((l) => l.y1)) };
  return near(c.H, b.H) ? c : { ...c, floors: stack(c).length };
}

/** One more floor, or one more parking level. Surface parking becomes a deck. */
export function addFloor(b, usual) {
  if (b.open) return b;
  if (b.was) return b.was; // put back what was just removed
  if (b.lot) return reshaped(b, { deck: true, lot: false, layers: oneFloor(b.foot, usual.level), H: usual.level, floors: 1, base: b });
  // the two-level deck is drawn as one tall level with parking on its roof. With one more, every level is drawn
  if (b.deck && stack(b).length < b.floors) return { ...restacked({ ...b, floors: b.floors + 1 }, b.foot, usual), base: b, boxed: b.boxed };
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
    const top = b.layers.filter((l) => near(l.y1, b.H)),
      // it copies what the floor is for, but not the height that a ground floor had before it was parking
      copy = ({ high, ...l }) => l;
    h = usually(usual, 1, isParking(b) || top[0].use === 'parking');
    layers = [...b.layers.map((l) => (top.includes(l) ? { ...l, roof: false } : l)), ...top.map((l) => ({ ...copy(l), y0: l.y1, y1: l.y1 + h, roof: true }))];
  }
  const c = reshaped(b, { layers, H: b.H + h, floors: b.floors + 1, base: b }),
    uses = usesOf(c),
    fewer = uses && capped(uses);
  if (!fewer || fewer.every((u, i) => u === uses[i])) return c;
  layers = withUses(layers, fewer, usual);
  return { ...c, layers, H: layers[layers.length - 1].y1 };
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
export const floorsFor = (b, n) => Math.min(b.home ? HOME.most : MOST_FLOORS, Math.max(isParking(b) ? 0 : 1, n));

/** A building or parking with n floors or levels. */
export function setFloors(b, n, usual) {
  if (b.open || !Number.isInteger(n) || n < 0) return b;
  const to = floorsFor(b, n);
  while (b.floors < to) b = addFloor(b, usual);
  while (b.floors > to) b = removeFloor(b, usual);
  return b;
}

/** The opening for the ramp in the middle of a deck, along the longer way: [x0, y0, x1, y1, 1], or nothing where there is no room for it. */
export function rampIn(foot) {
  const { w, l, side, end } = RAMP,
    box = boxIn(foot);
  if (!box) return undefined;
  const [x0, y0, x1, y1] = bounds([box]);
  // a box that stands on a slant has no room along the streets
  if (Math.abs(polyArea(box) - (x1 - x0) * (y1 - y0)) > 0.02 * polyArea(box)) return undefined;
  const long = y1 - y0 >= x1 - x0,
    [a, b] = long ? [x1 - x0, y1 - y0] : [y1 - y0, x1 - x0];
  if (a < w + 2 * side || b < l + 2 * end) return undefined;
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2],
    [p, q] = long ? [w / 2, l / 2] : [l / 2, w / 2];
  return [cx - p, cy - q, cx + p, cy + q, 1].map((v) => Math.round(v * 10) / 10);
}
const rampBox = ([x0, y0, x1, y1]) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]];
/** The ramp opening of a deck with more than one level, which goes through all of them. The one it had stays where it is for as long as it is inside. */
export function rampOf(b) {
  if (!b.deck || b.floors < 2) return undefined;
  const foot = shared(b);
  if (b.ramp && overlap([rampBox(b.ramp)], foot) > 0.98 * polyArea(rampBox(b.ramp))) return b.ramp;
  return b.made || b.ramp || b.converted || b.combined ? rampIn(foot) : undefined;
}

/** A first building, or a first level of parking, on an original lot that has none. It covers the whole lot. */
export function build(b, as, usual) {
  if (!b.open || (as !== 'building' && as !== 'parking')) return b;
  const deck = as === 'parking',
    H = deck ? usual.level : usual.ground;
  return { ...b, name: deck ? 'Parking' : 'Building', open: false, made: true, deck, layers: oneFloor(b.foot, H), H, floors: 1 };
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
  if (b.made) return { name: b.name.replace(/^(Building|Parking)/, parking ? 'Parking' : 'Building') };
  const first = b.first || { name: b.name, parking: !parking },
    back = first.parking === parking;
  return { first, converted: !back, name: back ? first.name : parking ? `${first.name}, now parking` : `Former ${first.name[0].toLowerCase()}${first.name.slice(1)}` };
}

/**
 * A building or a parking deck in place of what stands there, on the same ground. A building follows the zone it is
 * in, and a deck gets the plan's two levels. Switched back with nothing else changed, the old one returns. With a change in
 * between, it still gets the floors or the levels it had. where has the zone, which is a different one after a move.
 */
export function put(b, as, usual, where = b, rules = planRules()) {
  const deck = as === 'deck';
  if ((!deck && as !== 'building') || (!b.open && !b.lot && !!b.deck === deck)) return b;
  if (b.turned && isParking(b.turned) === deck) return b.turned;
  const r = ruleOf(where, rules),
    foot = b.foot || join(groundOf(b)),
    name = b.open ? { name: deck ? 'Parking' : 'Building' } : b.lot && deck ? {} : renamed(b, deck),
    had = { ...b.had, ...(b.open ? {} : { [isParking(b) ? 'deck' : 'building']: b.floors }), ...(b.ramp && { ramp: b.ramp }), ...(deck && usesOf(b) && { uses: usesOf(b) }) },
    // the plan has no height for the parks, so houses there start as tall as on its house lots
    first = r ? r.start : (where.park && ruleIn(rules, 'T3')?.start) || Math.max(1, b.floors),
    floors = had.building === undefined ? first : r ? Math.min(r.most, Math.max(r.least, had.building)) : had.building,
    levels = (!b.lot && had.deck) || rules.deck.start;
  return {
    ...reshaped(b, box(foot, deck ? levels : floors, deck, usual, deck ? undefined : had.uses)),
    ...name,
    had,
    ramp: deck ? had.ramp : undefined,
    foot,
    deck,
    lot: false,
    open: false,
    made: b.open || b.made,
    boxed: true,
    turned: b.open ? undefined : b,
    was: undefined,
    base: undefined,
    lost: deck ? undefined : spacesLost(b, usual),
  };
}

/** The parking that goes when a building takes its place. */
const spacesLost = (b, usual) => b.spaces || (isParking(b) && !b.open ? spacesIn(b, usual.perSpace) : undefined);

/** The floors that would fit a building to a zone, or its own when there is no rule for it. */
function fitted(b, where, rules) {
  const r = ruleOf(where, rules);
  return !r || b.open || isParking(b) ? b.floors : Math.min(r.most, Math.max(r.least, b.floors));
}
/** True when there is nothing to fit: the building already follows its zone, or the plan has no rule for it. */
export const fits = (b, rules) => fitted(b, b, rules) === b.floors;

/** A building with as many floors as its zone asks for. */
export function match(b, usual, where = b, rules) {
  const n = fitted(b, where, rules);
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
    lost: parking ? undefined : spacesLost(b, usual),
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

/** One building, or one parking deck, on both lots. A building has the first one's floors and uses, and where it has no use, the other one's. Parking has the most levels of the two. strips are the gaps between them. */
export function combine(a, b, strips, usual) {
  const parking = isParking(a);
  if (parking && isParking(b) && b.floors > a.floors) a = { ...setFloors(a, b.floors, usual), min: a.min };
  // a deck drawn as one tall level takes the levels of the other one
  if (parking && a.deck && stack(a).length < a.floors) a = restacked(a, a.foot, usual);
  let c = b.open ? build(b, parking ? 'parking' : 'building', usual) : isParking(b) === parking ? b : convert(b, usual);
  while (c.floors < a.floors) c = addFloor(c, usual);
  while (c.floors > a.floors) c = removeFloor(c, usual);
  if (parking && c.deck && stack(c).length < c.floors) c = restacked(c, c.foot, usual);
  const A = stack(a),
    B = stack(c),
    polysAt = (x, [y0, y1]) => at(x, (y0 + y1) / 2).flatMap((l) => l.polys),
    joined = (p, q) => join([...p, ...q, ...strips.filter((s) => meets(s, p) && meets(s, q))]).filter((s) => polyArea(s) > SLIVER),
    other = (i) => B[Math.min(i, B.length - 1)],
    floors = A.map(([y0, y1], i) => ({ y0, y1, polys: joined(polysAt(a, A[i]), polysAt(c, other(i))), roof: true })),
    used = !parking && (usesOf(a) || usesOf(c)),
    // the first one's own parking floors have their height already
    own = (l, i) => (({ use, high }) => ({ ...l, ...(use && { use }), ...(high && { high }) }))(at(a, (A[i][0] + A[i][1]) / 2)[0]),
    layers = used ? withUses(floors.map(own), capped(A.map((f, i) => useAt(a, f) ?? useAt(c, other(i)))), usual) : floors,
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
    on: [...new Set([...(a.on || []), ...(b.on || [])])],
    houses: [...new Set([...(a.houses || []), ...(b.houses || [])])],
    foot: joined(groundOf(a), groundOf(b)),
    layers: roofs(layers),
    ...(used && { H: layers[layers.length - 1].y1 }),
    spaces,
    perSpace: sum(ground) / sum(ground.map((g, i) => g / rates[i])),
    lost: parking ? undefined : spaces,
    combined: true,
    converted: a.converted || c.converted,
  };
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

export const shift = (polys, [dx, dy]) => polys.map((p) => p.map((r) => r.map(([x, y]) => [x + dx, y + dy])));

/** The deck that a building was moved onto: the highest one with at least half of the building over it. Moving a deck lifts nothing that stayed. */
export function landing(P, b) {
  if (!b.at || isParking(b)) return undefined;
  const ground = groundOf(b),
    half = sum(ground.map(polyArea)) / 2;
  return P.filter((d) => d.deck && d.into === undefined && overlap(ground, roofOf(d)) > half).sort((p, q) => q.H - p.H)[0];
}

const SIDES = { east: [1, 0], west: [-1, 0], north: [0, 1], south: [0, -1] };
export const LEAST = 400; // sq ft. A building or parking is not pushed in below this
const SNAP = 8; // ft
/** The furthest point of some polygons on one side. */
const edge = (polys, [sx, sy]) => polys.reduce((m, p) => p[0].reduce((n, [x, y]) => Math.max(n, x * sx + y * sy), m), -Infinity);

/**
 * One side of a building or parking moved out (by above 0) or in, in ft, on every floor. Moving out, it stays on the
 * lots (room) and off what else stands there (others).
 */
export function pull(b, side, by, room, others) {
  const dir = SIDES[side];
  if (!dir || !by || b.open) return b;
  if (b.box !== undefined) return pullBox(b, dir, by, room, others);
  const step = dir.map((v) => v * by),
    known = new Map(),
    // everything past the line that the side is pushed in to
    line = edge(groundOf(b), dir) + by,
    far = 1e5,
    across = [dir[1], dir[0]],
    at = (along, side) => [0, 1].map((k) => dir[k] * along + across[k] * side),
    beyond = [[at(line, -far), at(line + far, -far), at(line + far, far), at(line, far)]];
  const wide = dir[0] ? [0, NARROW] : [NARROW, 0];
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
        if (out !== polys) out = closed(slim(out, polys, wide), others, room);
      }
      known.set(key, out);
    }
    return known.get(key);
  };
  const foot = b.foot && reshape(b.foot),
    size = (polys) => sum(polys.map(polyArea));
  // it is up against something on that side
  if (Math.abs(size(b.lot || b.deck ? foot : reshape(groundOf(b))) - size(groundOf(b))) < 2) return b;
  const layers = roofs(b.layers.map((l) => ({ ...l, polys: reshape(l.polys) })).filter((l) => l.polys.length));
  if (sum((b.lot ? foot : layers.filter((l) => l.y0 === 0).flatMap((l) => l.polys)).map(polyArea)) < LEAST) return b;
  // a floor that was pushed in is gone before the ones over it, and those can't hang in the air
  if (layers.length < b.layers.length && layers.some((l) => l.y0 > 0.5 && !layers.some((m) => m.y0 < l.y0 - 0.5 && m.y1 > l.y0 - 0.5))) return b;
  const c = reshaped(b, { foot, layers, was: undefined, base: undefined, pulled: true, boxed: b.boxed });
  if (b.lot || layers.length === b.layers.length) return c;
  // a small top floor was pushed away
  c.H = Math.max(...layers.map((l) => l.y1));
  return { ...c, floors: stack(c).length };
}

const NARROW = 10; // ft. A building or a deck does not grow a strip narrower than this
/** A shape that grew, without the strips that are narrower than NARROW. was: what it grew from, which stays whole. */
function slim(polys, was, [dx, dy]) {
  // every place where a line of that length fits, and then all ground that such lines cover
  const from = common(polys, shift(polys, [-dx, -dy])),
    wide = common(from.flatMap((p) => sweep(p, [dx, dy])), polys);
  return join([...was, ...wide]).filter((p) => overlap([p], was) > 1);
}
/** The same without holes, except where something else stands in one, or where there is a street or the main park in it. */
const closed = (polys, others, room) =>
  polys.map((p) => [p[0], ...p.slice(1).filter((h) => overlap([[h]], others) > SLIVER || overlap([[h]], room) < Math.abs(ringArea(h)) - SLIVER)]);

/** The same for a straight box, along its own sides. It stays a box, so it stops where a lot or a neighbor is in the way. */
function pullBox(b, dir, by, room, others) {
  const own = (polys) => (b.box ? turn(polys, -b.box) : polys),
    was = bounds(own(groundOf(b))),
    k = dir[0] ? (dir[0] > 0 ? 2 : 0) : dir[1] > 0 ? 3 : 1,
    sign = k > 1 ? 1 : -1,
    to = (d) => was.map((v, i) => (i === k ? v + sign * d : v)),
    rect = ([x0, y0, x1, y1]) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]],
    strip = (d) => rect(was.map((v, i) => (i === k ? v + sign * d : i === (k + 2) % 4 ? was[k] : v))),
    size = ([x0, y0, x1, y1]) => Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  if (by > 0) {
    const way = turn([strip(by)], b.box),
      free = own(minus(common(way, room), others, true)),
      clear = (d) => overlap([strip(d)], free) > 0.985 * polyArea(strip(d)) - 1;
    if (!clear(by)) {
      let [lo, hi] = [0, by];
      while (hi - lo > 0.2) clear((lo + hi) / 2) ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
      by = Math.round(lo * 10) / 10;
    }
  }
  if (!by || size(to(by)) < LEAST) return b;
  const foot = turn([rect(to(by))], b.box).map((p) => p.map((r) => r.map((c) => c.map((v) => Math.round(v * 10) / 10))));
  return { ...reshaped(b, { foot, layers: b.layers.map((l) => ({ ...l, polys: foot })) }), was: undefined, base: undefined, pulled: true };
}

/** A pull that ends at an edge when it comes close to one. tiers: lists of outlines, the ones that matter most first. */
export function snap(b, side, by, tiers) {
  for (const near of tiers) {
    const to = snapTo(b, side, by, near);
    if (to !== by) return to;
  }
  return by;
}
function snapTo(b, side, by, near) {
  if (b.box) near = near.map((p) => turn(p, -b.box));
  const dir = SIDES[side],
    across = [dir[1], dir[0]].map(Math.abs),
    own = b.box ? turn(groundOf(b), -b.box) : groundOf(b),
    from = edge(own, dir),
    [lo, hi] = [-edge(own, across.map((v) => -v)), edge(own, across)];
  const stops = near
    .filter((p) => edge(p, across) > lo + 5 && -edge(p, across.map((v) => -v)) < hi - 5)
    .flatMap((p) => [edge(p, dir), -edge(p, dir.map((v) => -v))])
    .map((v) => v - from)
    .filter((v) => Math.abs(v - by) < SNAP);
  return stops.length ? stops.reduce((p, q) => (Math.abs(p - by) < Math.abs(q - by) ? p : q)) : by;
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

const EDGE = 3; // ft. A tree this close to what is built goes too
/** Trees on the ground, not on a roof of the Blender design, which can be off the board. */
export const onGround = (trees) => trees.filter((t) => t[2] <= EDGE);
const ON_HOUSE = 25; // sq ft of a house under a mass that take it down, so no piece of it sticks out
export const ON_STAY = 0.1; // the same for a bigger building that stays. It can't stand through a new one
const NEAR = [[0, 0], [EDGE, 0], [-EDGE, 0], [0, EDGE], [0, -EDGE]];

/** The ground of everything that is not as it was drawn. */
const covered = (P) => P.filter((b) => b && !b.cell && b.into === undefined && b.changed).flatMap(groundOf);
const boxed = (polys) => polys.map((p) => [p, bounds([p])]);
const over = (list, [x, y]) => list.some(([p, b]) => x > b[0] - EDGE && x < b[2] + EDGE && y > b[1] - EDGE && y < b[3] + EDGE && NEAR.some(([dx, dy]) => inside(p, [x + dx, y + dy])));

/**
 * The trees, without the ones under something that was built, moved or stretched, or on the roof of a deck that changed.
 * Each tree starts with x, y and the height of its ground in ft. hidden: the new buildings are not shown, so trees on a
 * deck's roof go too. park: the ground of the parks that are gone. Their trees go with them.
 */
export function treesLeft(trees, P, plan, hidden = false, park = null) {
  if (park) trees = trees.filter(([x, y]) => !park.some((p) => inside(p, [x, y])));
  const roofs = boxed(plan.filter((b) => b.deck && (hidden || P[b.id].changed || P[b.id].into !== undefined)).flatMap((b) => b.foot)),
    built = boxed(covered(P));
  if (!roofs.length && !built.length) return trees;
  return trees.filter((t) => !over(built, t) && !(t[2] > EDGE && over(roofs, t)));
}

/** The lots that were made a park. What stood there before is gone. */
const green = (P) => P.filter((c) => c?.cell && c.into === undefined && (c.bare || c.cleared)).flatMap((c) => c.foot);

/** The houses, by their place in the list, that something was built over or moved onto, or that made way for a park. boxes: [x0, y0, x1, y1] for each. */
export function housesGone(P, boxes) {
  const ground = [...covered(P), ...green(P)],
    gone = new Set();
  if (ground.length)
    boxes.forEach(([x0, y0, x1, y1], h) => {
      if (overlap(ground, [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]]) > ON_HOUSE) gone.add(h);
    });
  return gone;
}

/** The same for the bigger buildings that stay, like the church. stays: { ground } for each. The main park only goes when it is cleared, and a drawn park stays in a park until that is erased. */
export function staysGone(P, stays, parkGone = false) {
  const built = covered(P),
    parks = green(P),
    bared = P.filter((c) => c?.cell && c.into === undefined && c.cleared).flatMap((c) => c.foot),
    under = (s) => [...built, ...(s.park ? bared : parks)];
  return new Set(stays.map((s, i) => i).filter((i) => (stays[i].main ? parkGone : under(stays[i]).length && overlap(under(stays[i]), stays[i].ground) > ON_STAY * sum(stays[i].ground.map(polyArea)))));
}

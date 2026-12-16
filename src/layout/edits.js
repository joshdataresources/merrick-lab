/*
 * Pure: the design as drawn and a list of changes in, the changed design out. Heights in ft.
 * A change is { do: 'more' | 'less', id, use: 'homes' | 'parking' | 'shops' }, { do: 'put', id, as: 'building' | 'deck' },
 * { do: 'match' | 'clear', id }, { do: 'combine', id, with }, or { do: 'fill' | 'matchAll' | 'reset' }.
 * Changes saved by older versions also have { do: 'add' | 'remove' | 'convert', id } and { do: 'build', id, as }.
 *
 * Every building is a stack: shops at the bottom, then parking, then homes. shops and park count floors, and the rest
 * are homes. A parking deck is a stack with parking and no homes.
 */
import { DECK_LEVELS, ZONES } from '../rules/zones.js';
import { join, meets, pairs, polyArea } from './clip.js';

const REAL_FLOOR = 7; // a layer lower than this is a step in the roof, not a floor
const SLIVER = 25; // sq ft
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
const groundOf = (b) => (b.foot && (isParking(b) || b.open) ? b.foot : b.layers.filter((l) => l.y0 === 0).flatMap((l) => l.polys));
/** Floors of homes: what is left above the shops and the parking. */
export const homesIn = (b) => b.floors - b.shops - b.park;
const MIX = { homes: [0, 0], parking: [0, 1], shops: [1, 0] };
/** The floors after one more or one less of a use. */
const step = (b, use, n) => ({ shops: b.shops + n * MIX[use][0], park: b.park + n * MIX[use][1], floors: b.floors + n });
const countOf = (b, use) => (use === 'homes' ? homesIn(b) : use === 'parking' ? b.park : b.shops);
const same = (b, m) => b.shops === m.shops && b.park === m.park && b.floors === m.floors;
const topUse = (b) => ['homes', 'parking', 'shops'].find((u) => countOf(b, u) > 0) || 'parking';

/** What the plan asks for where a building stands. On a lot marked for a deck, the zone in the model decides. */
export const ruleOf = (b) => [ZONES[b.zone], b.zone === 'deck' && ZONES[b.transect]].find((z) => z && z.floors);

const oneFloor = (polys, y1) => [{ y0: 0, y1, polys, roof: true }];
const heightOf = (use, i, usual) => (use === 'parking' ? usual.level : i ? usual.upper : usual.ground);
const useAt = (m, i) => (i < m.shops ? 'shops' : i < m.shops + m.park ? 'parking' : 'homes');

/** Full floors on one outline, at the usual heights. */
function box(foot, m, usual) {
  let y = 0;
  const layers = Array.from({ length: m.floors }, (_, i) => ({ y0: y, y1: (y += heightOf(useAt(m, i), i, usual)), polys: foot, roof: i === m.floors - 1 }));
  return { layers, H: y, floors: m.floors };
}

/** Each floor of homes, parking or shops from the ground up, as { use, y0, y1 }. */
export function uses(b) {
  const s = stack(b),
    homes = homesIn(b);
  // the two-level deck is drawn as one tall level with parking on its roof, so it has fewer floors drawn than counted
  return s.map(([y0, y1], i) => ({ use: i < b.shops ? 'shops' : i >= s.length - homes ? 'homes' : 'parking', y0, y1 }));
}

/** One more floor on the shape, copied from a typical one when there is one. */
function taller(b, use, usual) {
  if (b.lot) return box(b.foot, { shops: +(use === 'shops'), park: +(use === 'parking'), floors: 1 }, usual);
  if (use !== 'parking' && stack(b).length < b.floors) b = { ...b, ...box(b.foot, b, usual) };
  const mid = typical(b);
  if (mid) {
    const [y0, y1] = mid,
      h = y1 - y0;
    const layers = b.layers.flatMap((l) => {
      if (l.y1 < y0 + 0.5) return [l];
      if (l.y0 > y1 - 0.5) return [{ ...l, y0: l.y0 + h, y1: l.y1 + h }];
      if (near(l.y0, y0) && near(l.y1, y1)) return [{ ...l, roof: false }, { ...l, y0: l.y0 + h, y1: l.y1 + h }];
      return [{ ...l, y1: l.y1 + h }];
    });
    return { layers, H: b.H + h, floors: b.floors + 1 };
  }
  // only a ground floor, or nothing but steps above it: the new floor goes on top
  const h = use === 'parking' ? usual.level : usual.upper,
    top = b.layers.filter((l) => near(l.y1, b.H));
  return { layers: [...b.layers.map((l) => (top.includes(l) ? { ...l, roof: false } : l)), ...top.map((l) => ({ ...l, y0: l.y1, y1: l.y1 + h, roof: true }))], H: b.H + h, floors: b.floors + 1 };
}

/** One floor less on a shape with two or more. */
function shorter(b, usual) {
  // the two-level deck is drawn as one tall level with parking on its roof
  if (stack(b).length < 2) return { layers: oneFloor(b.foot, usual.level), H: usual.level, floors: 1 };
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
  return { layers: roofs(layers), H, floors: b.floors - 1 };
}

/** The same shape with each floor at the usual height for its use. */
function restack(b, usual) {
  let y = 0;
  const s = stack(b),
    layers = s.map(([y0, y1], i) => ({ y0: y, y1: (y += heightOf(useAt(b, i), i, usual)), polys: at(b, (y0 + y1) / 2).flatMap((l) => l.polys), roof: i === s.length - 1 }));
  return { layers, H: y };
}

/** A building or deck after a change to its shape or its mix of uses. Its old count of parking spaces no longer fits. */
function changed(b, shape, m, usual, o) {
  const deck = m.park > 0 && m.park + m.shops === m.floors,
    c = { ...b, ...shape, ...m, deck, lot: false, stalls: undefined, turned: undefined, was: undefined, base: undefined, lost: m.park ? undefined : b.spaces, ...o };
  // what the user built gets the usual height for each use
  if (b.made || b.boxed) Object.assign(c, restack(c, usual));
  if (deck && !c.foot) c.foot = join(groundOf(c));
  return c;
}

/** One more floor of homes or shops, or one more parking level. */
export function more(b, use, usual) {
  if (b.open || !MIX[use]) return b;
  const m = step(b, use, 1);
  if (b.was && same(b.was, m)) return b.was; // put back what was just removed
  return changed(b, taller(b, use, usual), m, usual, { base: b });
}

/** One floor or level less. The last floor of a building stays, and the last parking level leaves surface parking. */
export function less(b, use, usual) {
  if (b.open || b.lot || !MIX[use] || countOf(b, use) < 1) return b;
  const m = step(b, use, -1);
  if (b.base && same(b.base, m)) return b.base; // take out what was just added
  if (b.floors < 2) return use === 'parking' ? { ...b, ...m, deck: false, lot: true, layers: [], H: 0, stalls: undefined, turned: undefined, base: undefined, was: b } : b;
  return changed(b, shorter(b, usual), m, usual, { was: b });
}

/** A first building, or a first level of parking, on an original lot that has none. It covers the whole lot. */
export function build(b, as, usual) {
  if (!b.open || (as !== 'building' && as !== 'parking')) return b;
  const deck = as === 'parking',
    shops = deck ? 0 : (ZONES[b.zone] || {}).shops || 0;
  return { ...b, ...box(b.foot, { shops, park: +deck, floors: 1 }, usual), name: `New ${as}`, open: false, made: true, deck, shops, park: +deck };
}

/** "Grocery building, now parking", or "Former long garage", or the first name again when the use is the first one again. */
function renamed(b, parking) {
  if (b.made) return { name: b.name.replace(/^New (building|parking)/, `New ${parking ? 'parking' : 'building'}`) };
  const first = b.first || { name: b.name, parking: !parking },
    back = first.parking === parking;
  return { first, converted: !back, name: back ? first.name : parking ? `${first.name}, now parking` : `Former ${first.name[0].toLowerCase()}${first.name.slice(1)}` };
}

/**
 * A building or a parking deck in place of what stands there, on the same ground. A building follows its zone in the
 * plan, and a deck gets the plan's two levels. Swapped back with nothing else changed, the old one returns.
 */
export function put(b, as, usual) {
  const deck = as === 'deck';
  if ((!deck && as !== 'building') || (!b.open && !b.lot && !!b.deck === deck)) return b;
  if (b.turned && !b.turned.lot && !!b.turned.deck === deck) return b.turned;
  const r = ruleOf(b),
    m = deck
      ? { shops: 0, park: DECK_LEVELS, floors: DECK_LEVELS }
      : r
        ? { shops: r.shops, park: r.parking, floors: r.drawn }
        : // no rule for this zone, so it keeps its floors
          { shops: (ZONES[b.zone] || {}).shops || 0, park: 0, floors: Math.max(1, b.floors) },
    foot = b.foot || join(groundOf(b)),
    made = b.open || b.made,
    name = b.open ? { name: `New ${deck ? 'parking' : 'building'}` } : b.lot && deck && !b.first ? {} : renamed(b, deck);
  return { ...changed(b, box(foot, m, usual), m, usual, { turned: b.open ? undefined : b, foot }), ...name, open: false, made, boxed: true };
}

/** The floors and uses that would fit a building to its zone, or nothing when the plan has no rule for it. */
function fitted(b) {
  const r = ruleOf(b);
  if (!r || b.open || isParking(b)) return null;
  return { shops: r.shops, park: Math.min(b.park, r.most), floors: Math.min(r.floors[1], Math.max(r.floors[0], b.floors)) };
}
/** True when there is nothing to fit: the building already follows its zone, or the plan has no rule for it. */
export const fits = (b) => {
  const m = fitted(b);
  return !m || same(b, m);
};

/** A building with as many floors as its zone allows, and the zone's shops and parking. */
export function match(b, usual) {
  if (fits(b)) return b;
  const m = fitted(b);
  let shape = b;
  while (shape.floors < m.floors) shape = { ...shape, ...taller(shape, 'homes', usual) };
  while (shape.floors > m.floors) shape = { ...shape, ...shorter(shape, usual) };
  return changed(b, { layers: shape.layers, H: shape.H }, m, usual);
}

/** Parking on every level, in sq ft. */
export function parkingArea(b) {
  if (b.lot) return sum(b.foot.map(polyArea));
  const levels = uses(b)
    .filter((u) => u.use === 'parking')
    .map((u) => areaAt(b, (u.y0 + u.y1) / 2));
  // the two-level deck counts the open level on its roof, which has no height of its own
  return levels.length ? sum(levels) + Math.max(0, b.park - levels.length) * levels[levels.length - 1] : 0;
}

/**
 * Parking becomes a building, or a building becomes parking, with the same shape and floors. Surface parking gets
 * one ground floor. Lots are combined this way, and changes saved by older versions use it.
 */
export function convert(b, usual) {
  if (b.open) return b;
  if (b.turned) return b.turned; // switched back with nothing else changed
  const parking = !isParking(b),
    shape = b.lot ? box(b.foot, { shops: 0, park: 0, floors: 1 }, usual) : { layers: b.layers, H: b.H, floors: Math.min(b.floors, stack(b).length) },
    n = shape.floors,
    m = { shops: parking ? 0 : Math.min(n, (ruleOf(b) || {}).shops || 0), park: parking ? n : 0, floors: n };
  return { ...changed(b, shape, m, usual, { turned: b, foot: parking ? join(groundOf(b)) : b.foot }), ...renamed(b, parking) };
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
  while (c.floors < a.floors) c = more(c, parking ? 'parking' : 'homes', usual);
  while (c.floors > a.floors) c = less(c, topUse(c), usual);
  const A = stack(a),
    B = stack(c),
    polysAt = (x, [y0, y1]) => at(x, (y0 + y1) / 2).flatMap((l) => l.polys),
    joined = (p, q) => join([...p, ...q, ...strips.filter((s) => meets(s, p) && meets(s, q))]).filter((s) => polyArea(s) > SLIVER),
    layers = A.map(([y0, y1], i) => ({ y0, y1, polys: joined(polysAt(a, A[i]), polysAt(c, B[Math.min(i, B.length - 1)])), roof: true })),
    had = [a, b].map((x) => x.spaces).filter((n) => n !== undefined),
    spaces = had.length ? (had.includes(null) ? null : sum(had)) : undefined;
  return {
    ...a,
    stalls: undefined,
    turned: undefined,
    was: undefined,
    base: undefined,
    first: undefined,
    name: nameOf(a, b),
    min: Math.min(a.min, b.min),
    ids: [...a.ids, ...b.ids],
    on: [...new Set([...a.on, ...b.on])],
    houses: [...new Set([...(a.houses || []), ...(b.houses || [])])],
    foot: joined(groundOf(a), groundOf(b)),
    layers: roofs(layers),
    spaces,
    lost: a.park || parking ? undefined : spaces,
    combined: true,
    converted: a.converted || c.converted,
  };
}

const strips = (links, a, b) =>
  links.filter(([i, j]) => (a.ids.includes(i) && b.ids.includes(j)) || (a.ids.includes(j) && b.ids.includes(i))).flatMap((l) => l[2].map((p) => p.map(pairs)));

/** The buildings and parking that can be combined with one building. */
export function neighbors(P, links, id) {
  const a = P[id],
    home = (i) => (P[i].into === undefined ? i : P[i].into),
    out = new Set();
  for (const [i, j] of links) {
    if (home(i) === id) out.add(home(j));
    if (home(j) === id) out.add(home(i));
  }
  out.delete(id);
  return a && a.into === undefined ? [...out] : [];
}

/** The usual heights in the design as drawn: the middle value for ground floors, for upper floors and for parking levels. */
export function usualFloors(plan) {
  const s = plan.filter((b) => !isParking(b) && !b.open).map(stack),
    heights = (f) => f.map(([y0, y1]) => Math.round((y1 - y0) * 10) / 10);
  return {
    ground: middle(s.map((f) => f[0][1])),
    upper: middle(s.flatMap((f) => heights(f.slice(1)))),
    // the decks with every level drawn
    level: middle(plan.filter((b) => b.deck && b.layers.length === b.floors).flatMap((b) => heights(stack(b)))),
  };
}

/** The model doesn't say what is on each floor. These are homes by name, and the rest have the shops their zone asks for. */
const ALL_HOMES = /^(Residential row|Homes)/;
const drawn = (b) => ({ shops: b.deck || b.lot || b.open || ALL_HOMES.test(b.name) ? 0 : (ruleOf(b) || {}).shops || 0, park: b.deck ? b.floors : 0 });

/** The design after every change, in order. Changes that make no sense are skipped. */
export function replay(plan, links, ops) {
  const usual = usualFloors(plan),
    start = plan.map((b) => ({ ...b, ids: [b.id], changed: false, spaces: isParking(b) ? (b.stalls ?? null) : undefined, ...drawn(b) })),
    P = [...start];
  for (const o of ops) {
    if (o.do === 'reset') P.splice(0, P.length, ...start);
    if (o.do === 'fill' || o.do === 'matchAll')
      P.forEach((b, i) => {
        if (b.into !== undefined) return;
        if (o.do === 'matchAll') P[i] = match(b, usual);
        else if (b.open && (b.zone === 'deck' || ruleOf(b))) P[i] = put(b, b.zone === 'deck' ? 'deck' : 'building', usual);
      });
    const a = P[o.id];
    if (!a || a.into !== undefined) continue;
    if (o.do === 'more') P[o.id] = more(a, o.use, usual);
    else if (o.do === 'less') P[o.id] = less(a, o.use, usual);
    else if (o.do === 'put') P[o.id] = put(a, o.as, usual);
    else if (o.do === 'match') P[o.id] = match(a, usual);
    else if (o.do === 'add') P[o.id] = more(a, isParking(a) ? 'parking' : 'homes', usual);
    else if (o.do === 'remove') P[o.id] = less(a, topUse(a), usual);
    else if (o.do === 'convert') P[o.id] = convert(a, usual);
    else if (o.do === 'build') P[o.id] = build(a, o.as, usual);
    else if (o.do === 'clear' && a.ids.every((i) => start[i].open)) for (const i of a.ids) P[i] = start[i];
    else if (o.do === 'combine' && !a.open && neighbors(P, links, o.id).includes(o.with)) {
      const b = P[o.with];
      P[o.id] = combine(a, b, strips(links, a, b), usual);
      for (const i of b.ids) P[i] = { ...P[i], into: o.id, layers: [] };
    }
  }
  return P.map((b, i) => (b === start[i] ? b : { ...b, changed: true }));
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

/**
 * The trees, without the ones that stood on parking or an original lot that was changed. Each tree starts with x and
 * y in ft. hidden: the new buildings are not shown, so trees on a deck's roof go too.
 */
export function treesLeft(trees, P, hidden = false) {
  const gone = P.filter((b) => b.foot && (b.changed || b.into !== undefined || (hidden && b.deck))).flatMap((b) => b.foot);
  return gone.length ? trees.filter((t) => !gone.some((p) => inside(p, t))) : trees;
}

/** The houses, by their place in the list, that stood on the original lots built on. */
export const housesGone = (P) => new Set(P.filter((b) => b.houses && (!b.open || b.into !== undefined)).flatMap((b) => b.houses));

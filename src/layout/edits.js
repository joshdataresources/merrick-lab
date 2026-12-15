/*
 * Pure: the design as drawn and a list of changes in, the changed design out. Heights in ft.
 * A change is { do: 'add' | 'remove' | 'convert', id }, { do: 'combine', id, with }, or { do: 'reset' }.
 */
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

const isParking = (b) => b.deck || b.lot;

export function addFloor(b, usual) {
  if (isParking(b)) return b;
  if (b.was) return b.was; // put back what was just removed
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
    h = usual.upper;
    const top = b.layers.filter((l) => near(l.y1, b.H));
    layers = [...b.layers.map((l) => (top.includes(l) ? { ...l, roof: false } : l)), ...top.map((l) => ({ ...l, y0: l.y1, y1: l.y1 + h, roof: true }))];
  }
  return { ...b, layers, H: b.H + h, floors: b.floors + 1, base: b };
}

export function removeFloor(b) {
  if (isParking(b) || b.floors < 2) return b;
  if (b.base) return b.base; // take out what was just added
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
  return { ...b, layers: roofs(layers), H, floors: b.floors - 1, was: b };
}

/** Parking becomes a building: a deck keeps its levels as floors, a surface lot gets one ground floor. */
export function convert(b, usual) {
  if (!isParking(b)) return b;
  const tops = b.lot ? [usual.ground] : [...new Set(b.layers.map((l) => l.y1))].sort((p, q) => p - q),
    layers = tops.map((y1, i) => ({ y0: i ? tops[i - 1] : 0, y1, polys: b.foot, roof: i === tops.length - 1 }));
  return { ...b, name: `Former ${b.name[0].toLowerCase()}${b.name.slice(1)}`, deck: false, lot: false, stalls: undefined, lost: b.stalls ?? null, converted: true, layers, H: tops[tops.length - 1], floors: tops.length };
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

/** One building on both lots, with the first one's floors. strips are the gaps between them. */
export function combine(a, b, strips, usual) {
  let c = convert(b, usual);
  while (c.floors < a.floors) c = addFloor(c, usual);
  while (c.floors > a.floors) c = removeFloor(c);
  const A = stack(a),
    B = stack(c),
    polysAt = (x, [y0, y1]) => at(x, (y0 + y1) / 2).flatMap((l) => l.polys),
    layers = A.map(([y0, y1], i) => {
      const p = polysAt(a, A[i]),
        q = polysAt(c, B[Math.min(i, B.length - 1)]),
        between = strips.filter((s) => meets(s, p) && meets(s, q));
      return { y0, y1, polys: join([...p, ...q, ...between]).filter((s) => polyArea(s) > SLIVER), roof: true };
    });
  const lost = [a, b].some((x) => x.lost === null || (isParking(x) && x.stalls === undefined)) ? null : (a.lost || 0) + (b.lost || 0) + (b.stalls || 0) || undefined;
  return { ...a, name: nameOf(a, b), min: Math.min(a.min, b.min), ids: [...a.ids, ...b.ids], on: [...new Set([...a.on, ...b.on])], layers: roofs(layers), was: undefined, base: undefined, lost, combined: true, converted: a.converted || c.converted };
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

/** The usual floor heights in the design as drawn: the middle value for ground floors and for upper floors. */
export function usualFloors(plan) {
  const s = plan.filter((b) => !isParking(b)).map(stack);
  return { ground: middle(s.map((f) => f[0][1])), upper: middle(s.flatMap((f) => f.slice(1).map(([y0, y1]) => y1 - y0))) };
}

/** The design after every change, in order. Changes that make no sense are skipped. */
export function replay(plan, links, ops) {
  const usual = usualFloors(plan),
    start = plan.map((b) => ({ ...b, ids: [b.id], changed: false })),
    P = [...start];
  for (const o of ops) {
    if (o.do === 'reset') P.splice(0, P.length, ...start);
    const a = P[o.id];
    if (!a || a.into !== undefined) continue;
    if (o.do === 'add') P[o.id] = addFloor(a, usual);
    else if (o.do === 'remove') P[o.id] = removeFloor(a);
    else if (o.do === 'convert') P[o.id] = convert(a, usual);
    else if (o.do === 'combine' && !isParking(a) && neighbors(P, links, o.id).includes(o.with)) {
      const b = P[o.with];
      P[o.id] = combine(a, b, strips(links, a, b), usual);
      for (const i of b.ids) P[i] = { ...P[i], into: o.id, layers: [] };
    }
  }
  return P.map((b, i) => (b === start[i] ? b : { ...b, changed: true }));
}

const inside = (poly, [x, y]) =>
  poly.reduce((odd, r) => {
    r.forEach(([x0, y0], i) => {
      const [x1, y1] = r[(i + r.length - 1) % r.length];
      if (y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) odd = !odd;
    });
    return odd;
  }, false);

/**
 * The trees, without the ones that stood on parking that is now a building. Each tree starts with x and y in ft.
 * hidden: the new buildings are not shown, so trees on a deck's roof go too.
 */
export function treesLeft(trees, P, hidden = false) {
  const gone = P.filter((b) => b.foot && (b.converted || b.into !== undefined || (hidden && b.deck))).flatMap((b) => b.foot);
  return gone.length ? trees.filter((t) => !gone.some((p) => inside(p, t))) : trees;
}

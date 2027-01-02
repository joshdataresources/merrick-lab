// What is in the parks: where the fountains, the paths, the gazebos and the benches are, and drawing them. The fountain is the
// one from the Blender design, in the square west of the station, in every park that has one.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { common, minus, polyArea } from '../layout/clip.js';
import { groundOf, inside } from '../layout/edits.js';
import { onSteps, PARAPET } from '../layout/garage.js';
import { fits, isPark, pathsIn, placeIn, WALK } from '../layout/garden.js';
import { fromSides } from '../layout/grove.js';
import { BENCH, bushesIn, fountainSpot, GAZEBO, layOut, PARKS } from '../layout/parks.js';
import { bounds, inset } from '../layout/shape.js';
import { garageNow } from './decks.js';
import { WALK_Y } from './design.js';
import { acc, ground, mesh, pushFace, pushPrism } from './geometry.js';
import { surface } from './materials.js';

const POOLS = [[14.3, 3.9], [6.25, 7.95]]; // [ft from the middle, ft up] of the water in the basin and in the bowl of the drawn one
const DEEP = 1.6; // ft that the paving around it goes into the ground, so it never floats

const drawn = new Map();
/** The ground of a drawn park at a point, without the fountain that is drawn there: [how high it is, and what it is made of]. */
function groundIn(stay) {
  if (!drawn.has(stay)) {
    const F = app.board.fountain,
      list = app.design.stays[stay].f.flatMap(([tag, f], k) => {
        if (stay === F.stay && F.drawn.has(k)) return [];
        const p = Array.from({ length: f.length / 3 }, (_, i) => f.slice(i * 3, i * 3 + 3).map((v) => v / 10)),
          // the way it faces, to know how high it is in between
          [nx, ny, nz] = p.reduce((n, a, i) => {
            const b = p[(i + 1) % p.length];
            return [n[0] + (a[1] - b[1]) * (a[2] + b[2]), n[1] + (a[2] - b[2]) * (a[0] + b[0]), n[2] + (a[0] - b[0]) * (a[1] + b[1])];
          }, [0, 0, 0]);
        if (Math.abs(nz) < 0.05 * Math.hypot(nx, ny, nz)) return [];
        const flat = [p.map((c) => c.slice(0, 2))];
        return [{ flat, tag, box: bounds([flat]), z: (x, y) => p[0][2] - (nx * (x - p[0][0]) + ny * (y - p[0][1])) / nz }];
      });
    drawn.set(stay, ([x, y]) =>
      list.reduce(
        (top, { flat, tag, box, z }) => {
          if (x < box[0] || x > box[2] || y < box[1] || y > box[3] || !inside(flat, [x, y])) return top;
          const h = z(x, y);
          return h > top[0] ? [h, tag] : top;
        },
        [0, ''],
      ),
    );
  }
  return drawn.get(stay);
}
const heights = (stay) => (p) => groundIn(stay)(p)[0];
/** How high the grass is at a point where something so many ft wide can grow on it, or null. */
const lawnAt = (c, { own, height }) => (p, wide) => {
  const all = [p, ...[0, 1, 2, 3].map((k) => [p[0] + [wide, 0, -wide, 0][k], p[1] + [0, wide, 0, -wide][k]])];
  if (own < 0) return height(p);
  const on = all.map(groundIn(own));
  return on.every(([h, tag]) => tag === 'grass' && Math.abs(h - on[0][0]) < 0.5) ? on[0][0] : null;
};

/** How high the lawn of a park is: level with the sidewalk, or over the parking under it. A drawn park has more than one height. */
export const lawnOf = (c) => (c.main ? null : garageNow(c))?.top ?? WALK_Y;
/** The lawns of a park, each with its height: { foot, y }. One that is raised in part has a lower one too. */
export function lawnsOf(c) {
  const g = !c.main && garageNow(c);
  return g?.cut ? [{ foot: g.high, y: g.top }, { foot: g.low, y: WALK_Y }] : [{ foot: c.foot, y: lawnOf(c) }];
}
/** Gives how high the lawn of a park is at a point. */
export function lawnIn(c) {
  const g = !c.main && garageNow(c),
    y = lawnOf(c);
  return g?.cut ? ([p, q]) => (p * g.cut.n[0] + q * g.cut.n[1] > g.cut.at ? WALK_Y : y) : () => y;
}

/** The ground along the line where the raised part of a park ends, so many ft in and out from it. */
function beside({ cut: { n, at } }, into, off) {
  const on = (d, s) => [n[0] * (at + d) - n[1] * s, n[1] * (at + d) + n[0] * s];
  return [[on(-into, -5e3), on(off, -5e3), on(off, 5e3), on(-into, 5e3)]];
}
const EDGE = 8, // ft. How wide the walk along the wall of a raised park is
  FREE = 4; // ft in front of the wall where nothing grows
/** What a fountain has to keep off in a park, and how high the ground is there. */
function site(c) {
  const [x0, y0, x1, y1] = bounds(c.foot),
    near = (p) => {
      const b = bounds([p]);
      return b[0] < x1 && b[2] > x0 && b[1] < y1 && b[3] > y0;
    },
    stay = app.board.stays.findIndex((s, i) => s.park && !app.gone.has(i) && c.stays.includes(i) && s.ground.some(near)),
    main = app.board.stays.findIndex((s) => s.main),
    own = c.main ? main : stay,
    g = !c.main && garageNow(c),
    // nothing stands on the steps, and nothing big over the wall between its two parts
    steps = [...(g?.steps ? [g.steps.poly] : []), ...(g?.cut ? [beside(g, PARAPET.thick + EDGE, FREE)] : [])];
  return {
    own,
    steps: steps.length,
    height: own < 0 ? lawnIn(c) : heights(own),
    out: [...steps, ...app.P.filter((b) => !b.cell && b.into === undefined && !b.up).flatMap(groundOf), ...app.board.stays.filter((s, i) => !s.park && !app.gone.has(i)).flatMap((s) => s.ground), ...app.houses.filter((h, i) => !app.housesGone.has(i))].filter(near),
  };
}

/** Where the fountain would stand at a point of a park, or nothing when it does not fit there. */
export const fitsAt = (c, at) => fits(c.foot, app.board.fountain.r, at, site(c));

const known = new Map();
/** Where the fountain of a park stands: { id, at, s, h, own }, or nothing when there is no room. own: right where it is drawn in the design. */
export function fountainIn(c, spot = c.fountain) {
  if (!spot) return null;
  const F = app.board.fountain,
    here = site(c),
    key = JSON.stringify([c.id, c.foot, spot, c.kind && c.seed, c.square, here.own, here.out, lawnOf(c)]);
  if (!known.has(key)) {
    const drawnHere = spot === true && here.own === F.stay && c.foot.some((p) => inside(p, F.at)) && !here.out.some((p) => inside(p, F.at) || fromSides(F.at, [p]) < F.r),
      at = drawnHere ? { at: F.at, s: 1, h: F.base, own: true } : (Array.isArray(spot) && fits(c.foot, F.r, spot, here)) || (c.kind && fountainSpot(c.foot, c, F.r, here)) || placeIn(c.foot, F.r, here);
    known.set(key, at && { id: c.id, ...at });
  }
  return known.get(key);
}

const ring = (n, r, [x, y]) => [Array.from({ length: n }, (_, i) => ground([x + r * Math.cos((i * 2 * Math.PI) / n), y + r * Math.sin((i * 2 * Math.PI) / n)]))];
/** All of them, as one group. id: what a tap on them means. */
export function drawFountains(list, id) {
  const F = app.board.fountain,
    stone = acc(),
    paving = acc(),
    water = acc(),
    G = new THREE.Group();
  for (const { at, s, h, own } of list) {
    if (!own) pushPrism(paving, ring(40, F.r * s + WALK, at), h - DEEP, h + 0.08, { id });
    for (const f of F.faces) pushFace(stone, f.map(([x, y, z]) => [at[0] + x * s, at[1] + y * s, h + z * s]), true, id);
    for (const [r, z] of POOLS) pushPrism(water, ring(32, r * s, at), h + (z - 0.4) * s, h + z * s, { id });
  }
  // the square that the fountain is drawn in has no paving under it, so it needs some when the fountain is gone
  if (!app.gone.has(F.stay) && !list.some((f) => f.own)) pushPrism(paving, ring(40, F.r + 0.6, F.at), F.base - DEEP, F.base + 0.03, { id });
  for (const [k, A] of [['paving', stone], ['paving', paving], ['pool', water]]) if (A.ix.length) G.add(mesh(A, surface(k, k === 'pool' || A === paving ? {} : { side: THREE.DoubleSide }), { cast: A === stone }));
  return G;
}

/** How high the ground of a park is at a point, or nothing where there is no park, or something stands on it. */
export function parkGround(at) {
  const c = app.P.find((b) => isPark(b, app.parkGone) && b.foot.some((p) => inside(p, at)));
  if (!c || app.fountains.some((f) => Math.hypot(at[0] - f.at[0], at[1] - f.at[1]) < app.board.fountain.r * f.s + 1)) return null;
  if (app.gazebos.some((g) => Math.hypot(at[0] - g.at[0], at[1] - g.at[1]) < GAZEBO.r * g.s + 1)) return null;
  if (app.bushes?.some(([x, y, , r]) => Math.abs(at[0] - x) < r && Math.abs(at[1] - y) < r)) return null;
  const g = !c.main && garageNow(c),
    step = g && onSteps(g, at);
  if (step) return step;
  // one can walk where nothing is put, along the wall between its two parts
  const { out: kept, steps, height } = site(c),
    out = kept.slice(steps);
  // on a raised one, nobody stands in the wall around it
  if (g && g.foot.some((p) => fromSides(at, [p]) < PARAPET.thick + 0.3) && !atLanding(g, at)) return null;
  return out.some((p) => inside(p, at)) ? null : height(at);
}

/** Whether a point is right at the top of the steps, where the wall is open. */
const atLanding = ({ steps }, [x, y]) => {
  if (!steps) return false;
  const [o, u] = [steps.at(0, steps.deep), steps.at(1, steps.deep)],
    n = steps.at(0, steps.deep + 1),
    [s, d] = [u, n].map((q) => (x - o[0]) * (q[0] - o[0]) + (y - o[1]) * (q[1] - o[1]));
  return Math.abs(s) < steps.wide / 2 - PARAPET.thick && d > -0.5 && d < 4;
};

/** Whether a park is drawn in the Blender design, with paths of its own. */
export const hasOwnPaths = (c) => site(c).own >= 0;
/** A raised park with a walk along the wall around it, which the steps lead to, and its other paths inside of that: { walk, foot }. */
function walked({ foot }, out) {
  const inner = foot.flatMap((p) => inset(p, PARAPET.thick + EDGE));
  return { foot: inner, walk: minus(minus(foot.flatMap((p) => inset(p, PARAPET.thick)), inner, true), out, true) };
}
const plans = new Map();
/**
 * How a park is laid out: { fountain, gazebo, hub, beds, paths, benches, bushes, rings, frames, out }. hub: where the paths meet, which is at the
 * fountain, or where one would stand. beds: the planted islands of a plaza. rings: the round things in it, as [[x, y], r]. out:
 * what stands there. A park from before there were kinds has straight paths, and a drawn one has its own.
 */
export function planOf(c) {
  const here = site(c),
    { out } = here,
    lawn = lawnOf(c),
    key = JSON.stringify([c.id, c.foot, c.kind, c.seed, c.square, c.paths, c.benches, c.fountain, c.gazebo, c.bushes, here.own, out, lawn]);
  if (plans.has(key)) return plans.get(key);
  const g = !c.main && garageNow(c);
  if (g?.cut) {
    plans.set(key, inParts(c, g, here));
    return plans.get(key);
  }
  const [x0, y0, x1, y1] = bounds(c.foot),
    middle = () => fountainIn(c, true)?.at ?? [(x0 + x1) / 2, (y0 + y1) / 2],
    // a park without a kind has straight paths
    given = here.own >= 0 ? { ways: () => [], hub: c.kind ? undefined : middle() } : c.kind ? {} : { ways: (hub, wide) => pathsIn(c.foot, hub, { r: wide, out }), hub: middle() },
    { foot, walk } = lawn > WALK_Y && c.paths && c.kind !== 'plaza' ? walked(g, out.slice(1)) : { foot: c.foot, walk: [] },
    made = layOut(foot, { ...c, seed: c.seed ?? c.id + 1 }, { r: app.board.fountain.r, here, fountain: fountainIn(c), ...given }),
    paths = [...walk, ...made.paths],
    bushes = c.bushes ? bushesIn(foot, { kind: c.kind, seed: c.seed ?? c.id + 1, square: c.square }, { ...made, paved: paths, out, lawn: lawnAt(c, here), edges: here.own >= 0 }) : [],
    plan = { ...made, paths, bushes, gazebo: made.gazebo && { id: c.id, ...made.gazebo }, out };
  plans.set(key, plan);
  return plan;
}
/** The plan of a park that is raised in part: each part is laid out on its own, and the fountain and the gazebo are in one of them. */
function inParts(c, g, here) {
  const fountain = fountainIn(c),
    seed = c.seed ?? c.id + 1,
    blocks = here.out.slice(here.steps),
    size = (foot) => foot.reduce((a, p) => a + polyArea(p), 0),
    lay = (foot, high, gazebo) => {
      const wet = fountain && foot.some((p) => inside(p, fountain.at)) ? fountain : null,
        [x0, y0, x1, y1] = bounds(foot),
        // the paving of a plaza goes up to the wall
        out = c.kind === 'plaza' ? [...here.out.slice(0, g.steps ? 1 : 0), ...blocks] : here.out,
        { foot: own, walk } = high && c.paths && c.kind !== 'plaza' ? walked(g, blocks) : { foot, walk: [] },
        given = c.kind ? {} : { ways: (hub, wide) => pathsIn(own, hub, { r: wide, out }), hub: wet ? undefined : [(x0 + x1) / 2, (y0 + y1) / 2] },
        made = layOut(own, { ...c, seed, gazebo }, { r: app.board.fountain.r, here: { ...here, out }, fountain: wet, ...given }),
        // from the street straight to the steps
        way = !high && c.paths && c.kind !== 'plaza' && g.steps ? common(foot, [[[-1, 0], [1, 0], [1, 5e3], [-1, 5e3]].map(([s, d]) => g.steps.at((s * g.steps.wide) / 2, -d))].map((r) => [r])) : [],
        paths = [...walk, ...way, ...minus(made.paths, way, true)];
      return { ...made, paths, bushes: c.bushes ? bushesIn(own, { kind: c.kind, seed, square: c.square }, { ...made, paved: paths, out: here.out, lawn: lawnAt(c, here) }) : [] };
    },
    list = [[g.high, true], [g.low, false]].sort(([p], [q]) => size(q) - size(p)),
    first = lay(...list[0], c.gazebo),
    both = [first, lay(...list[1], c.gazebo && !first.gazebo)],
    low = both[list[0][1] ? 1 : 0],
    all = (k) => both.flatMap((p) => p[k]),
    gazebo = both.map((p) => p.gazebo).find(Boolean);
  return { fountain, gazebo: gazebo && { id: c.id, ...gazebo }, hub: first.hub, beds: all('beds'), paths: all('paths'), low: new Set(low.paths), benches: all('benches'), rings: all('rings'), frames: all('frames'), bushes: all('bushes'), out: here.out };
}
/** Whether a fountain or a gazebo would fit in a park as it is now. */
export const roomFor = (c, what) => !!planOf({ ...c, [what]: true })[what];
/** Every park on the board. */
export const allParks = () => app.P.filter((c) => isPark(c, app.parkGone));
/** The paths of a park, as polygons. */
export const pathsOf = (c) => planOf(c).paths;

/** The paths in some parks, as one group, level with the lawn. */
export function drawPaths(list, id) {
  const made = {},
    G = new THREE.Group();
  for (const c of list) {
    const { paths, low } = planOf(c);
    for (const p of paths) {
      const y = low?.has(p) ? WALK_Y : lawnOf(c);
      pushPrism((made[PARKS[c.kind]?.ground ?? 'paving'] ??= acc()), p.map((r) => r.map(ground)), y - 0.8, y + 0.12, { id });
    }
  }
  for (const [k, A] of Object.entries(made)) G.add(mesh(A, surface(k)));
  return G;
}

const POSTS = 8;
/** The benches and the gazebos, as one group. */
export function drawSeats(benches, gazebos, id) {
  const made = {},
    G = new THREE.Group(),
    to = (k) => (made[k] ??= acc()),
    /** A box that stands along a way: from a to b beside it and from c to d along it, all from a point. */
    box = (k, [x, y], [u, v], [a, b, c, d], y0, y1, o) => pushPrism(to(k), [[[a, c], [b, c], [b, d], [a, d]].map(([s, t]) => ground([x - v * s + u * t, y + u * s + v * t]))], y0, y1, { id, under: true, ...o });
  for (const { at, way, h } of benches) {
    const [l, d] = [BENCH.long / 2, BENCH.deep / 2];
    // three boards to sit on, two to lean on, and a leg near each end
    for (const k of [0, 1, 2]) box('deckfin', at, way, [-l, l, d - 0.5 - k * 0.6, d - k * 0.6], h + 1.35, h + 1.5);
    for (const k of [0, 1]) box('deckfin', at, way, [-l, l, -d, 0.12 - d], h + 1.75 + k * 0.6, h + 2.2 + k * 0.6);
    for (const s of [-1, 1]) {
      box('deckrail', at, way, [s * (l - 0.7) - 0.1, s * (l - 0.7) + 0.1, -d, d - 0.15], h, h + 1.35);
      box('deckrail', at, way, [s * (l - 0.7) - 0.1, s * (l - 0.7) + 0.1, -d - 0.12, -d], h + 1.2, h + 2.7);
    }
  }
  for (const { at, s, h, turn } of gazebos) {
    const R = GAZEBO.r * s,
      corners = (r, first = turn) => Array.from({ length: POSTS }, (_, i) => first + (i * 2 * Math.PI) / POSTS).map((a) => [at[0] + r * Math.cos(a), at[1] + r * Math.sin(a)]),
      eight = (k, r, y0, y1, o) => pushPrism(to(k), [corners(r).map(ground)], y0, y1, { id, ...o }),
      floor = h + 1,
      eave = floor + 8,
      top = eave + R * 0.62;
    // two steps all around, the floor, the posts with a rail between them, and the beam
    eight('civic-stone', R + 1.1, h - DEEP, h + 0.5);
    eight('deckplanter', R, h + 0.5, floor);
    const p = corners(R - 0.5);
    p.forEach(([x, y], i) => {
      const [X, Y] = p[(i + 1) % POSTS],
        l = Math.hypot(X - x, Y - y),
        way = [(X - x) / l, (Y - y) / l];
      box('civic-trim', [x, y], way, [-0.25, 0.25, -0.25, 0.25], floor, eave, { under: false });
      box('civic-trim', [x, y], way, [-0.2, 0.2, 0, l], eave - 0.9, eave);
      // open on two sides, across from each other
      if (i % 4 === 0) return;
      box('civic-trim', [x, y], way, [-0.12, 0.12, 0, l], floor + 2.7, floor + 2.95);
      box('civic-trim', [x, y], way, [-0.1, 0.1, 0, l], floor + 0.35, floor + 0.5);
      const n = Math.max(3, Math.round(l / 0.9));
      for (let k = 1; k < n; k++) box('civic-trim', [x, y], way, [-0.06, 0.06, (l * k) / n - 0.06, (l * k) / n + 0.06], floor + 0.5, floor + 2.7, { under: false, roof: false });
    });
    // a roof in eight sides, with a small one on top of it
    const roof = (r, y0, r1, y1) => {
      const [a, b] = [corners(r), corners(r1)];
      a.forEach((q, i) => {
        const j = (i + 1) % POSTS;
        pushFace(to('civic-shingle'), r1 ? [[...q, y0], [...a[j], y0], [...b[j], y1], [...b[i], y1]] : [[...q, y0], [...a[j], y0], [...at, y1]], true, id);
      });
      pushPrism(to('civic-trim'), [corners(r - 0.1).map(ground)], y0 - 0.35, y0 - 0.02, { id, under: true });
    };
    roof(R + 1.2, eave + 0.35, R * 0.2, top);
    eight('civic-trim', R * 0.17, top - 0.2, top + 0.9);
    roof(R * 0.26, top + 1, 0, top + 1 + R * 0.26);
  }
  for (const [k, A] of Object.entries(made)) G.add(mesh(A, surface(k, k === 'civic-shingle' ? { side: THREE.DoubleSide } : {}), { cast: true }));
  return G;
}

/** The fountains on the board now. */
export const fountains = () => allParks().filter((c) => c.fountain).map((c) => fountainIn(c)).filter(Boolean);
/** Whether a tree has to go: the park has none, it stands on a path or a bench, or it would hang over the water or a gazebo. */
export function cleared(list) {
  const bare = allParks().filter((c) => c.trees === false).flatMap((c) => c.foot),
    r = app.board.fountain.r;
  return ([x, y, , wide]) =>
    [...bare, ...app.paths].some((p) => inside(p, [x, y])) ||
    list.some((f) => !f.own && Math.hypot(x - f.at[0], y - f.at[1]) < r * f.s + Math.max(WALK, wide)) ||
    app.gazebos.some((g) => Math.hypot(x - g.at[0], y - g.at[1]) < GAZEBO.r * g.s + wide) ||
    app.benches.some((b) => Math.hypot(x - b.at[0], y - b.at[1]) < 3.2);
}

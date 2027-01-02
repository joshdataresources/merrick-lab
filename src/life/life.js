// What makes the board a town: cars on the streets, people on the sidewalks, a train at the station, birds, street lamps, traffic
// lights and signs, and the playground behind the school. It is only for looks. It is never in an export, never counts as
// anything, and can be switched off on the Display tab. Where the device asks for less motion, it holds still.
import THREE from '../three-global.js';
import { app, onBoard } from '../app.js';
import { pairs } from '../layout/clip.js';
import { bollards, points } from '../layout/corners.js';
import { inside } from '../layout/edits.js';
import { bounds } from '../layout/shape.js';
import { BENCH, beside } from '../layout/parks.js';
import { NAMED } from '../layout/streets.js';
import { FROM } from '../scene/cameras.js';
import { fromMap, onMap, placed, rampAt, ROAD_Y, WALK_Y } from '../scene/design.js';
import { allParks, hasOwnPaths, lawnIn, parkGround, planOf } from '../scene/garden.js';
import { garagesNow, gateNow, rampNow } from '../scene/decks.js';
import { scene } from '../scene/renderer.js';
import { dice } from '../scene/dice.js';
import { glowing, setLamps } from '../look/lamps.js';
import { sunAt, sunShare, towardSun } from '../look/sun.js';
import { beams } from './beams.js';
import { BODIES } from './carbodies.js';
import { crowd, sidewalks } from './crowd.js';
import { dressed, fleet, FLEET } from './fleet.js';
import { folk } from './folk.js';
import { ARM, bollardMesh, lampMesh, playground, signMesh, smallLamps } from './furniture.js';
import { JOINTS, pose, stand, STEP, stride } from './gait.js';
import { BUS, CARS, many, moving } from './models.js';
import { libraryParking } from '../layout/library.js';
import { parkedCars } from './parked.js';
import { amid, atEdge, besideLines, lamps, onPlatform, signs } from './posts.js';
import { along, ground, roadsFrom } from './roads.js';
import { cast, castCars, shade, underCar } from './shade.js';
import { hear } from './sound.js';
import { dropAt, drops } from './water.js';
import { traffic } from './traffic.js';
import { stallsOf } from '../layout/stalls.js';

/** Things that move are drawn apart from the rest: on this layer. The Render look lays them over its still picture. */
export const LAYER = 1;
const COUNT = { cars: 110, people: 420, birds: 16 },
  CLOSE = 0.85, // px for each ft. Closer than this the people and the bollards show
  SHADOW = 26, // ft. The longest shadow someone has
  LONGEST = 5.5, // ft. The same for a car, for each ft of its height
  PAINT = ['#d8dadb', '#f4f4f2', '#3b3f45', '#8d9298', '#a92f2a', '#2c5a94', '#23262a', '#7d8f7a', '#c9a24b', '#5b7f9b', '#b5532c', '#e4e1d8'],
  TRACKS = [{ y: -349.6, way: -1 }, { y: -310, way: 1 }], // the two that run through the station. The first is on the near side of its roof
  RAIL_Y = 19.5,
  TRAIN = { cars: 5, long: 85, stop: 518, wait: 13, fast: 62, slow: 7, every: 46 }; // stop: the middle of the platform. ft and s
const SEEN = 130; // ft. Parked cars inside are drawn this close to the way in
const PLATFORM = { x: [175, 860], y: [-339, -318], h: 20, roof: 37 };

let G = null, // everything that is only there with the town life, in the design's axes
  shining = [], // the light of each of them
  L = null, // the lamps. In the Render look they light the town, so they are always there and in its export
  parts = null,
  roads,
  posts, // where the lamps, the lights, the signs and the bollards stand
  onRoad,
  paths,
  cars,
  people,
  time = 0,
  last = 0,
  still;

const rnd = dice(20261275), // with this one there are cars on Merrick Ave right from the start
  TWIST = JOINTS.indexOf('twist');
const any = (list, k) => list[Math.floor(k * list.length) % list.length];

/** How many px a foot is in the middle of the view. */
export function scaleNow() {
  const c = app.cam;
  if (app.street) return 100;
  if (c.isOrthographicCamera) return (app.VH * c.zoom) / (c.top - c.bottom);
  return app.VH / (2 * c.position.distanceTo(app.ctl.target) * Math.tan((c.fov * Math.PI) / 360));
}
/** Whether something moves now. The Render look draws its pictures without it then, and lays it over them. */
export const alive = () => !!G && app.S.life && onBoard() && !still.matches && !app.exporting && !app.drawing;
export const present = () => !!G && app.S.life && onBoard() && !app.exporting && !app.drawing;

// ---- The lamps

/** The flat parts of a park that is drawn in the design, as [kind, outline with heights]. */
const flatOf = (stay) => app.design.stays[stay].f.map(([kind, f]) => [kind, Array.from({ length: f.length / 3 }, (_, i) => f.slice(i * 3, i * 3 + 3).map((v) => v / 10))]).filter(([, p]) => Math.max(...p.map((v) => v[2])) - Math.min(...p.map((v) => v[2])) < 0.5);
/** The outlines of the lawns of a park that is drawn in the design, and of its paving, but not of the walls and small steps. */
function groundsOf(stay) {
  const s = app.board.stays[stay],
    least = s.main ? 500 : 60, // sq ft. A small square is drawn in small pieces
    all = flatOf(stay).filter(([, p]) => Math.abs(p.reduce((a, [x, y], i) => a + x * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * y, 0) / 2) > least),
    of = (kind) => all.filter(([k]) => k === kind).map(([, p]) => p);
  return { lawns: of('grass'), paved: of('paving'), covers: (p) => all.some(([, l]) => inside([l], p)) };
}
/** Where the small ones of the parks stand now: beside the lawns or the paths, on free ground. */
export function parkLamps() {
  const T = app.design.trees,
    trees = Array.from({ length: T.length / 5 }, (_, i) => T.slice(i * 5, i * 5 + 2)),
    away = (p) => !trees.some((t) => Math.hypot(t[0] - p[0], t[1] - p[1]) < 4) && !posts.lamps.some((l) => Math.hypot(l[0] - p[0], l[1] - p[1]) < 24),
    drawn = app.board.stays.flatMap((s, i) => (!s.park || (s.main ? app.parkGone : app.gone.has(i)) ? [] : [groundsOf(i)])),
    out = drawn.flatMap(({ lawns, paved, covers }) => {
      const near = 22,
        flat = (p, h) => [[2, 0], [-2, 0], [0, 2], [0, -2]].every(([x, y]) => Math.abs((parkGround([p[0] + x, p[1] + y]) ?? 99) - h) < 1.2),
        level = (h) => lawns.filter((l) => Math.abs(l[0][2] - h) < 1.2),
        apart = (list, ft, p) => !list.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < ft),
        free = (p) => {
          // what is quick to tell comes first
          if (!away(p) || !covers(p) || lawns.some((l) => inside([l], p))) return null;
          const h = parkGround(p),
            open = (q) => Math.abs((parkGround(q) ?? 99) - h) < 1.2 && !lawns.some((l) => inside([l], q));
          // beside the lawn or at the end of the paving, where its pieces meet is neither, and not on top of a wall or at the foot of one
          return h !== null && (level(h).length || paved.some((l) => Math.abs(l[0][2] - h) < 0.3 && inside([l], p))) && flat(p, h) && atEdge(p, open) ? h : null;
        },
        there = besideLines(lawns, { out: 2, apart: 34, near, free });
      // where the paving ends at a wall or at the side of some steps, which are short lines, they stand a little farther in
      there.push(...besideLines([...lawns, ...paved], { out: 6, apart: 34, near, least: 7, free: (p) => (apart(there, near, p) && !amid(p, (q) => !inside(lawns, q)) ? free(p) : null) }));
      // and on the grass, where there is no path along a lawn
      const grass = (p) => {
        if (!away(p) || !inside(lawns, p)) return null;
        const h = parkGround(p);
        return h !== null && apart(there.filter((q) => Math.abs(q[2] - h) < 6), 40, p) && inside(level(h), p) && atEdge(p, (q) => inside(level(h), q), 8) && flat(p, h) ? h : null;
      };
      return [...there, ...besideLines(lawns, { out: 5, apart: 44, near: 36, free: grass })];
    });
  for (const c of app.P.filter((b) => (b.paths || b.kind) && !hasOwnPaths(b))) {
    const { paths, beds, rings, benches } = planOf(c),
      paved = (p) => paths.some((q) => inside(q, p)),
      off = (p) => away(p) && !benches.some((b) => Math.hypot(b.at[0] - p[0], b.at[1] - p[1]) < BENCH.long * 0.8);
    if (c.kind) {
      // a curved path is in many short pieces, so these are counted off along all of it. In a plaza they stand beside the trees and the fountain
      const edges = beds.length ? [...rings.map(([at, wide]) => [...at, wide]), ...beds].map(([x, y, wide]) => [Array.from({ length: 12 }, (_, i) => [x + wide * Math.cos(i * 0.5236), y + wide * Math.sin(i * 0.5236)])]) : paths;
      for (const [x, y] of beside(edges, { every: beds.length ? 30 : 48, off: 2, free: (p) => off(p) && paved(p) === !!beds.length && !out.some((l) => Math.hypot(l[0] - p[0], l[1] - p[1]) < 34) && parkGround(p) !== null })) out.push([x, y, parkGround([x, y])]);
      continue;
    }
    out.push(...besideLines(paths.map((p) => p[0]), { out: 2, apart: 50, near: 32, free: (p) => (away(p) && !paths.some((q) => inside(q, p)) ? parkGround(p) : null) }));
  }
  return out;
}
/** For the tests: where each lamp shines from, [x, y, the ground under it, its kind] with 0 on a street, 1 in a park and 2 under a ceiling. */
export const lampsNow = () => (app.look ? shining.map(({ at, h, kind }) => [...at, h, kind]) : []);
/** Draws all lamps there are now, and lets them light what is around them. */
function light() {
  if (L) {
    glowing()?.parent?.remove(glowing());
    L.traverse((o) => (o.geometry?.dispose(), o.material?.dispose()));
    scene.remove(L);
  }
  L = new THREE.Group();
  L.name = 'lamps';
  const here = placed();
  here.add(lampMesh(posts.lamps), (L.bars = bollardMesh(posts.bollards)));
  L.add(here);
  if (app.look) {
    const small = parkLamps(),
      hung = onPlatform(PLATFORM).map((p) => [...p, PLATFORM.roof]);
    here.add(smallLamps(small, hung));
    shining = [
      ...posts.lamps.map(([x, y, dx, dy]) => ({ at: [x + dx * ARM, y + dy * ARM], h: WALK_Y, kind: 0 })),
      ...small.map(([x, y, h]) => ({ at: [x, y], h, kind: 1 })),
      ...hung.map(([x, y, h]) => ({ at: [x, y], h, kind: 2 })),
    ].map((l) => ({ ...l, on: onMap(l.at) }));
    setLamps(shining);
    L.add(glowing());
  }
  scene.add(L);
}

// ---- What stands still

/** The parked cars, none of them cut in half by a roof in the usual view. */
function park() {
  const flat = Math.hypot(FROM.x, FROM.z);
  const library = libraryParking(app.design.parking, app.P).spaces.map((s) => ({ ...s, h: s.lot ? 0.6 : 0.4 })),
    under = garagesNow();
  return parkedCars([...app.P, ...under.filter((b) => !b.drawn)], { to: fromMap([FROM.x / flat, FROM.z / flat]), climb: FROM.y / flat }, [...library, ...under.filter((b) => b.drawn).flatMap(insideOf)], rampNow);
}
/** The spaces that show through the way into the parking under the main park. */
function insideOf(b) {
  const { line: [p, q] } = gateNow(b);
  return b.layers[0].polys.flatMap((l) => stallsOf(l, { built: [b.way] })).filter(({ at }) => Math.hypot(at[0] - (p[0] + q[0]) / 2, at[1] - (p[1] + q[1]) / 2) < SEEN).map((s) => ({ ...s, h: 1.1 }));
}

const WET = drops();
/** Lets the water of the fountains fall. */
function fall() {
  app.fountains.forEach(({ at, s, h }, f) =>
    WET.forEach((d, i) => {
      const [out, up] = dropAt(d, (time * d.speed + d.t0) % 1);
      parts.water.set(f * WET.length + i, [at[0] + Math.cos(d.a) * out * s, at[1] + Math.sin(d.a) * out * s, 1, 0], h + up * s, Math.max(0.6, s));
    }),
  );
  parts.water.moved();
}

/** People who are not on their way: on the platform, in the parks and around the fountains. */
function resting() {
  const r = dice(77),
    out = [];
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28;
    out.push({ at: [PLATFORM.x[0] + r() * (PLATFORM.x[1] - PLATFORM.x[0]), r() < 0.5 ? PLATFORM.y[0] + 3 + 3 * r() : PLATFORM.y[1] - 3 - 3 * r(), Math.cos(a), Math.sin(a)], h: PLATFORM.h });
  }
  const tops = app.board.stays.map((s, i) => [s, i]).filter(([s]) => s.park);
  const { r: wide, stay, drawn } = app.board.fountain,
    wet = ([x, y]) => app.fountains.some((f) => Math.hypot(x - f.at[0], y - f.at[1]) < wide * f.s + 1);
  for (const { at, s, h, own } of app.fountains)
    for (let i = 0, n = Math.round(11 * s); i < n; i++) {
      const a = ((i + 0.7 * r()) / n) * 6.28,
        d = wide * s + 1.8 + 2 * r();
      // most of them look at the water
      out.push({ at: [at[0] + Math.cos(a) * d, at[1] + Math.sin(a) * d, ...(r() < 0.7 ? [-Math.cos(a), -Math.sin(a)] : [-Math.sin(a), Math.cos(a)])], h: h + (own ? 0 : 0.08) });
    }
  for (const [s, i] of tops) {
    if (s.main ? app.parkGone : app.gone.has(i)) continue;
    const [x0, y0, x1, y1] = bounds(s.ground);
    // the lawns and paths of the drawn parks are at different heights, so each looks for the one under it
    const faces = app.design.stays[i].f.filter((_, k) => i !== stay || !drawn.has(k)).filter(([t]) => t === 'grass' || t === 'paving' || t === '').map(([, f]) => {
      const p = [];
      for (let k = 0; k < f.length; k += 3) p.push([f[k] / 10, f[k + 1] / 10, f[k + 2] / 10]);
      return p;
    }).filter((p) => Math.max(...p.map((q) => q[2])) - Math.min(...p.map((q) => q[2])) < 0.2);
    for (let n = 0, k = 0; k < 900 && n < (s.main ? 44 : 8); k++) {
      const [x, y] = [x0 + r() * (x1 - x0), y0 + r() * (y1 - y0)],
        f = faces.filter((p) => inside([p.map((q) => q.slice(0, 2))], [x, y])).sort((a, b) => b[0][2] - a[0][2])[0];
      if (!f || wet([x, y])) continue;
      const h = f[0][2];
      // not on top of a wall, on a step or in the railing
      if (s.main && ![[3, 0], [-3, 0], [0, 3], [0, -3]].every(([u, v]) => Math.abs((parkGround([x + u, y + v]) ?? 99) - h) < 0.3)) continue;
      n++;
      const a = r() * 6.28;
      out.push({ at: [x, y, Math.cos(a), Math.sin(a)], h });
      // some of them are together
      if (r() < 0.5) out.push({ at: [x + Math.cos(a) * 2.8, y + Math.sin(a) * 2.8, -Math.cos(a), -Math.sin(a)], h });
    }
  }
  // on the paths of the parks that were laid out here. Each park has dice of its own, so nobody else moves when one changes
  for (const c of allParks().filter((b) => b.kind && !hasOwnPaths(b))) {
    const { paths, benches } = planOf(c),
      high = lawnIn(c),
      d = dice(77 + c.id),
      [x0, y0, x1, y1] = bounds(c.foot),
      there = (p) => paths.some((q) => inside(q, p)) && parkGround(p) !== null && !benches.some((b) => Math.hypot(b.at[0] - p[0], b.at[1] - p[1]) < 2.4);
    // some have just got up from a bench, or come to it
    for (const { at, way } of benches) {
      const p = [at[0] + way[0] * 3.4, at[1] + way[1] * 3.4];
      if (d() < 0.35 && there(p)) out.push({ at: [...p, ...(d() < 0.5 ? way : way.map((v) => -v))], h: high(p) + 0.12 });
    }
    for (let n = 0, k = 0; paths.length && k < 500 && n < Math.min(12, 2 + paths.length + (x1 - x0 + y1 - y0) / 120); k++) {
      const p = [x0 + d() * (x1 - x0), y0 + d() * (y1 - y0)],
        a = d() * 6.28,
        [u, v] = [Math.cos(a), Math.sin(a)];
      if (!there(p)) continue;
      n++;
      out.push({ at: [...p, u, v], h: high(p) + 0.12 });
      const q = [p[0] + u * 2.8, p[1] + v * 2.8];
      if (d() < 0.5 && there(q)) out.push({ at: [...q, -u, -v], h: high(q) + 0.12 });
    }
  }
  return out;
}

// ---- The train

/** Where the front of a train is, s seconds after it comes in: it slows down, stands at the platform and leaves. */
export function trainAt(s, { wait, fast, slow } = TRAIN, run = 2700) {
  const brake = (fast * fast) / (2 * slow),
    t1 = (run - brake) / fast,
    t2 = fast / slow;
  if (s < t1) return -run + fast * s;
  if (s < t1 + t2) {
    const t = s - t1;
    return -brake + fast * t - (slow * t * t) / 2;
  }
  if (s < t1 + t2 + wait) return 0;
  const t = s - t1 - t2 - wait;
  return t < t2 ? (slow * t * t) / 2 : brake + fast * (t - t2);
}

// ---- Building it, once for each look

function clear() {
  if (!G) return;
  G.traverse((o) => {
    o.geometry?.dispose();
    if (o.material && !o.material.userData.keep) o.material.dispose();
  });
  scene.remove(G);
  G = parts = null;
  seen = '';
}

/** Draws all of it again, for another look or another color scheme. What moves goes on from where it is. */
export function rebuild() {
  clear();
  if (!roads) return;
  G = placed();
  G.name = 'life';
  const mat = moving(),
    // the map from above has its own simple cars
    kinds = app.look ? [] : CARS.map((k, i) => many(k.name, i === 3 ? 14 : COUNT.cars, mat)),
    motor = app.look ? fleet(COUNT.cars) : null,
    under = app.look ? underCar(COUNT.cars, FLEET.shade) : shade(COUNT.cars),
    sunlit = app.look ? castCars(COUNT.cars) : null,
    rest = resting(),
    crew = folk(COUNT.people + rest.length),
    dots = shade(COUNT.people + rest.length),
    sunny = app.look ? cast(COUNT.people + rest.length) : null, // in the usual view the sun always stands the same
    birds = many('bird', COUNT.birds, moving({ wing: true })),
    water = many('drop', Math.max(1, app.fountains.length * WET.length), mat),
    train = many('train', TRAIN.cars * 2, moving({ ends: [app.design.base[0] / 10 - 25, app.design.base[2] / 10 + 25] })),
    spots = park(),
    // the Render look has their real shadows, as they stand still. In the usual view those are too coarse for something this small
    below = shade(Math.max(1, spots.length)),
    lot = app.look ? fleet(Math.max(1, spots.length)) : null,
    parked = (app.look ? [] : ['still', 'stillTall']).map((name, k) => { const l = spots.filter((s) => s.kind === k); return [l, many(name, Math.max(1, l.length), mat)]; }),
    lit = signMesh(posts.signs, mat),
    places = app.look ? Object.keys(BODIES).map((name) => ({ name, n: 0, instanceMatrix: new THREE.InstancedBufferAttribute(new Float32Array(COUNT.cars * 16), 16).setUsage(THREE.DynamicDrawUsage) })) : [],
    shine = places.map((p) => beams(p.name, p)),
    ends = [app.design.base[0] / 10 - 25, app.design.base[2] / 10 + 25],
    lamp = many('lens', TRACKS.length, mat), // one place for each train, for the lamps at its ends
    shineT = app.look ? beams('train', lamp.mesh, { front: (TRAIN.cars * TRAIN.long) / 2 - 1, wide: 3.4, high: 3.4 }, ends) : [],
    field = app.P.some((c) => c.kept && !c.held && !c.main && c.into === undefined) ? [playground()] : [];
  rest.forEach((p, i) => {
    p.tall = 0.92 + 0.14 * ((i * 0.43) % 1);
    const s = stand(i);
    p.bent = JOINTS.map((k) => s[k]);
    dots.set(COUNT.people + i, p.at, p.h, 2.6, 2.6);
  });
  water.mesh.count = app.fountains.length * WET.length;
  for (let i = 0; i < water.mesh.count; i++) water.paint(i, app.look ? '#93aab4' : '#dff1f8');
  for (let i = 0; i < COUNT.birds; i++) birds.paint(i, '#f7f7f4');
  for (let i = 0; i < TRAIN.cars * 2; i++) train.paint(i, '#c4c9cc', '#1f5aa8');
  for (const [l, m] of parked) {
    m.mesh.count = l.length;
    m.mesh.castShadow = true;
    l.forEach((s, i) => (m.set(i, s.at, s.h), m.paint(i, any(PAINT, s.c))));
  }
  below.mesh.count = app.look ? 0 : spots.length;
  spots.forEach((s, i) => below.set(i, s.at, s.h + 0.07, 19, 8.8));
  const movers = [...kinds.map((k) => k.mesh), ...(motor ? [...motor.meshes, sunlit.mesh] : []), under.mesh, ...crew.meshes, dots.mesh, ...(sunny ? [sunny.mesh] : []), birds.mesh, train.mesh, water.mesh, lit.lit, ...shine.flat(), ...shineT];
  for (const m of movers) m.layers.set(LAYER);
  light();
  for (const m of lot?.meshes || []) m.castShadow = true;
  G.add(...movers, lit.mesh, ...field, below.mesh, ...parked.map(([, m]) => m.mesh), ...(lot?.meshes || []));
  scene.add(G);
  parts = { kinds, motor, places, sunlit, lot, spots: spots.map((s) => ({ ...s, car: dressed(s.kind, s.c) })), levels: '', under, crew, rest, dots, sunny, birds, train, water, parked, below, lit, shine, lamp };
  colors = new Map();
  G.updateMatrixWorld(true);
  place();
  settle();
  show();
}
let colors = new Map(); // which car has which paint, by its place among its kind

/** The sun as the shadows of what moves need it: how much of it there is, the way to it in the group's axes, and how high it is. */
function sunNow() {
  const sun = sunAt(app.S.day, app.S.hour),
    share = sunShare(sun.up);
  return { share, up: sun.up, to: share && new THREE.Vector3(...towardSun(sun)).transformDirection(G.matrixWorld.clone().invert()) };
}
/** Puts the people where they are now, as far as they are seen. dt: s since the last time. */
function gather(dt = 0) {
  const { crew, rest, dots, sunny } = parts,
    close = (parts.close = scaleNow() > CLOSE);
  for (const m of [...crew.meshes, dots.mesh, parts.water.mesh]) m.visible = close;
  if (!close) return void (sunny && (sunny.mesh.visible = false));
  crew.start(app.cam, G.matrixWorld);
  const { share, up, to: away } = sunny ? sunNow() : { share: 0 },
    long = share && Math.min(SHADOW, 5.6 / Math.tan((Math.max(up, 1) * Math.PI) / 180)),
    flat = share && Math.hypot(away.x, away.z),
    /** The shadow of person i, from their feet away from the sun. */
    lay = (i, [x, y], h, tall) => sunny.set(i, [x - (away.x / flat) * (long * tall) * 0.46, y + (away.z / flat) * (long * tall) * 0.46, -away.x / flat, away.z / flat], h, long * tall * 1.12, 2.1 * tall);
  if (sunny) {
    sunny.mesh.visible = share > 0;
    sunny.fade(share);
  }
  people.people.forEach((p, i) => {
    const at = people.at(p),
      h = rampAt(at) ?? (p.link?.over && onRoad(at) ? ROAD_Y : WALK_Y);
    // down a ramp, and up and down a curb in half a step
    p.h = p.h === undefined ? h : p.h + Math.max(-2 * dt, Math.min(2 * dt, h - p.h));
    crew.put(i, at, p.h + 0.05, p.tall, (list, o) => {
      const t = (p.gone / (STEP * p.tall)) * Math.PI;
      if (p.go === 1) return stride(t, list, o);
      const s = pose(t, p.go, i);
      JOINTS.forEach((k, j) => (list[o + j] = s[k]));
    });
    dots.set(i, at, p.h + 0.05, 2.6, 2.6);
    if (share) lay(i, at, p.h + 0.05, p.tall);
  });
  rest.forEach((p, i) => {
    crew.put(COUNT.people + i, p.at, p.h, p.tall, (list, o) => {
      list.set(p.bent, o);
      list[o + TWIST] += 0.06 * Math.sin(time * 0.5 + i * 2.4);
    });
    if (share) lay(COUNT.people + i, p.at, p.h, p.tall);
  });
  crew.done();
  dots.moved();
  sunny?.moved();
}
const outfits = new WeakMap(); // the body and the paint of each car, for as long as it is on the board
/** The body of a car that drives. */
function carOf(c) {
  const o = outfits.get(c);
  if (o?.color === c.color) return o;
  const car = { ...dressed(c.kind, c.color), color: c.color };
  outfits.set(c, car);
  return car;
}
const closeUp = () => scaleNow() > 7; // px for each ft. Closer than this the cars are not the plainest ones
/** Puts the cars on the street and in the Render look where they are now, as far as they are seen. */
function drive() {
  const { motor, places, sunlit, under, shine } = parts,
    { share, to } = sunNow(),
    near = closeUp();
  motor.look(app.cam, G.matrixWorld);
  motor.start();
  for (const p of places) p.n = 0;
  sunlit.mesh.visible = share > 0;
  sunlit.fade(share);
  if (share) {
    const k = 1 / Math.max(to.y, Math.hypot(to.x, to.z) / LONGEST);
    sunlit.sun(-to.x * k, -to.z * k);
  }
  cars.cars.forEach((c, i) => {
    const at = cars.at(c),
      car = carOf(c),
      b = BODIES[car.name],
      level = motor.level(at, ROAD_Y, b.long, near);
    if (motor.seen()) motor.put(car, level, at, ROAD_Y + 0.03, -(c.gone / b.r) % (2 * Math.PI), c.acc < -1.5 || c.v < 0.6 ? 1 : 0);
    const p = places.find((q) => q.name === car.name),
      l = Math.hypot(at[2], at[3]) || 1,
      [x, z] = [at[2] / l, at[3] / l];
    p.instanceMatrix.array.set([x, 0, -z, 0, 0, 1, 0, 0, z, 0, x, 0, at[0], ROAD_Y + 0.05, -at[1], 1], p.n++ * 16);
    under.set(i, at, ROAD_Y + 0.1, b.long + 1.6, b.wide + 2);
    if (share) sunlit.set(i, at, ROAD_Y + 0.12, b);
  });
  motor.done();
  places.forEach((p, i) => {
    for (const m of shine[i]) Object.assign(m, { count: p.n, visible: p.n > 0 });
    p.instanceMatrix.needsUpdate = true;
  });
  under.moved();
  if (share) sunlit.moved();
}
/** Draws the parked cars as fine as they look from here. */
function settle() {
  const { lot, spots } = parts;
  if (!lot) return;
  const near = closeUp();
  lot.look(app.cam, G.matrixWorld);
  const levels = spots.map((s) => lot.level(s.at, s.h, 16, near));
  if (levels.join('') !== parts.levels) {
    parts.levels = levels.join('');
    lot.start();
    spots.forEach((s, i) => lot.put(s.car, levels[i], s.at, s.h));
    lot.done();
  }
}
/** Puts everything where it is now. */
function place(dt) {
  const { kinds, motor, under, birds, train } = parts,
    n = kinds.map(() => 0);
  if (motor) drive();
  else cars.cars.forEach((c, i) => {
    const at = cars.at(c),
      k = n[c.kind]++;
    if (k >= kinds[c.kind].mesh.instanceMatrix.count) return void n[c.kind]--;
    kinds[c.kind].set(k, at, ROAD_Y + 0.05);
    const paint = any(PAINT, c.color),
      key = `${c.kind} ${k}`;
    if (colors.get(key) !== paint) {
      colors.set(key, paint);
      kinds[c.kind].paint(k, ...(CARS[c.kind].name === 'bus' ? BUS.paint : [paint]));
    }
    under.set(i, at, ROAD_Y + 0.12, CARS[c.kind].long + 3, 8.6);
  });
  kinds.forEach((k, i) => {
    k.mesh.count = n[i];
    k.moved();
  });
  if (!motor) under.moved();
  gather(dt);
  if (parts.close) fall();
  for (let i = 0; i < COUNT.birds; i++) {
    // two loose flocks that circle over the park and over the avenue
    const f = i % 2,
      a = time * (0.09 + 0.02 * f) + (i >> 1) * 0.055 + f * 2.4,
      r = 330 + 60 * f + 16 * Math.sin(i * 2.1 + time * 0.3),
      c = f ? [380, 120] : [-200, 560];
    birds.set(i, [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r * 0.7, -Math.sin(a), Math.cos(a) * 0.7], 190 + 40 * f + 9 * Math.sin(time * 0.6 + i), app.street ? 1.3 : 3.4); // bigger from above, or they would not show
    birds.swing(i, time * 9 + i * 1.3, 0.8 + 0.5 * Math.sin(time * 0.7 + i));
  }
  birds.moved();
  parts.lit.show(cars.time);
  const round = TRAIN.every * 2;
  TRACKS.forEach(({ y, way }, t) => {
    const s = (time + 34 + t * TRAIN.every) % round,
      front = trainAt(s) * way,
      gone = Math.abs(front) > 2690;
    for (let k = 0; k < TRAIN.cars; k++) {
      const x = TRAIN.stop + front + (k - (TRAIN.cars - 1) / 2) * TRAIN.long;
      train.set(t * TRAIN.cars + k, [gone ? 1e5 : x, y, 1, 0], RAIL_Y);
    }
    parts.lamp.set(t, [gone ? 1e5 : TRAIN.stop + front, y, way, 0], RAIL_Y);
    if (t === 0 || !gone) parts.rumble = gone ? 1e5 : TRAIN.stop + front;
  });
  train.moved();
  parts.lamp.moved();
}

/** The board changed: other parking has other cars, a cleared park no visitors, and a new fountain has people around it. */
export function board() {
  if (!G) return;
  const spots = present() || app.S.life ? park() : [],
    key = `${spots.length} ${spots[0]?.at} ${spots[spots.length - 1]?.at} ${app.parkGone} ${app.gone.size} ${JSON.stringify([app.fountains, app.gazebos, app.benches, app.bushes])} ${app.look || app.P.some((c) => c.kind) ? JSON.stringify(app.paths) : ''} ${garagesNow().map((g) => [g.id, g.top, g.steps?.poly])}`;
  if (key === parts.key) return;
  if (parts.key === undefined) return void (parts.key = key);
  rebuild();
  parts.key = key;
}

/** Whether it shows, and what of it. */
export function show() {
  if (!G) return;
  // around a building that is shaped from above, nothing moves. A park and the street are seen with their people
  const above = app.detail && !app.street;
  G.visible = present() && !(above && !app.detail.park);
  L.visible = app.look ? !(above && !app.detail.park) : G.visible;
  // on the map the bollards are as small as people, so they show from as close. In the Render look they have shadows, so they stay
  L.bars.visible = !!(app.look || app.street || scaleNow() > CLOSE);
  // the blocks under them fade while the lots are worked on, and around a park that is designed
  const shown = app.S.layer !== 'lot' && !above;
  for (const m of [parts.below, ...parts.parked.map(([, m]) => m)]) m.mesh.visible = shown;
  for (const m of parts.lot?.meshes || []) m.visible = shown && m.count > 0;
}

let seen = '';
/** Where nothing moves, the people are still drawn for the place one looks from. */
function look() {
  const { matrixWorld, projectionMatrix } = app.cam,
    from = [...matrixWorld.elements, projectionMatrix.elements[0], projectionMatrix.elements[5], scaleNow() > CLOSE].join();
  if (from === seen) return;
  seen = from;
  gather();
  if (parts.motor) drive();
}

/** Called for each picture. */
export function tick() {
  if (!G) return;
  settle();
  show();
  const now = performance.now() / 1000,
    dt = Math.min(0.06, now - last);
  last = now;
  hear(parts.rumble);
  if (!alive() || !G.visible || document.hidden) return void (G.visible && !alive() && look());
  time += dt;
  const you = app.street?.at;
  cars.step(dt, you);
  if (parts.close || app.street) people.step(dt, you);
  place(dt);
}

export function init() {
  still = matchMedia('(prefers-reduced-motion: reduce)');
  const land = (...keys) => ground(keys.flatMap((k) => app.design.land[k].map((p) => p.map(pairs)))),
    at = { walk: land('walk', 'brick'), drive: land('road', 'bike'), ramp: land('ramp') },
    path = [...app.design.land.bike.map((p) => p.map(pairs)), ...app.design.ramps.bike.map((f) => [points(f).map((p) => p.slice(0, 2))])];
  onRoad = land('road');
  roads = roadsFrom(app.design.ways, app.design.base.map((v) => v / 10), onRoad);
  const bars = bollards(app.design.ramps.lines, ground(path));
  paths = sidewalks(roads, land('walk', 'brick', 'ramp'));
  // no lamp stands where cars drive into the parking under the main park
  const door = app.board.stays.find((s) => s.under)?.under.door,
    off = ([x, y]) => {
      const [[a, b], [c]] = door.line;
      return x > a - 3 && x < c + 3 && (y - b) * door.n[1] > 0 && (y - b) * door.n[1] < 50;
    };
  posts = { lamps: lamps(roads.streets, paths, { ...at, walk: (p) => at.walk(p) && !(door && off(p)) }, Array.from({ length: app.design.trees.length / 5 }, (_, i) => app.design.trees.slice(i * 5, i * 5 + 2))), signs: signs(roads, at, NAMED), bollards: bars.map((p) => [...p, rampAt(p) ?? WALK_Y]) };
  cars = traffic(roads, COUNT.cars, rnd, CARS, at.drive);
  // more people on the wider streets and near the station
  const [sx, sy] = [518, -330];
  people = crowd(paths, COUNT.people, rnd, (p) => {
    const [x, y] = along(p, p.len / 2),
      d = Math.hypot(x - sx, y - sy);
    return (p.street.w >= 90 ? 0.5 : p.street.w >= 45 ? 3 : p.street.w >= 30 ? 1.6 : 0.25) * (0.25 + 1.5 * Math.exp(-d / 700));
  }, bars);
  // some time goes by, so nobody starts on a crossing
  for (let i = 0; i < 160; i++) (cars.step(0.1), people.step(0.1));
  rebuild();
  parts.key = undefined;
  board();
  last = performance.now() / 1000;
}
/** The car that is where someone wants to stand, or nothing. */
export const carAt = (at) => (present() ? cars.inside(at, 1.5) : undefined);
/** The cars that move: { id, at, v, big }, in ft and s. */
export const driving = () => (alive() && G.visible ? cars.cars.map((c) => ({ id: c.id, at: cars.at(c), v: c.v, big: c.big, long: c.long })) : []);
/** For the tests. */
export const stats = () => ({ cars: cars?.cars.length, people: people?.people.length, parked: parts?.spots.length, shown: !!G?.visible, drops: G?.visible && parts.close ? parts.water.mesh.count : 0, close: !!parts?.close, drawn: parts?.crew.drawn(), fleet: parts && { map: parts.kinds.reduce((a, k) => a + k.mesh.count, 0), moving: parts.motor?.drawn(), parked: parts.lot?.drawn() }, time, posts: posts && { lamps: posts.lamps.length, bollards: posts.bollards, bars: !!L?.visible && L.bars.visible, lights: posts.signs.lights.length, stops: posts.signs.stops.map((s) => [...s.at, ...s.way]) }, first: cars && cars.at(cars.cars[0]) });

// What makes the board a town: cars on the streets, people on the sidewalks, a train at the station, birds, clouds and street
// lamps. It is only for looks. It is never in an export, never counts as anything, and can be switched off on the Display tab.
// Where the device asks for less motion, it holds still.
import THREE from '../three-global.js';
import { app, onBoard } from '../app.js';
import { groundOf, inside } from '../layout/edits.js';
import { bounds } from '../layout/shape.js';
import { placed, ROAD_Y, WALK_Y } from '../scene/design.js';
import { scene } from '../scene/renderer.js';
import { dice } from '../scene/props.js';
import { isNight } from '../look/town.js';
import { footing } from '../view/street.js';
import { crowd, sidewalks } from './crowd.js';
import { CARS, many, moving, shade } from './models.js';
import { along, roadsFrom } from './roads.js';
import { hear } from './sound.js';
import { traffic } from './traffic.js';

/** Things that move are drawn apart from the rest: on this layer. The Render look lays them over its still picture. */
export const LAYER = 1;
const COUNT = { cars: 110, people: 420, birds: 16, parked: 1400 },
  CLOSE = 0.85, // px for each ft. Closer than this the people show
  PAINT = ['#d8dadb', '#f4f4f2', '#3b3f45', '#8d9298', '#a92f2a', '#2c5a94', '#23262a', '#7d8f7a', '#c9a24b', '#5b7f9b', '#b5532c', '#e4e1d8'],
  SHIRT = ['#c9483b', '#2f6f9f', '#e0b04a', '#f1efe9', '#3c4a5c', '#5f8f63', '#d9835b', '#8a5b8f', '#6b7480', '#d8c7ae', '#263238', '#b7cbd6'],
  PANTS = ['#2d3a4f', '#3d3d40', '#8a7a62', '#59667a', '#1f2430', '#a79a85'],
  SKIN = ['#8d5a3c', '#c68e6a', '#e6b998', '#5c3a28', '#f0cdb0', '#a8714f'],
  TRACKS = [{ y: -349.6, way: -1 }, { y: -310, way: 1 }], // the two that run through the station. The first is on the near side of its roof
  RAIL_Y = 19.5,
  TRAIN = { cars: 5, long: 85, stop: 518, wait: 13, fast: 62, slow: 7, every: 46 }; // stop: the middle of the platform. ft and s
const PLATFORM = { x: [175, 860], y: [-339, -318], h: 20 };

let G = null, // everything, in the design's axes
  parts = null,
  roads,
  paths,
  cars,
  people,
  time = 0,
  last = 0,
  still;

const rnd = dice(20261222);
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

// ---- What stands still

/** Cars on the open levels of the parking: about half of the places one could draw there. A look, not a count. */
function park(P) {
  const spots = [];
  for (const b of P) {
    if (b.cell || b.into !== undefined || !(b.deck || b.lot)) continue;
    const h = b.lot ? 1.1 : (b.up || 0) + b.H + 0.1,
      r = dice(b.id * 13 + 5);
    for (const poly of b.lot ? b.foot : groundOf(b)) {
      const [x0, y0, x1, y1] = bounds([poly]),
        long = x1 - x0 >= y1 - y0,
        [a0, a1, c0, c1] = long ? [x0, x1, y0, y1] : [y0, y1, x0, x1];
      // rows of two stalls, nose to nose, with an aisle between them
      for (let c = c0 + 12; c < c1 - 10; c += 61)
        for (const [side, way] of [[0, 1], [18.5, -1]])
          for (let a = a0 + 8; a < a1 - 8; a += 9.2) {
            if (r() < 0.45 || spots.length >= COUNT.parked) continue;
            const p = long ? [a, c + side] : [c + side, a],
              near = [[-9, -5], [9, -5], [9, 5], [-9, 5], [0, 0]].map(([u, v]) => (long ? [p[0] + v, p[1] + u] : [p[0] + u, p[1] + v]));
            if (!near.every((q) => inside(poly, q))) continue;
            const R = b.ramp;
            if (R && near.some(([x, y]) => x > R[0] - 3 && x < R[2] + 3 && y > R[1] - 3 && y < R[3] + 3)) continue;
            const s = r() < 0.8 ? way : -way;
            spots.push({ at: long ? [p[0], p[1], 0, s] : [p[0], p[1], s, 0], h, kind: r() < 0.55 ? 0 : 1, c: r() });
          }
    }
  }
  return spots;
}

/** Lamps along the wider streets, a step in from the curb. */
function lamps() {
  const out = [];
  for (const s of roads.streets) {
    if (s.w < 30) continue;
    for (const p of paths.filter((q) => q.street === s))
      for (let d = 30; d < p.len - 20; d += 95) {
        const [x, y, dx, dy] = along(p, d),
          // the last bit of sidewalk before the cars, seen from the middle of it
          k = [1, -1].map((e) => {
            for (let o = 2; o < 32; o++) {
              const q = [x + dy * e * o, y - dx * e * o],
                on = footing(q);
              if (on === null) return null;
              if (on === ROAD_Y && footing([q[0] + dy * e * 8, q[1] - dx * e * 8]) === ROAD_Y) return [x + dy * e * (o - 1.6), y - dx * e * (o - 1.6)];
            }
            return null;
          }).find((q) => q && footing(q) === WALK_Y);
        if (!k || out.some((o) => Math.hypot(o[0] - k[0], o[1] - k[1]) < 50)) continue;
        const l = Math.hypot(k[0] - x, k[1] - y) || 1;
        out.push([...k, (k[0] - x) / l, (k[1] - y) / l]);
      }
  }
  return out;
}
function lampMesh(list) {
  const real = app.look,
    c = (h) => (real ? new THREE.Color(h).convertSRGBToLinear() : new THREE.Color(h)),
    M = real ? THREE.MeshStandardMaterial : THREE.MeshLambertMaterial,
    pole = new THREE.CylinderGeometry(0.16, 0.26, 15, 6).translate(0, 7.5, 0),
    arm = new THREE.BoxGeometry(4.4, 0.18, 0.18).translate(2.1, 15, 0),
    head = new THREE.BoxGeometry(1.8, 0.28, 0.75).translate(4.1, 14.9, 0),
    dark = new M({ color: c('#3c444b') }),
    light = new M({ color: c('#fff1cf'), emissive: c('#ffd98a'), emissiveIntensity: isNight() && !real ? 1 : 0.25 }),
    g = new THREE.Group(),
    o = new THREE.Object3D();
  for (const [s, m] of [[pole, dark], [arm, dark], [head, light]]) {
    const i = new THREE.InstancedMesh(s, m, list.length);
    list.forEach(([x, y, dx, dy], k) => {
      o.position.set(x, WALK_Y, -y);
      o.rotation.set(0, Math.atan2(dy, dx), 0);
      o.updateMatrix();
      i.setMatrixAt(k, o.matrix);
    });
    i.castShadow = !!app.look;
    i.frustumCulled = false;
    g.add(i);
  }
  return g;
}

/** People who are not on their way: on the platform and in the parks. */
function resting() {
  const r = dice(77),
    out = [];
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28;
    out.push({ at: [PLATFORM.x[0] + r() * (PLATFORM.x[1] - PLATFORM.x[0]), r() < 0.5 ? PLATFORM.y[0] + 3 + 3 * r() : PLATFORM.y[1] - 3 - 3 * r(), Math.cos(a), Math.sin(a)], h: PLATFORM.h });
  }
  const tops = app.board.stays.map((s, i) => [s, i]).filter(([s]) => s.park);
  for (const [s, i] of tops) {
    if (s.main && app.parkGone) continue;
    const [x0, y0, x1, y1] = bounds(s.ground);
    // the lawns and paths of the drawn parks are at different heights, so each looks for the one under it
    const faces = app.design.stays[i].f.filter(([t]) => t === 'grass' || t === 'paving' || t === '').map(([, f]) => {
      const p = [];
      for (let k = 0; k < f.length; k += 3) p.push([f[k] / 10, f[k + 1] / 10, f[k + 2] / 10]);
      return p;
    }).filter((p) => Math.max(...p.map((q) => q[2])) - Math.min(...p.map((q) => q[2])) < 0.2 && p[0][2] < 6);
    for (let n = 0, k = 0; k < 900 && n < (s.main ? 44 : 8); k++) {
      const [x, y] = [x0 + r() * (x1 - x0), y0 + r() * (y1 - y0)],
        f = faces.filter((p) => inside([p.map((q) => q.slice(0, 2))], [x, y])).sort((a, b) => b[0][2] - a[0][2])[0];
      if (!f) continue;
      n++;
      const a = r() * 6.28,
        h = f[0][2];
      out.push({ at: [x, y, Math.cos(a), Math.sin(a)], h });
      // some of them are together
      if (r() < 0.5) out.push({ at: [x + Math.cos(a) * 2.8, y + Math.sin(a) * 2.8, -Math.cos(a), -Math.sin(a)], h });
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
}

/** Draws all of it again, for another look or another color scheme. What moves goes on from where it is. */
export function rebuild() {
  clear();
  if (!roads) return;
  G = placed();
  G.name = 'life';
  const mat = moving(),
    kinds = CARS.map((k, i) => many(k.name, i === 3 ? 14 : COUNT.cars, mat)),
    under = shade(COUNT.cars),
    folk = many('person', COUNT.people, mat),
    rest = resting(),
    idle = many('person', rest.length, mat),
    dots = shade(COUNT.people + rest.length),
    birds = many('bird', COUNT.birds, moving({ wing: true })),
    train = many('train', TRAIN.cars * 2, moving({ ends: [app.design.base[0] / 10 - 25, app.design.base[2] / 10 + 25] })),
    spots = park(app.P),
    parked = ['still', 'stillTall'].map((name, k) => { const l = spots.filter((s) => s.kind === k); return [l, many(name, Math.max(1, l.length), mat)]; }),
    posts = lampMesh(lamps());
  people.people.forEach((p, i) => folk.paint(i, any(SHIRT, p.aside + 0.5), any(PANTS, (p.tall * 37) % 1), any(SKIN, (p.pace * 7) % 1)));
  rest.forEach(({ at, h }, i) => {
    idle.paint(i, any(SHIRT, (i * 0.618) % 1), any(PANTS, (i * 0.37) % 1), any(SKIN, (i * 0.77) % 1));
    idle.set(i, at, h, 0.92 + 0.14 * ((i * 0.43) % 1));
    dots.set(COUNT.people + i, at, h + 0.06, 2.4, 2.4);
  });
  for (let i = 0; i < COUNT.birds; i++) birds.paint(i, isNight() ? '#8d98a5' : '#f7f7f4');
  for (let i = 0; i < TRAIN.cars * 2; i++) train.paint(i, '#c4c9cc', '#1f5aa8');
  for (const [l, m] of parked) {
    m.mesh.count = l.length;
    l.forEach((s, i) => (m.set(i, s.at, s.h), m.paint(i, any(PAINT, s.c))));
  }
  const movers = [...kinds.map((k) => k.mesh), under.mesh, folk.mesh, idle.mesh, dots.mesh, birds.mesh, train.mesh];
  for (const m of movers) m.layers.set(LAYER);
  G.add(...movers, posts, ...parked.map(([, m]) => m.mesh));
  scene.add(G);
  parts = { kinds, under, folk, idle, dots, birds, train, parked, posts };
  colors = new Map();
  place();
  show();
}
let colors = new Map(); // which car has which paint, by its place among its kind

/** Puts everything where it is now. */
function place() {
  const { kinds, under, folk, idle, dots, birds, train } = parts,
    n = kinds.map(() => 0),
    close = scaleNow() > CLOSE;
  cars.cars.forEach((c, i) => {
    const at = cars.at(c),
      k = n[c.kind]++;
    if (k >= kinds[c.kind].mesh.instanceMatrix.count) return void n[c.kind]--;
    kinds[c.kind].set(k, at, ROAD_Y + 0.05);
    const paint = any(PAINT, c.color),
      key = `${c.kind} ${k}`;
    if (colors.get(key) !== paint) {
      colors.set(key, paint);
      kinds[c.kind].paint(k, paint, '#2b6cb0');
    }
    under.set(i, at, ROAD_Y + 0.12, CARS[c.kind].long + 3, 8.6);
  });
  kinds.forEach((k, i) => ((k.mesh.count = n[i]), k.moved()));
  under.moved();
  folk.mesh.visible = idle.mesh.visible = dots.mesh.visible = close;
  if (close) {
    people.people.forEach((p, i) => {
      const at = people.at(p),
        h = p.link?.over ? ROAD_Y : WALK_Y;
      folk.set(i, at, h + 0.05, p.tall);
      folk.swing(i, p.gone * 1.18, p.wait > 0 || p.next ? 0 : 0.52);
      dots.set(i, at, h + 0.12, 2.4, 2.4);
    });
    folk.moved();
    dots.moved();
  }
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
  const round = TRAIN.every * 2;
  TRACKS.forEach(({ y, way }, t) => {
    const s = (time + 34 + t * TRAIN.every) % round,
      front = trainAt(s) * way,
      gone = Math.abs(front) > 2690;
    for (let k = 0; k < TRAIN.cars; k++) {
      const x = TRAIN.stop + front + (k - (TRAIN.cars - 1) / 2) * TRAIN.long;
      train.set(t * TRAIN.cars + k, [gone ? 1e5 : x, y, 1, 0], RAIL_Y);
    }
    if (t === 0 || !gone) parts.rumble = gone ? 1e5 : TRAIN.stop + front;
  });
  train.moved();
}

/** The board changed: other parking has other cars, and a cleared park no visitors. */
export function board() {
  if (!G) return;
  const spots = present() || app.S.life ? park(app.P) : [],
    key = `${spots.length} ${spots[0]?.at} ${spots[spots.length - 1]?.at} ${app.parkGone}`;
  if (key === parts.key) return;
  if (parts.key === undefined) return void (parts.key = key);
  rebuild();
  parts.key = key;
}

/** Whether it shows, and what of it. */
export function show() {
  if (!G) return;
  G.visible = present() && !app.detail;
  // the blocks under them fade while the lots are worked on
  for (const [, m] of parts.parked) m.mesh.visible = app.S.layer !== 'lot';
}

/** Called for each picture. */
export function tick() {
  if (!G) return;
  show();
  const now = performance.now() / 1000,
    dt = Math.min(0.06, now - last);
  last = now;
  hear(parts.rumble);
  if (!alive() || !G.visible || document.hidden) return;
  time += dt;
  cars.step(dt);
  if (parts.folk.mesh.visible || app.street) people.step(dt);
  place();
}

export function init() {
  still = matchMedia('(prefers-reduced-motion: reduce)');
  roads = roadsFrom(app.design.ways, app.design.base.map((v) => v / 10));
  paths = sidewalks(roads, (p) => footing(p) === WALK_Y);
  cars = traffic(roads, COUNT.cars, rnd, CARS);
  // more people on the wider streets and near the station
  const [sx, sy] = [518, -330];
  people = crowd(paths, COUNT.people, rnd, (p) => {
    const [x, y] = along(p, p.len / 2),
      d = Math.hypot(x - sx, y - sy);
    return (p.street.w >= 90 ? 0.5 : p.street.w >= 45 ? 3 : p.street.w >= 30 ? 1.6 : 0.25) * (0.25 + 1.5 * Math.exp(-d / 700));
  });
  // some time goes by, so nobody starts on a crossing
  for (let i = 0; i < 160; i++) (cars.step(0.1), people.step(0.1));
  rebuild();
  parts.key = undefined;
  board();
  last = performance.now() / 1000;
}
/** For the tests. */
export const stats = () => ({ cars: cars?.cars.length, people: people?.people.length, parked: parts?.parked.reduce((a, [l]) => a + l.length, 0), shown: !!G?.visible, close: !!parts?.folk.mesh.visible, time, first: cars && cars.at(cars.cars[0]) });

// What stands on the streets: lamps, traffic lights, stop signs and street names. And the playground behind the school. All of it
// is part of the town life, so it goes with its switch and is never in an export.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { lamplit } from '../look/lamplit.js';
import { glow as bright, NIGHT } from '../look/night.js';
import { follow } from '../scene/materials.js';
import { ROAD_Y, WALK_Y } from '../scene/design.js';
import { many } from './models.js';
import { shows } from './posts.js';

const HIGH = { lamp: 15, arm: 18.5, stop: 7.6, name: 9.6 }, // ft
  LIGHT = ['#ff2d1f', '#ffab0a', '#12c464'], // red, yellow and green
  NAMES = ['Merrick Ave', 'Sunrise Hwy'];

/** ft from the post of a street lamp to its light, along the arm. */
export const ARM = 4.2;

const real = () => !!app.look;
const tone = (h) => (real() ? new THREE.Color(h).convertSRGBToLinear() : new THREE.Color(h));
const paint = (color, o = {}) => (real() ? Object.assign(new THREE.MeshStandardMaterial({ color: tone(color), ...o }), { onBeforeCompile: lamplit }) : new THREE.MeshLambertMaterial({ color: tone(color), ...o }));

/** One shape at many places. Each is [x, y, height, the way its own x points, how much longer it is that way]. */
function put(shape, material, list, cast = true) {
  const m = new THREE.InstancedMesh(shape, material, Math.max(1, list.length)),
    o = new THREE.Object3D();
  m.count = list.length;
  list.forEach(([x, y, h, [dx, dy], long = 1], i) => {
    o.position.set(x, h, -y);
    o.rotation.set(0, Math.atan2(dy, dx), 0);
    o.scale.set(long, 1, 1);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  });
  m.castShadow = cast && real();
  m.frustumCulled = false;
  return m;
}
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const pole = (r, high) => new THREE.CylinderGeometry(r * 0.75, r, high, 8).translate(0, high / 2, 0);

/** list: [x, y, the way to the street]. */
export function lampMesh(list) {
  const g = new THREE.Group(),
    dark = paint('#3c444b'),
    at = list.map(([x, y, dx, dy]) => [x, y, WALK_Y, [dx, dy]]),
    in_ = real(),
    glow = follow(paint('#fff1cf', { emissive: tone('#ffd98a') }), (m, n) => (m.emissiveIntensity = Math.max(0.35, in_ ? 1.6 * bright.value : n)));
  g.add(
    put(pole(0.3, HIGH.lamp), dark, at),
    put(new THREE.CylinderGeometry(0.42, 0.55, 1.6, 8).translate(0, 0.8, 0), dark, at),
    put(box(4.8, 0.22, 0.22, 2.2, HIGH.lamp), dark, at),
    put(box(2.2, 0.3, 0.95, 4.2, HIGH.lamp + 0.05), dark, at),
    put(box(2, 0.16, 0.8, 4.2, HIGH.lamp - 0.16), glow, at, false),
  );
  return g;
}

/** Posts that keep cars off the corners, as [x, y, the ground they stand on]: steel, with a round top and a light band. */
export function bollardMesh(list) {
  const g = new THREE.Group(),
    at = list.map(([x, y, h]) => [x, y, h - 0.1, [1, 0]]),
    steel = paint('#3c444b'),
    r = 0.28;
  g.add(
    put(new THREE.CylinderGeometry(r, r, 3.1, 12, 1, true).translate(0, 1.55, 0), steel, at),
    put(new THREE.SphereGeometry(r, 12, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 3.1, 0), steel, at),
    put(new THREE.CylinderGeometry(r + 0.02, r + 0.02, 0.22, 12, 1, true).translate(0, 2.7, 0), paint('#d9dcd8'), at, false),
  );
  g.name = 'bollards';
  return g;
}

/**
 * The small ones, only in the Render look: lanterns on posts in the parks, as [x, y, the ground they stand on], and round lamps
 * that hang from a ceiling, as [x, y, the floor under them, the ceiling].
 */
export function smallLamps(park, hung) {
  const g = new THREE.Group(),
    dark = paint('#33393e'),
    glow = follow(paint('#fff1cf', { emissive: tone('#ffd98a') }), (m) => (m.emissiveIntensity = Math.max(0.2, 1.5 * bright.value))),
    at = park.map(([x, y, h]) => [x, y, h, [1, 0]]),
    top = NIGHT.small.high,
    under = hung.map(([x, y, h]) => [x, y, h + NIGHT.roof.high, [1, 0]]),
    cords = [...new Set(hung.map(([, , h, top]) => top - h))];
  g.add(
    put(pole(0.2, top - 0.8), dark, at),
    put(new THREE.CylinderGeometry(0.3, 0.42, 1.1, 8).translate(0, 0.55, 0), dark, at),
    put(new THREE.CylinderGeometry(0.44, 0.3, 1.3, 10).translate(0, top, 0), glow, at, false),
    put(new THREE.CylinderGeometry(0.12, 0.72, 0.42, 10).translate(0, top + 0.84, 0), dark, at),
    ...cords.map((room) => put(new THREE.CylinderGeometry(0.06, 0.06, room - NIGHT.roof.high, 5).translate(0, (room - NIGHT.roof.high) / 2, 0), dark, under.filter((_, i) => hung[i][3] - hung[i][2] === room), false)),
    put(new THREE.CylinderGeometry(0.35, 1.1, 0.5, 14).translate(0, 0.35, 0), dark, under),
    put(new THREE.CylinderGeometry(0.95, 0.95, 0.14, 14).translate(0, 0.05, 0), glow, under, false),
  );
  return g;
}

// ---- One picture with the signs

const CELL = 128,
  SIZE = [512, CELL * (1 + NAMES.length)];
const sheets = {};
/** One for each look, as they read colors in different ways. */
function faces() {
  const key = real() ? 'real' : 'usual';
  if (sheets[key]) return sheets[key];
  const c = document.createElement('canvas');
  [c.width, c.height] = SIZE;
  const g = c.getContext('2d'),
    write = (text, x, y, size, wide) => {
      g.fillStyle = '#ffffff';
      g.font = `700 ${size}px Inter, system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, x, y, wide);
    };
  g.fillStyle = '#c0261f';
  g.fillRect(0, 0, CELL, CELL);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 5;
  g.beginPath();
  for (let i = 0; i < 8; i++) g.lineTo(CELL / 2 + 58 * Math.cos(((i + 0.5) * Math.PI) / 4), CELL / 2 + 58 * Math.sin(((i + 0.5) * Math.PI) / 4));
  g.closePath();
  g.stroke();
  write('STOP', CELL / 2, CELL / 2 + 3, 40, 96);
  NAMES.forEach((name, i) => {
    const y = CELL * (i + 1);
    g.fillStyle = '#1d6b43';
    g.fillRect(0, y, 512, CELL);
    g.lineWidth = 6;
    g.strokeRect(9, y + 9, 494, CELL - 18);
    write(name, 256, y + CELL / 2 + 4, 74, 450);
  });
  const sheet = (sheets[key] = new THREE.CanvasTexture(c));
  sheet.anisotropy = 8;
  if (real()) sheet.encoding = THREE.sRGBEncoding;
  return sheet;
}
/** A flat shape with a part of the picture on it. It faces the cars that come. */
function face(shape, [u0, v0, u1, v1], z) {
  const uv = shape.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), 1 - v1 + uv.getY(i) * (v1 - v0));
  return shape.rotateY(Math.PI).translate(0, 0, z);
}

/** How far along the arm the name hangs: between the post and the first light, or past the last one where that is too short. */
const nameAt = (l) => (l.heads[0] > 9 ? (l.heads[0] - 0.4) / 2 : l.arm + 4.6);
/** An octagon that stands on a flat side, with the picture upright on it. */
function octagon(r) {
  const g = new THREE.CircleGeometry(r, 8).rotateZ(Math.PI / 8),
    { position: p, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / r / 2, 0.5 + p.getY(i) / r / 2);
  return g;
}
/** A post's own x points to the left of the cars it is for, over the lanes. Then its z points the way they go. */
const left = ([dx, dy]) => [-dy, dx];

/** { mesh, lit, show(time) }. lit is what changes, and is drawn with what moves. */
export function signMesh({ lights, stops }, moving) {
  const g = new THREE.Group(),
    dark = paint('#3c444b'),
    metal = paint('#8e979d'),
    black = paint('#1d2126'),
    map = faces();
  const in_ = real(),
    print = follow(paint('#ffffff', { map, emissiveMap: map }), (m, n) => m.emissive.setScalar(in_ ? 0.35 * bright.value : 0.47 * n)),
    posts = lights.map((l) => [...l.at, ROAD_Y, left(l.way)]),
    arms = lights.map((l) => [...l.at, HIGH.arm, left(l.way), Math.max(l.arm + 1.5, l.name ? nameAt(l) + 3.4 : 0)]),
    // each head hangs from the arm, and one more is on the post for who stands at the corner
    heads = lights.flatMap((l) => [...l.heads.map((o) => [o, HIGH.arm - 4]), [0, 9]].map(([o, h]) => ({ l, h, at: [l.at[0] + left(l.way)[0] * o, l.at[1] + left(l.way)[1] * o] }))),
    boxes = heads.map((h) => [...h.at, h.h, left(h.l.way)]),
    signs = stops.map((s) => [...s.at, ROAD_Y, left(s.way)]);
  g.add(
    put(pole(0.42, HIGH.arm + 0.6), dark, posts),
    put(box(1, 0.36, 0.36, 0.5), dark, arms),
    put(box(1.3, 3.8, 0.9, 0, 1.9, -0.75), black, boxes),
    put(pole(0.13, HIGH.stop + 1.2), metal, signs.filter((_, i) => !stops[i].name)),
    put(pole(0.13, HIGH.name + 0.4), metal, signs.filter((_, i) => stops[i].name)),
    put(new THREE.CylinderGeometry(1.32, 1.32, 0.09, 8).rotateY(Math.PI / 8).rotateX(Math.PI / 2).translate(0, HIGH.stop, -0.16), metal, signs),
    put(face(octagon(1.3), [0, 0, CELL / SIZE[0], CELL / SIZE[1]], -0.23).translate(0, HIGH.stop, 0), print, signs, false),
  );
  NAMES.forEach((name, i) => {
    const uv = [0, (CELL * (i + 1)) / SIZE[1], 1, (CELL * (i + 2)) / SIZE[1]],
      over = lights.filter((l) => l.name === name).map((l) => [l.at[0] + left(l.way)[0] * nameAt(l), l.at[1] + left(l.way)[1] * nameAt(l), HIGH.arm - 1.1, left(l.way)]),
      small = stops.filter((s) => s.name === name).map((s) => [...s.at, HIGH.name, left(s.way)]);
    g.add(
      put(box(6.6, 1.66, 0.12), metal, over),
      put(face(new THREE.PlaneGeometry(6.5, 1.6), uv, -0.08), print, over, false),
      put(box(3.3, 0.84, 0.1, 0, 0, -0.16), metal, small),
      put(face(new THREE.PlaneGeometry(3.2, 0.8), uv, -0.23), print, small, false),
    );
  });
  // the lamp of each head that is on. The other two are the dark of its box
  const lit = many('lens', heads.length, moving);
  let was = '';
  return {
    mesh: g,
    lit: lit.mesh,
    show(time) {
      const now = heads.map(({ l }) => shows(l.node, l.group, time)),
        key = now.join('');
      if (key === was) return;
      was = key;
      heads.forEach(({ l, at, h }, i) => {
        lit.set(i, [...at, ...left(l.way)], h + 3.05 - 1.15 * now[i]);
        lit.paint(i, LIGHT[now[i]]);
      });
      lit.moved();
    },
  };
}

// ---- Behind the school

/** A playground, where today's map has a patch of 85 by 47 ft beside the school. The ball field next to it is in the design. What stands on it is only a drawing. */
export function playground() {
  const G = new THREE.Group(),
    mid = [339, 1060],
    solid = (shape, color, [x, y], h, turn = 0) => {
      const o = new THREE.Mesh(shape, color);
      o.position.set(x, h, -y);
      o.rotation.y = turn;
      o.castShadow = o.receiveShadow = true;
      G.add(o);
    };
  solid(box(85, 0.6, 47, 0, 0.3), paint(real() ? '#8f5b45' : '#d98a66'), mid, 0, 0.024);
  const near = (u, v) => [mid[0] + u, mid[1] + v],
    red = paint('#c8452f'),
    blue = paint('#2f5f9a'),
    gold = paint('#e0a12c'),
    steel = paint('#8e979d');
  // a tower with a roof and a slide
  for (const u of [-3, 3]) for (const v of [-3, 3]) solid(box(0.5, 11, 0.5, 0, 5.5), blue, near(-24 + u, 4 + v), 0.2);
  solid(box(7, 0.5, 7), gold, near(-24, 4), 5);
  solid(new THREE.ConeGeometry(5.6, 3.6, 4).rotateY(Math.PI / 4), red, near(-24, 4), 12.8);
  solid(box(12, 0.4, 2.6).rotateZ(-0.42), gold, near(-15.2, 4), 2.9);
  // swings
  for (const u of [-9, 9]) for (const v of [-3.4, 3.4]) solid(box(0.4, 9.6, 0.4, 0, 0).rotateX(v > 0 ? -0.36 : 0.36), steel, near(20 + u, v * 0.52 - 8), 4.7);
  solid(box(19, 0.45, 0.45), steel, near(20, -8), 9.2);
  for (const u of [-5.6, 0, 5.6]) {
    solid(box(1.9, 0.2, 0.9), blue, near(20 + u, -8), 2);
    for (const e of [-0.8, 0.8]) solid(box(0.09, 7.1, 0.09, 0, 3.5), steel, near(20 + u + e, -8), 2);
  }
  // a seesaw and a dome to climb
  solid(box(13, 0.45, 1).rotateZ(0.16), red, near(17, 13), 2);
  solid(box(0.8, 1.9, 0.8, 0, 0.95), steel, near(17, 13), 0.2);
  solid(new THREE.SphereGeometry(6, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), paint('#7d3f6d', { wireframe: true }), near(-2, -11), 0.6);
  return G;
}

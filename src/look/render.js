// The Render look: daylight on real materials. While the view moves it is drawn once for each picture, with the sun's
// shadows. When the view holds still, many pictures are laid over each other. Each has the sun from a slightly other point
// and one more part of the sky, with its own shadows. Together they make soft shadows, corners that darken because less of
// the sky reaches them, and smooth edges. Then it stops. Cars and people are drawn over that picture, hidden where something in
// it stands in front of them, so the town moves and the picture stays sharp.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { pcam, renderer, scene } from '../scene/renderer.js';
import { PALETTE } from './palette.js';
import { mirror, shared, skin } from './skins.js';
import { airAt, tamed } from './air.js';
import { dim, paintSpill, uFar } from './lamps.js';
import { develop } from './lens.js';
import { glow } from './night.js';
import { pass, VS } from './pass.js';
import { between, bright, H, late, light, read, spread, W } from './sky.js';
import { DAYS, goneAt, lateness, sunAt, sunShare, towardSun } from './sun.js';
import { alive, LAYER } from '../life/life.js';
import { over } from '../life/models.js';

// How it looks. None of these is a measurement.
const STILL = 144, // pictures laid over each other
  SHOWN = [10, 40], // the first of them to show, and the one from which only they show
  SUN_WIDE = 0.022, // how soft the edges of shadows are: half the width of the sun, in radians
  SUN_LESS = 0.42, // the sun against the sky
  FILL = 0.5, // sky that gets into shade after bouncing off other walls
  CALM = 0.5, // how much of the blue in the light of the sky is taken out
  ABOVE = 0.22, // how much of the haze is left when the board is seen from above
  EXPOSE = 1.2,
  REACH = { street: 800, dome: 600 }, // ft around the camera that shadows are worked out for, on the street
  CORNER = { street: 3.5, above: 12 }, // ft around a corner where it darkens a little more
  MOST = 4e6; // pixels

const group = new THREE.Group(),
  sun = new THREE.DirectionalLight(0xffffff, 1),
  dome = new THREE.DirectionalLight(0xffffff, 0),
  fill = new THREE.HemisphereLight(0xffffff, 0x888888, 1),
  color = (c) => new THREE.Color(c).convertSRGBToLinear(),
  // eyes get used to the blue of shade, so some of it is taken out
  calm = (c) => c.map((v, i) => (v + (bright(c) - v) * CALM) * air.shade[i]),
  low = (c) => c.map((v, i) => v * air.sun[i]);

let sky, // the light at this time of day
  air, // and how it shows: see air.js
  lift = 1, // see lifted()
  fresh = false, // whether it is the light for the time that is set now
  rough = 0, // a timer, while the light is a rough one because the time moves
  lit = 0, // when it was worked out last
  sunDir = [0, 1, 0],
  ready = false,
  on = false,
  bits, // { view, now, sum: [a, b] }, the pictures being worked on
  count = 0,
  last = '',
  version = 0,
  exposure = 1;

// ---- Passes over the whole picture

/** Lays one more picture over the ones before. Close to corners it is a little darker, by the depth around each point. */
const add = pass(
  { tNow: { value: null }, tSum: { value: null }, tDepth: { value: null }, P: { value: new THREE.Matrix4() }, Pi: { value: new THREE.Matrix4() }, one: { value: new THREE.Vector2() }, n: { value: 1 }, seed: { value: 0 }, reach: { value: 4 } },
  `
  uniform sampler2D tNow, tSum, tDepth;
  uniform mat4 P, Pi;
  uniform vec2 one;
  uniform float n, seed, reach;
  varying vec2 vUv;
  vec3 at(vec2 uv) { vec4 p = Pi * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
  float rnd(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
  void main() {
    vec3 c = min(texture2D(tNow, vUv).rgb, vec3(24.0));
    if (texture2D(tDepth, vUv).r < 1.0) {
      vec3 p = at(vUv), l = at(vUv - vec2(one.x, 0.0)), r = at(vUv + vec2(one.x, 0.0)), d = at(vUv - vec2(0.0, one.y)), u = at(vUv + vec2(0.0, one.y));
      vec3 dx = abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p, dy = abs(d.z - p.z) < abs(u.z - p.z) ? p - d : u - p;
      vec3 N = normalize(cross(dx, dy));
      float bias = 0.02 * reach + 0.6 * length(dx), hid = 0.0;
      for (int i = 0; i < 6; i++) {
        vec3 k = vec3(vUv * 913.0, seed + float(i) * 7.31);
        float z = rnd(k) * 2.0 - 1.0, a = rnd(k + 3.1) * 6.2832, s = sqrt(1.0 - z * z), far = rnd(k + 5.7);
        vec3 q = p + normalize(N * 1.02 + vec3(s * cos(a), s * sin(a), z)) * reach * far * far + N * bias;
        vec4 o = P * vec4(q, 1.0);
        float over = at(o.xy / o.w * 0.5 + 0.5).z - q.z;
        hid += step(0.0, over) * (1.0 - smoothstep(reach * 0.6, reach * 1.6, over));
      }
      c *= 1.0 - 0.55 * hid / 6.0;
    }
    // how much of it is not open sky goes along
    gl_FragColor = mix(texture2D(tSum, vUv), vec4(c, texture2D(tNow, vUv).a), 1.0 / n);
  }`,
);

// ---- The sky, and the land out to the horizon

let backdrop, beyond;
function build() {
  const u = { uSky: shared.uSky, back: { value: new THREE.Matrix4() }, sunDir: { value: new THREE.Vector3() }, sunCol: { value: new THREE.Color() }, upCol: { value: new THREE.Color() }, cloudCol: { value: new THREE.Color() }, plain: { value: 0 } };
  backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: u,
      depthTest: false,
      depthWrite: false,
      vertexShader: VS,
      fragmentShader: `
      uniform sampler2D uSky;
      uniform mat4 back;
      uniform vec3 sunDir, sunCol, upCol, cloudCol;
      uniform float plain;
      varying vec2 vUv;
      float hash(vec2 p) { p = fract(mod(p, 289.0) * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 5.3; a *= 0.5; } return s; }
      vec3 at(vec3 d) { return texture2D(uSky, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5)).rgb; }
      void main() {
        // a view without a horizon gets an even backdrop, like a model on a table
        if (plain > 0.5) { gl_FragColor = vec4(mix(upCol, vec3(dot(upCol, vec3(0.3333))), 0.55) * mix(0.75, 1.25, vUv.y), 1.0); return; }
        vec4 a = back * vec4(vUv * 2.0 - 1.0, -1.0, 1.0), b = back * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
        vec3 d = normalize(b.xyz / b.w - a.xyz / a.w);
        vec3 c = at(vec3(d.x, max(d.y, 0.012), d.z));
        if (d.y > 0.0) {
          vec2 p = d.xz / (d.y + 0.16) * 1.15 + 3.0;
          float puff = smoothstep(0.5, 0.78, fbm(p)), thin = smoothstep(0.42, 0.9, fbm(p * vec2(0.5, 1.7) + 20.0)) * 0.35;
          float lit = clamp(0.5 + 1.8 * (fbm(p) - fbm(p + normalize(sunDir.xz + 1e-4) * 0.16)), 0.0, 1.0);
          vec3 cloud = cloudCol + sunCol * (0.06 + 0.17 * lit);
          c = mix(c, cloud, max(puff * 0.85, thin) * smoothstep(0.015, 0.22, d.y));
          // the sun, and the bright air around it
          float off = 1.0 - dot(d, sunDir);
          c += sunCol * (12.0 * smoothstep(0.00008, 0.00001, off) + 0.9 * exp(-900.0 * off) + 0.22 * exp(-110.0 * off)) * (1.0 - puff);
        }
        // the open sky has no cover, which is how the light of the sun finds it. See lens.js
        gl_FragColor = vec4(c, 0.0);
      }`,
    }),
  );
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -1000;
  // flat land to the horizon, and the trees of the next towns around it
  beyond = new THREE.Group();
  const land = new THREE.Mesh(new THREE.CircleGeometry(24000, 64).rotateX(-Math.PI / 2), skin('far'));
  land.position.y = -1.5;
  const ring = [],
    R = app.half * 1.42,
    P = [],
    N = [],
    U = [],
    I = [];
  for (let i = 0; i <= 900; i++) {
    const a = (i / 900) * 2 * Math.PI,
      h = 26 + 16 * Math.sin(i * 0.71) * Math.sin(i * 0.133) + 9 * Math.sin(i * 2.3) + 6 * Math.sin(i * 5.1);
    ring.push(h);
    const r = R + 90 * Math.sin(i * 0.37);
    P.push(Math.cos(a) * r, -2, Math.sin(a) * r, Math.cos(a) * (r + 30), ring[i], Math.sin(a) * (r + 30));
    N.push(-Math.cos(a), 0.5, -Math.sin(a), -Math.cos(a), 0.9, -Math.sin(a));
    U.push(0, 0, 0, 1);
    if (i) I.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i, 2 * i + 1, 2 * i - 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  beyond.add(land, new THREE.Mesh(g, skin('far', { side: THREE.DoubleSide })));
  for (const l of [sun, dome, fill]) l.layers.enable(LAYER);
  for (const [l, size] of [[sun, 4096], [dome, 2048]]) {
    l.castShadow = true;
    l.shadow.mapSize.set(size, size);
    l.shadow.bias = -0.0002;
    group.add(l, l.target);
  }
  group.add(fill, backdrop, beyond);
  scene.add(group);
  const { a } = app.design.turn;
  shared.uTurn.value.set(Math.cos(a), Math.sin(a));
  shared.uRoof.value.copy(color(PALETTE.flatRoof));
  shared.uFrame.value.copy(color(PALETTE.frame));
  shared.uGlass.value.copy(color(PALETTE.glass));
  shared.uBlind.value.copy(color(PALETTE.blind));
  shared.uDoor.value.copy(color(PALETTE.door));
  shared.uHandle.value.copy(color(PALETTE.handle));
  ready = true;
}

/** What a window mirrors: the sky, with the rough shape of the buildings and trees across the street in front of it. */
function street({ sky: s, up, ground }) {
  const out = new Float32Array(s);
  for (let i = 0; i < W; i++) {
    const a = (i / W) * 2 * Math.PI,
      top = H * (0.5 + 0.075 + 0.03 * Math.sign(Math.sin(a * 9)) + 0.018 * Math.sign(Math.sin(a * 23 + 1))),
      tone = 0.42 + 0.16 * Math.sin(a * 31) * Math.sin(a * 13);
    for (let j = H / 2 - 2; j < top; j++) for (let k = 0; k < 3; k++) out[(j * W + i) * 4 + k] = tone * up[k] + 0.22 * ground[k];
  }
  return out;
}

/** At night flat ground gets more light than the sky alone would give it, or the streets were black. How many times as much. */
function lifted({ sky: s, up }) {
  let sum = 0,
    all = 0;
  for (let j = H / 2; j < H; j++) {
    const el = ((j + 0.5) / H - 0.5) * Math.PI,
      w = Math.cos(el) * Math.sin(el);
    for (let i = 0; i < W; i += 4) {
      const o = (j * W + i) * 4;
      sum += w * bright([s[o], s[o + 1], s[o + 2]]);
      all += w;
    }
  }
  return bright(up) / (sum / all);
}

const SOON = 250; // ms. When the time changes again within this, it moves
/**
 * Works out the light for the day and the time that are set. While the look is off, that waits until it is on. While the time
 * moves it is a rough one, which is quick. A moment after it stops comes the exact one.
 */
export function setLight() {
  fresh = false;
  clearTimeout(rough);
  rough = 0;
  if (!ready || !on) return;
  fresh = true;
  const now = performance.now(),
    moves = now - lit < SOON;
  lit = now;
  if (moves) rough = setTimeout(exact, SOON);
  const s = sunAt(app.S.day, app.S.hour),
    n = goneAt(s.up),
    land = color(PALETTE.bounce).toArray();
  sunDir = towardSun({ from: s.from, up: Math.max(s.up, 0.5) });
  // it is as bright as eyes that got used to the last of the day see it, so the night is dark
  const day = light(sunDir, land, moves ? 4 : 1);
  air = airAt(s.up);
  exposure = (EXPOSE * air.expose) / (bright(day.sun) * SUN_LESS * Math.max(sunDir[1], 0.32) + bright(day.up));
  sky = n ? between(day, late(land, 1 / exposure, sunDir, lateness(s.up)), n, sunShare(s.up)) : between(day, day, 0, sunShare(s.up));
  lift = lifted(sky);
  glow.value = n / exposure;
  const table = (data) => new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType, THREE.EquirectangularReflectionMapping, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping);
  const map = table(tamed(sky.sky, exposure, air));
  // smooth between the directions where the card can do that for such numbers
  map.magFilter = map.minFilter = renderer.extensions.has('OES_texture_float_linear') ? THREE.LinearFilter : THREE.NearestFilter;
  shared.uSky.value?.dispose();
  shared.uSky.value = map;
  if (!moves) {
    const maker = new THREE.PMREMGenerator(renderer),
      seen = table(street(sky)),
      mirrored = maker.fromEquirectangular(seen);
    maker.dispose();
    seen.dispose();
    app.mirrored?.dispose();
    app.mirrored = mirrored;
    mirror(mirrored.texture);
  }
  const u = backdrop.material.uniforms;
  u.sunDir.value.set(...sunDir);
  u.sunCol.value.setRGB(...low(sky.sun));
  u.upCol.value.setRGB(...sky.up);
  u.cloudCol.value.setRGB(...sky.cloud);
  // without a sun there are no shadows of it to work out
  sun.shadow.autoUpdate = bright(sky.sun) > 0;
  dim();
  sun.color.setRGB(...low(sky.sun).map((v) => v * SUN_LESS));
  shared.uLeaf.value = air.leaf;
  touch();
}
function exact() {
  lit = 0;
  setLight();
}
export const lightNow = () => ({ ...sunAt(app.S.day, app.S.hour), day: DAYS[app.S.day].name });

// ---- One picture after another

/** Something in the scene changed, so the next picture starts over. */
export function touch() {
  version++;
}

const size = new THREE.Vector2();
function targets() {
  renderer.getDrawingBufferSize(size);
  const k = Math.min(1, Math.sqrt(MOST / (size.x * size.y))),
    [w, h] = [Math.round(size.x * k), Math.round(size.y * k)];
  if (bits && bits.w === w && bits.h === h) return;
  if (bits) for (const t of [bits.view, bits.now, bits.life, ...bits.sum]) t.dispose();
  const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType, format: THREE.RGBAFormat },
    fine = renderer.extensions.has('EXT_color_buffer_float') && renderer.extensions.has('OES_texture_float_linear') ? THREE.FloatType : THREE.HalfFloatType,
    view = new THREE.WebGLMultisampleRenderTarget(w, h, o),
    now = new THREE.WebGLRenderTarget(w, h, o);
  now.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
  bits = { w, h, view, now, life: new THREE.WebGLMultisampleRenderTarget(w, h, o), sum: [0, 1].map(() => new THREE.WebGLRenderTarget(w, h, { ...o, type: fine, depthBuffer: false })) };
}

/** Points a lamp at a place from a direction, with its shadows worked out for so many ft around there. */
function aim(l, dir, at, r) {
  const c = l.shadow.camera,
    far = 6000;
  l.target.position.copy(at);
  l.position.set(...dir).multiplyScalar(far / 2).add(at);
  l.shadow.normalBias = ((2 * r) / l.shadow.mapSize.x) * 1.1;
  if (c.right !== r) {
    Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 10, far });
    c.updateProjectionMatrix();
  }
  l.updateMatrixWorld();
  l.target.updateMatrixWorld();
}

const center = new THREE.Vector3();
/** Where the view is, and how many ft around there are in it. */
function around() {
  if (app.street) {
    center.copy(app.cam.position).setY(0);
    return [REACH.street, REACH.dome];
  }
  center.copy(app.ctl.target).setY(0);
  const cam = app.cam,
    high = cam === pcam ? cam.position.distanceTo(app.ctl.target) * Math.tan((pcam.fov * Math.PI) / 360) : cam.top / cam.zoom,
    tilt = Math.max(0.35, cam.getWorldDirection(new THREE.Vector3()).y * -1),
    r = Math.min(app.half * 1.45, Math.max(300, Math.hypot(high * cam_aspect(), high / tilt)));
  return [r, r];
}
const cam_aspect = () => app.VW / app.VH;

function prepare() {
  const cam = app.cam,
    far = cam === pcam;
  cam.updateMatrixWorld();
  backdrop.material.uniforms.back.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse);
  backdrop.material.uniforms.plain.value = far ? 0 : 1;
  beyond.visible = far;
  uFar.value = shared.uHaze.value = far ? air.haze * (app.street ? 1 : ABOVE) : 0;
  paintSpill();
}

const ahead_ = new THREE.Vector4();
/** Where the sun is on the picture, 0 to 1, and the color of its light, or nothing when none of it streams this way. */
function sunAhead() {
  const cam = app.cam,
    share = sunShare(sunAt(app.S.day, app.S.hour).up);
  if (cam !== pcam || !(share * air.rays > 0)) return null;
  const p = ahead_.set(...sunDir, 0).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);
  if (p.w < 0.05) return null;
  const [x, y] = [p.x / p.w, p.y / p.w],
    k = share * (1 - Math.max(0, Math.min(1, Math.max(Math.abs(x), Math.abs(y)) - 1))),
    c = low(sky.sun),
    most = Math.max(...c);
  return k > 0 ? { at: [x * 0.5 + 0.5, y * 0.5 + 0.5], light: c.map((v) => (v / most) * k) } : null;
}
/** Puts the light of a picture on the screen. part: how much of the ones laid over each other, against the one from when it moved. */
const onScreen = (part, sum, moves = false, same = false) => develop({ view: bits.view.texture, sum: sum.texture, life: moves ? bits.life.texture : null, part, w: bits.w, h: bits.h, exposure, air, sun: sunAhead(), same });

/** One picture with the whole sky at once. life: with what moves in it, or without. */
let whole = '';
function quick(life = true) {
  const key = `${version} ${renderer.shadowMap.needsUpdate}`;
  fill.color.setRGB(...calm(sky.up));
  fill.groundColor.setRGB(...sky.ground.map((v) => v * 0.9));
  dome.color.setRGB(0, 0, 0);
  // the shadows over the whole board are good for as long as nothing on it changes
  if (count || key !== whole) {
    aim(sun, sunDir, center.set(0, 0, 0), app.half * 1.45);
    renderer.shadowMap.needsUpdate = true;
    whole = `${version} false`;
  }
  prepare();
  if (life) app.cam.layers.enable(LAYER);
  else app.cam.layers.disable(LAYER);
  over.uMask.value = 0;
  renderer.setRenderTarget(bits.view);
  renderer.render(scene, app.cam);
}
/** The view as it moves. */
function moving() {
  quick();
  onScreen(0, bits.sum[0]);
  count = 0;
}

/** One more picture over the ones before, with another part of the sky. */
function still(n) {
  const cam = app.cam,
    v = cam.view,
    [ox, oy] = [v.offsetX, v.offsetY],
    [r, rd] = around(),
    a = n * 2.39996,
    wide = Math.sqrt((n + 0.5) / STILL) * SUN_WIDE,
    s = new THREE.Vector3(...sunDir),
    e = new THREE.Vector3(0, 1, 0).cross(s).normalize(),
    f = s.clone().cross(e);
  s.addScaledVector(e, Math.cos(a) * wide).addScaledVector(f, Math.sin(a) * wide).normalize();
  aim(sun, s.toArray(), center, r);
  const d = spread(n),
    c = read(sky.sky, d);
  aim(dome, d, center, rd);
  dome.color.setRGB(...calm(c).map((x) => 2 * lift * x * (1 - 0.7 * FILL)));
  fill.color.setRGB(...calm(sky.up).map((x) => x * FILL));
  fill.groundColor.setRGB(...sky.ground.map((x) => x * 0.9));
  renderer.shadowMap.needsUpdate = true;
  // a little to the side each time, less than a pixel, so edges come out smooth
  const k = app.VW / bits.w;
  v.offsetX = ox + (((n * 0.7548776662) % 1) - 0.5) * k;
  v.offsetY = oy + (((n * 0.5698402909) % 1) - 0.5) * k;
  cam.updateProjectionMatrix();
  prepare();
  // what moves is laid over the picture later. What holds still belongs in it
  if (alive()) cam.layers.disable(LAYER);
  else cam.layers.enable(LAYER);
  over.uMask.value = 0;
  renderer.setRenderTarget(bits.now);
  renderer.render(scene, cam);
  const u = add.u;
  u.tNow.value = bits.now.texture;
  u.tDepth.value = bits.now.depthTexture;
  u.tSum.value = bits.sum[1].texture;
  u.P.value.copy(cam.projectionMatrix);
  u.Pi.value.copy(cam.projectionMatrixInverse);
  u.one.value.set(1 / bits.w, 1 / bits.h);
  u.n.value = n + 1;
  u.seed.value = n * 1.618;
  u.reach.value = app.street ? CORNER.street : CORNER.above;
  add.draw(bits.sum[0]);
  bits.sum.reverse();
  v.offsetX = ox;
  v.offsetY = oy;
  cam.updateProjectionMatrix();
  count = n + 1;
}
/** Draws what moves on its own, where nothing in the still picture stands in front of it. */
function lively() {
  const cam = app.cam;
  dome.color.setRGB(0, 0, 0);
  fill.color.setRGB(...calm(sky.up));
  fill.groundColor.setRGB(...sky.ground.map((v) => v * 0.9));
  over.uMask.value = 1;
  over.tStill.value = bits.now.depthTexture;
  over.uOne.value.set(1 / bits.w, 1 / bits.h);
  cam.layers.set(LAYER);
  renderer.shadowMap.needsUpdate = false;
  renderer.setRenderTarget(bits.life);
  renderer.render(scene, cam);
  cam.layers.set(0);
  over.uMask.value = 0;
  over.tStill.value = null; // the next still picture is drawn to it, and nothing can be drawn that reads it then
}
/** Puts the pictures laid over each other on the screen. part: how much of them, against the one from when it moved. */
function result(part = 1, same = false) {
  const moves = alive();
  if (moves) lively();
  onScreen(part, bits.sum[1], moves, same);
}

/** The picture of a moving view again, without starting over. */
function ahead() {
  const n = count,
    was = renderer.shadowMap.needsUpdate;
  moving();
  count = n;
  renderer.shadowMap.needsUpdate = was;
}
/** What the picture depends on. While this is the same, nothing moved. */
function sign() {
  const c = app.cam;
  let s = `${version} ${app.VW} ${app.VH} ${c.matrixWorld.elements.map((v) => v.toFixed(4)).join()} ${c.zoom} ${c.fov} ${c.view?.offsetX}`;
  for (const o of scene.children) if (o !== group && o.name !== 'life') s += ` ${o.id}${o.visible ? '' : 'h'}${o.position.x},${o.position.y},${o.position.z}`;
  return s;
}

/** Draws the next picture. The loop calls this in place of a plain one while the look is on. */
export function draw() {
  targets();
  app.cam.updateMatrixWorld();
  const now = sign(),
    changed = renderer.shadowMap.needsUpdate;
  if (changed) version++;
  if (now !== last || changed) {
    last = changed ? '' : now;
    moving();
    return;
  }
  const full = () => Math.min(1, (count - SHOWN[0]) / (SHOWN[1] - SHOWN[0]));
  if (count >= STILL) return alive() ? result() : undefined;
  // from the next one on, the finished picture comes through the quick one. A car in that would stay behind as a faint copy
  if (count === SHOWN[0] - 1 && alive()) quick(false);
  still(count);
  // by day nothing that moves glows, and the shadows of the sun already take their time
  if (count >= SHOWN[0]) result(full(), bright(sky.sun) > 0 && count < STILL && !SHOWN.includes(count));
  // the first few pictures are not shown yet, so the town goes on in the one from when the view moved
  else if (alive()) ahead();
}

/** The finished picture, for an export. It is on the screen's canvas when this is done. */
export async function finish(n = STILL, step = () => {}) {
  if (rough) exact();
  targets();
  moving();
  for (let i = 0; i < n; i++) {
    still(i);
    // let the page breathe
    if (i % 12 === 11) {
      step(i / n);
      await new Promise((r) => setTimeout(r));
    }
  }
  return () => result();
}
export const progress = () => (count >= STILL ? 1 : count / STILL);

/** Turns the look on or off. The scene has to be drawn again after this, with its other materials. */
export function setLook(v) {
  if (v === on) return false;
  on = app.look = v;
  if (v && !ready) build();
  group.visible = v;
  for (const o of app.plainScene) o.visible = !v;
  renderer.setRenderTarget(null); // back to the screen, whatever was being worked on
  if (v && !fresh) setLight();
  renderer.shadowMap.needsUpdate = true;
  last = '';
  whole = '';
  return true;
}

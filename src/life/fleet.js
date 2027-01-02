// Draws the cars on the street and in the Render look. The bodies are in carbodies.js. The windows, lamps, doors and wheels are
// painted on them here by the graphics card. Paint and glass mirror the sky, and at night the street lamps and the shops.
// Cars that are close have round bodies, those that are far have few faces. The map from above has simpler cars, see models.js.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { lamplit } from '../look/lamplit.js';
import { glow } from '../look/night.js';
import { PER } from '../look/lampcells.js';
import { mirrors } from '../look/skins.js';
import { BODIES, bodyFor, carBody, LEVEL, paintFor } from './carbodies.js';
import { BUS, over } from './models.js';

/** All of it is a look. near: ft from the eye up to which a body is round, and up to which one that is parked is not the plainest. */
export const FLEET = {
  near: 85,
  far: 260,
  coat: 0.045, // how much of the sky the clear coat mirrors when one looks straight at it. At a slant it is more
  glass: 0.1, // the same for the windows
  lamp: 30, // how bright a street lamp is in the paint
  shop: 3.4, // and a lit shop
  night: 2.2, // how much stronger the night sky is in it, as a dark car would be gone without
  shade: 0.86, // how dark it is right under a car
};
const NAMES = Object.keys(BODIES),
  LIVERY = { bus: BUS.paint[1] },
  inGl = (hex) => `vec3(${new THREE.Color(hex).convertSRGBToLinear().toArray().map((v) => v.toFixed(4)).join()})`, // prettier-ignore
  FLAKE = { '#b4b8bb': 1, '#5d6267': 0.9, '#1f3350': 0.6, '#5e1519': 0.5 }; // paint with metal in it

const VERTEX = `
attribute float part;
attribute vec3 mark;
attribute vec3 paint;
attribute vec3 go; // how far its wheels are turned, its lights, and how much metal is in its paint
varying vec3 vCar;
varying vec3 vMark;
varying vec3 vPaint;
varying vec2 vGo;
varying float vPart;`;
const FRAGMENT = `
uniform float uMask;
uniform sampler2D tStill;
uniform vec2 uOne;
uniform float uGlow;
uniform vec4 uGlassAt; // from the top to the bottom of the windshield, and of the rear window
uniform vec4 uSide; // the windows along the side, and the pillars between them
uniform vec3 uDoors;
uniform vec4 uFront; // the lamps
uniform vec4 uBack;
uniform vec4 uBody; // half its length, its sill, its kind, and how much dark plastic it has
uniform vec4 uWheels; // the two axles, how big a wheel is and its arch
uniform vec2 uGrille;
varying vec3 vCar;
varying vec3 vMark;
varying vec3 vPaint;
varying vec2 vGo;
varying float vPart;
/** 1 where d is over 0, with a soft edge of a pixel. */
float over0(float d) { return clamp(d / max(fwidth(d), 1e-4) + 0.5, 0.0, 1.0); }
float within(float v, float a, float b) { return over0(v - a) * over0(b - v); }
/** A thin line, w ft to each side. It fades where it is thinner than a pixel. */
float line(float d, float w) { float f = max(fwidth(d), 1e-4); return clamp((w - abs(d)) / f + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / f); }
struct Skin { vec3 color; float rough; float metal; float coat; float glass; vec3 light; };
void put(inout Skin s, float k, vec3 color, float rough, float coat) {
  s.color = mix(s.color, color, k);
  s.rough = mix(s.rough, rough, k);
  s.metal *= 1.0 - k;
  s.coat = mix(s.coat, coat, k);
  s.light *= 1.0 - k;
}
const vec3 ORANGE = ${inGl(BUS.paint[0])}, BLUE = ${inGl(BUS.paint[2])};
const vec3 BLACK = vec3(0.012), PANE = vec3(0.008, 0.011, 0.013);
void body(inout Skin s) {
  float x = vCar.x, y = vCar.y, z = abs(vCar.z), run = vMark.x, F = uBody.x, bus = float(uBody.z > 1.5 && uBody.z < 2.5);
  float under = uBody.y;
  // dark plastic along the bottom and around the wheels
  float wheel = min(length(vec2(x - uWheels.x, y - uWheels.z)), length(vec2(x - uWheels.y, y - uWheels.z)));
  put(s, max(over0(under + 0.13 + 0.3 * uBody.w - y), uBody.w * over0(uWheels.w + 0.26 - wheel)), vec3(0.03), 0.8, 0.1);
  if (bus > 0.5) {
    // a bus: white below and orange above and around the windows, with stripes that lean to the front
    float pane = line(mod(x + 1.3, 5.2) - 2.6, 2.5), high = over0(y - 7.6);
    put(s, over0(y - 3.45), ORANGE, 0.34, 1.0);
    float along_ = x - 0.2 * (min(y, 10.1) - 9.0) + 1.1 * (1.0 - high), stripe = 0.0, gap_ = 0.0;
    ${BUS.stripes.map(([at, wide, tone]) => `${tone === 2 ? 'stripe' : 'gap_'} = max(${tone === 2 ? 'stripe' : 'gap_'}, within(along_, ${at.toFixed(1)}, ${(at + wide).toFixed(1)}));`).join(' ')}
    float striped = max(high, within(y, 2.75, 4.1));
    put(s, gap_ * striped, vPaint, 0.34, 1.0);
    put(s, stripe * striped, BLUE, 0.34, 1.0);
    // the dark bumper, and the two doors on the right side
    put(s, over0(x - F + 0.7) * over0(1.95 - y), vec3(0.02), 0.7, 0.2);
    float band = within(y, 4.0, 8.35) * within(x, uSide.x, uSide.y);
    put(s, band, BLACK, 0.2, 1.0);
    float door = float(vCar.z > 0.0) * max(within(x, uDoors.y, uDoors.x), within(x, uDoors.z - 1.9, uDoors.z + 1.9));
    put(s, door * within(y, 1.35, 8.5), vec3(0.02), 0.4, 0.6);
    float open = door * within(y, 1.6, 8.3) * line(mod(x - uDoors.y, 1.55) - 0.775, 0.68);
    float window = max(band * pane * (1.0 - door) * within(y, 4.15, 8.2), open);
    float ahead = over0(x - F + 0.45) * within(y, 3.7, 8.45), behind = over0(-x - F + 0.5) * within(y, 5.6, 8.3) * over0(3.1 - z);
    window = max(window, max(ahead, behind));
    put(s, window, PANE, 0.05, 1.0);
    s.glass = window;
    // its lights are on inside at night
    s.light += vec3(1.0, 0.9, 0.72) * uGlow * 0.42 * window * smoothstep(3.6, 7.6, y);
    float sign = over0(x - F + 0.3) * within(y, 8.75, 9.45) * over0(2.6 - z);
    put(s, sign, BLACK, 0.4, 0.6);
    // letters one can not read, as it goes nowhere in particular
    float dots = step(0.5, fract(vCar.z * 1.9)) * step(0.3, fract(vCar.z * 0.71 + 0.2)) * within(y, 8.95, 9.25) * over0(1.9 - z);
    s.light += sign * dots * vec3(1.0, 0.45, 0.06) * max(0.55, 0.9 * uGlow);
  } else {
    float side = within(run, 1.0, 1.9) * within(x, uSide.x - 0.16, uSide.y + 0.12);
    put(s, side, BLACK, 0.25, 1.0);
    float pane = within(run, 1.055, 1.83) * within(x, uSide.x, uSide.y) * (1.0 - line(x - uSide.z, 0.14)) * (1.0 - line(x - uSide.w, 0.12));
    float ahead = within(x, uGlassAt.x, uGlassAt.y) * over0(run - 2.1), behind = within(x, uGlassAt.w, uGlassAt.z) * over0(run - 2.12);
    float window = max(pane, max(ahead, behind));
    put(s, window, PANE, 0.05, 1.0);
    s.glass = window;
    // the bed of a pickup has a cover
    if (uBody.z > 2.5) put(s, over0(uGlassAt.w - 0.25 - x) * over0(run - 1.62) * over0(x + F - 0.35), vec3(0.018), 0.75, 0.15);
    // the gaps of the doors, the hood and the trunk
    float gap = over0(1.0 - run) * over0(y - under - 0.42);
    float gaps = max(max(line(x - uDoors.x, 0.022), line(x - uDoors.y, 0.022)), line(x - uDoors.z, 0.022)) * gap;
    gaps = max(gaps, line(y - under - 0.42, 0.02) * within(x, uDoors.z, uDoors.x) * float(run < 1.0));
    gaps = max(gaps, line(run - 1.36, 0.016) * over0(x - uGlassAt.y - 0.05) * over0(F - 0.5 - x));
    gaps = max(gaps, line(run - 1.36, 0.016) * over0(uGlassAt.w - 0.05 - x) * over0(x + F - 0.6) * float(uGlassAt.w > -F + 1.2 && uBody.z < 0.5));
    put(s, gaps * 0.85, vec3(0.004), 0.9, 0.0);
    // handles
    float handle = line(run - 0.86, 0.022) * max(within(x, uDoors.y + 0.28, uDoors.y + 0.82), within(x, uDoors.z + 0.28, uDoors.z + 0.82));
    s.color *= 1.0 - 0.45 * handle;
  }
  // the face of the car: a dark opening between its lamps and one under it
  float nose = over0(x - F + 1.1), tail = over0(-x - F + 1.1);
  float slats = 0.5 + 0.5 * cos(y * 46.0) * (1.0 - smoothstep(0.02, 0.09, fwidth(y)));
  put(s, nose * within(y, uGrille.x, uGrille.y) * over0(uFront.z - 0.1 - z), vec3(0.006 + 0.03 * slats), 0.6, 0.08);
  if (uBody.z < 1.5) put(s, nose * within(y, under + 0.2, uGrille.x - 0.24) * over0(uFront.z + 0.35 - z), vec3(0.008), 0.8, 0.05);
  // number plates without a number
  float low = mix(uBack.x - 0.72, under + 0.5, float(uBody.z > 0.5));
  put(s, tail * within(y, low, low + 0.42) * over0(0.5 - z), vec3(0.62, 0.6, 0.5), 0.5, 0.5);
  // the lamps
  float front = over0(x - F + uFront.w) * within(y, uFront.x, uFront.y) * over0(z - uFront.z), back = over0(-x - F + uBack.w) * within(y, uBack.x, uBack.y) * over0(z - uBack.z);
  float up = (y - uFront.x) / (uFront.y - uFront.x), in_ = clamp((z - uFront.z) / 1.3, 0.0, 1.0);
  float strip = smoothstep(0.66, 0.78, up), bulb = max(strip, (1.0 - smoothstep(0.06, 0.14, min(abs(in_ - 0.26), abs(in_ - 0.58)))) * smoothstep(0.08, 0.16, up) * (1.0 - smoothstep(0.48, 0.56, up)));
  float on = float(vGo.y > -0.5), brake = max(vGo.y, 0.0); // parked ones have no lights on
  put(s, front, mix(vec3(0.03, 0.033, 0.037), vec3(0.8), bulb), 0.12, 1.0);
  s.light += front * on * vec3(1.0, 0.95, 0.86) * (0.35 * strip + uGlow * (0.25 + 1.2 * bulb));
  float rib = 0.75 + 0.25 * cos((y - uBack.x) * 30.0) * (1.0 - smoothstep(0.03, 0.12, fwidth(y)));
  put(s, back, vec3(0.34, 0.008, 0.01) * rib, 0.12, 1.0);
  s.light += back * on * vec3(1.0, 0.045, 0.02) * rib * (0.04 + 0.5 * uGlow + brake * (0.55 + 0.25 * uGlow));
  // less light gets to the lower part of the sides
  s.color *= mix(0.62, 1.0, smoothstep(under, under + 1.3, y));
}
void wheels(inout Skin s) {
  if (vPart < 2.5 || dot(vMark.xy, vMark.xy) > 0.53) { s = Skin(vec3(0.016), 0.86, 0.0, 0.12, 0.0, vec3(0.0)); return; }
  float r = length(vMark.xy), a = atan(vMark.y, vMark.x), n = uBody.z < 0.5 ? 5.0 : 8.0;
  float spoke = abs(fract(a * n / 6.2831853) - 0.5) * 6.2831853 / n * r, soft = max(length(fwidth(vMark.xy)), 1e-4);
  float metal = max(1.0 - smoothstep(0.075 - soft, 0.075 + soft, spoke), max(1.0 - smoothstep(0.17, 0.17 + soft, r), smoothstep(0.6 - soft, 0.6, r)));
  // from far away, or when it turns fast, the spokes are one gray
  metal = mix(metal, 0.5, smoothstep(0.06, 0.2, soft));
  s = Skin(mix(vec3(0.008), vec3(0.36, 0.37, 0.38), metal), 0.34, 0.55 * metal, 0.5 * metal, 0.0, vec3(0.0));
}
/** What paint and glass mirror at night: the street lamps, and the shops along the way r goes. */
vec3 lampShine(vec3 p, vec3 r) {
  vec2 q = onBoard(p.xz);
  if (min(q.x, q.y) <= 0.0 || max(q.x, q.y) >= 1.0) return vec3(0.0);
  vec2 cell = floor(q * uCells);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${PER}; i++) {
    vec4 l = texture2D(uLamps, vec2((cell.x * ${PER}.0 + float(i) + 0.5) / (uCells.x * ${PER}.0), (cell.y + 0.5) / uCells.y));
    if (l.w < -0.5) break;
    if (p.y < l.z - 2.5) continue;
    vec4 K = l.w < 0.5 ? uKind[0] : l.w < 1.5 ? uKind[1] : uKind[2];
    vec3 to = vec3(l.x, l.z + K.x, l.y) - p;
    float d = length(to), off = length(to.xz) / (K.y * 1.6), wide = 1.1 / d + 0.045;
    vec3 e = r - to / d;
    sum += (l.w < 0.5 ? uTint[0] : l.w < 1.5 ? uTint[1] : uTint[2]) * K.z * exp(-dot(e, e) / (wide * wide)) * max(0.0, 1.0 - off * off) * ${FLEET.lamp.toFixed(1)};
  }
  for (float t = 9.0; t < 80.0; t *= 1.6) { // as far as the other side of Merrick Ave
    vec3 at = p + r * t;
    float h = (at.y - 6.0) / 5.5;
    sum += texture2D(uSpill, onBoard(at.xz)).rgb * exp(-h * h) * ${(FLEET.shop / 2).toFixed(2)};
  }
  return sum * uLampGlow;
}`;

/** The material of one body. All of them share one program. */
function material(name) {
  const b = BODIES[name],
    m = new THREE.MeshStandardMaterial({ roughness: 0.4 }),
    four = (...v) => ({ value: new THREE.Vector4(...v) });
  m.customProgramCacheKey = () => 'merrick fleet';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, over, {
      uGlow: glow,
      uGlassAt: four(...b.glass.front, ...b.glass.back),
      uSide: four(...b.side, ...b.pillars),
      uDoors: { value: new THREE.Vector3(...b.doors) },
      uFront: four(...b.front),
      uBack: four(...b.back),
      uBody: four(b.long / 2, b.sill, b.type, b.clad || 0),
      uWheels: four(...b.axles, b.r, b.arch),
      uGrille: { value: new THREE.Vector2(...b.grille) },
    });
    s.vertexShader = `${VERTEX}\n${s.vertexShader}`.replace(
      '#include <begin_vertex>',
      `vec3 transformed = position;
      vCar = position;
      vPart = part;
      vPaint = paint;
      vGo = vec2(go.z, go.y);
      vMark = mark;
      if (part > 1.5 && part < 3.5) {
        float c = cos(go.x), k = -sin(go.x);
        vMark.xy = vec2(mark.x * c - mark.y * k, mark.x * k + mark.y * c);
      }`,
    );
    lamplit(s);
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', `${FRAGMENT}\nvoid main() {\nif (uMask > 0.5 && gl_FragCoord.z > texture2D(tStill, gl_FragCoord.xy * uOne).r + 0.000002) discard;`)
      .replace('#include <color_fragment>', `
        Skin skin = Skin(vPaint, mix(0.36, 0.44, vGo.x), 0.45 * vGo.x, 1.0, 0.0, vec3(0.0));
        if (vPart < 0.5) body(skin);
        else if (vPart < 1.5) skin = Skin(vec3(0.006), 0.95, 0.0, 0.0, 0.0, vec3(0.0));
        else if (vPart < 3.5) wheels(skin);
        diffuseColor.rgb = skin.color;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = skin.rough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = skin.metal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += skin.light;')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
          iblIrradiance = vec3(0.0); // the light of the sky comes from its own lamps
          if (skin.coat > 0.0) {
            float slant = 1.0 - max(dot(geometry.normal, geometry.viewDir), 0.0), s2 = slant * slant;
            float share = skin.coat * mix(mix(${FLEET.coat.toFixed(3)}, ${FLEET.glass.toFixed(3)}, skin.glass), 1.0, s2 * s2 * slant * 0.65);
            vec3 seen = getLightProbeIndirectRadiance(geometry.viewDir, geometry.normal, mix(0.11, 0.05, skin.glass), maxMipLevel);
            if (uLampGlow > 0.0) seen = seen * mix(1.0, ${FLEET.night.toFixed(1)}, uLampGlow) + lampShine(vLit, inverseTransformDirection(reflect(-geometry.viewDir, geometry.normal), viewMatrix));
            reflectedLight.indirectSpecular += seen * share;
          }
        #endif`);
  };
  return mirrors(m);
}

const col = new THREE.Color(),
  paints = new Map();
/** A paint as the graphics card wants it, with how much metal is in it. */
function mixed(hex) {
  if (!paints.has(hex)) paints.set(hex, [...col.set(hex).convertSRGBToLinear().toArray(), FLAKE[hex] || 0]);
  return paints.get(hex);
}
/** The body and the paint of a car, by its kind in the traffic and a number of its own, 0 to 1. */
export function dressed(kind, c) {
  const name = bodyFor(kind, c);
  return { name, paint: mixed(LIVERY[name] || paintFor((c * 3.7) % 1)) };
}

/** count: how many cars there can be of one body. */
export function fleet(count) {
  const mats = Object.fromEntries(NAMES.map((n) => [n, material(n)])),
    make = (name, level) => {
      const b = carBody(name, level),
        g = new THREE.BufferGeometry(),
        all = new THREE.InstancedInterleavedBuffer(new Float32Array(count * 6), 6).setUsage(THREE.DynamicDrawUsage);
      for (const [k, n] of [['position', 3], ['normal', 3], ['part', 1], ['mark', 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(b[k], n));
      g.setIndex(b.index);
      g.setAttribute('paint', new THREE.InterleavedBufferAttribute(all, 3, 0));
      g.setAttribute('go', new THREE.InterleavedBufferAttribute(all, 3, 3));
      const m = new THREE.InstancedMesh(g, mats[name], count);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.receiveShadow = true;
      m.count = 0;
      m.visible = false;
      return { m, all };
    },
    sets = Object.fromEntries(NAMES.map((n) => [n, Object.values(LEVEL).map((level) => make(n, level))])),
    flat = Object.values(sets).flat(),
    eye = new THREE.Vector3(),
    view = new THREE.Matrix4(),
    sight = new THREE.Frustum(),
    ball = new THREE.Sphere();
  let axes;
  return {
    meshes: flat.map(({ m }) => m),
    /** From here on it goes by what cam sees now. home: from the design's axes to the scene. */
    look(cam, home) {
      cam.updateMatrixWorld();
      sight.setFromProjectionMatrix(view.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      eye.setFromMatrixPosition(cam.matrixWorld);
      axes = home;
    },
    /** Starts over with no car at all. */
    start() {
      for (const { m } of flat) m.count = 0;
    },
    /** How fine a car at [x, y] in the design's axes is drawn now. close: whether the view from above is a close one. */
    level([x, y], h, long, close) {
      ball.center.set(x, h + 3, -y).applyMatrix4(axes);
      ball.radius = long / 2 + 5;
      if (!app.street) return close ? LEVEL.far : LEVEL.parked;
      const d = ball.center.distanceTo(eye) - long / 2;
      return d < FLEET.near ? LEVEL.near : d < FLEET.far ? LEVEL.far : LEVEL.parked;
    },
    /** Whether the car that level() was asked about can be seen. */
    seen: () => sight.intersectsSphere(ball),
    /** A car at [x, y, dx, dy] in the design's axes, h ft over the ground. roll: how far its wheels are turned. lights: 1 when it brakes, 0 when it drives, -1 when they are off. */
    put({ name, paint }, level, [x, y, dx, dy], h, roll = 0, lights = -1) {
      const { m, all } = sets[name][level];
      if (m.count >= count) return;
      const k = m.count++,
        l = Math.hypot(dx, dy) || 1,
        [c, s] = [dx / l, dy / l],
        o = k * 6;
      m.instanceMatrix.array.set([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, x, h, -y, 1], k * 16);
      all.array[o] = paint[0], all.array[o + 1] = paint[1], all.array[o + 2] = paint[2];
      all.array[o + 3] = roll, all.array[o + 4] = lights, all.array[o + 5] = paint[3];
    },
    /** After all of them were put somewhere. */
    done() {
      for (const { m, all } of flat) {
        m.visible = m.count > 0;
        if (!m.count) continue;
        m.instanceMatrix.updateRange.count = m.count * 16;
        all.updateRange.count = m.count * 6;
        m.instanceMatrix.needsUpdate = all.needsUpdate = true;
      }
    },
    /** How many are drawn at each level, for the tests. */
    drawn: () => Object.values(LEVEL).map((level) => NAMES.reduce((a, n) => a + sets[n][level].m.count, 0)),
  };
}

// The shapes of what moves: cars, people, the train and birds. Each is one small mesh, drawn many times with other colors.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { lamplit } from '../look/lamplit.js';
import { glow, night, NIGHT } from '../look/night.js';

/** Collects boxes and wheels. tone: which color a face has. 0 to 2 are the ones of its own, the others are the same for all. */
function maker() {
  const p = [],
    n = [],
    tone = [],
    limb = [],
    add = (g, t, l = [0, 0]) => {
      const q = g.index ? g.toNonIndexed() : g;
      p.push(...q.attributes.position.array);
      n.push(...q.attributes.normal.array);
      for (let i = 0; i < q.attributes.position.count; i++) (tone.push(t), limb.push(...l));
    };
  return {
    /** A box from x0 to x1, y0 to y1 and z0 to z1. top: how far its top is drawn in at the back, the front and the sides. */
    box(x0, x1, y0, y1, z0, z1, t, [back = 0, front = 0, side = 0] = [], l) {
      const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(),
        a = g.attributes.position;
      for (let i = 0; i < a.count; i++) {
        const [x, y, z] = [a.getX(i) > 0, a.getY(i) > 0, a.getZ(i) > 0];
        a.setXYZ(i, x ? x1 - (y ? front : 0) : x0 + (y ? back : 0), y ? y1 : y0, z ? z1 - (y ? side : 0) : z0 + (y ? side : 0));
      }
      g.computeVertexNormals();
      add(g, t, l);
    },
    wheel(x, z, r, w, t, sides = 10) {
      add(new THREE.CylinderGeometry(r, r, w, sides).rotateX(Math.PI / 2).translate(x, r, z), t);
    },
    ball(x, y, z, r, t, high = 1, l) {
      add(new THREE.IcosahedronGeometry(r, 1).scale(1, high, 1).translate(x, y, z), t, l);
    },
    done() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      g.setAttribute('tone', new THREE.Float32BufferAttribute(tone, 1));
      g.setAttribute('limb', new THREE.Float32BufferAttribute(limb, 2));
      return g;
    },
  };
}
// the colors that are the same for all: glass, tires, front lights, back lights, trim, dark
const GLASS = 3,
  TIRE = 4,
  FRONT = 5,
  BACK = 6,
  TRIM = 7,
  DARK = 8,
  GLOW = 9; // its own color, that shines

/** long: ft, for the traffic. share: how many of a hundred. All of them point to x. */
export const CARS = [
  { name: 'sedan', long: 15.5, share: 42 },
  { name: 'suv', long: 15.8, share: 38 },
  { name: 'van', long: 19, share: 14 },
  { name: 'bus', long: 38, share: 6, big: true },
];
function wheels(m, x0, x1, r = 1.1, w = 3) {
  for (const x of [x0, x1]) for (const z of [-w + 0.35, w - 0.35]) m.wheel(x, z, r, 0.75, TIRE);
}
/** The same for a car that is parked: one low cylinder from wheel to wheel, so hundreds of them stay light. */
function axles(m, x0, x1, r, w) {
  for (const x of [x0, x1]) m.wheel(x, 0, r, 2 * w, TIRE, 8);
}
const SHAPE = {
  sedan() {
    const m = maker();
    m.box(-7.7, 7.7, 0.85, 2.75, -2.95, 2.95, 0, [0.25, 0.35, 0.18]);
    m.box(-5.6, 3.3, 2.75, 4.6, -2.7, 2.7, GLASS, [1.5, 2.3, 0.55]);
    m.box(-4.0, 0.95, 4.55, 4.72, -2.1, 2.1, 0, [0.1, 0.1, 0.1]);
    m.box(7.45, 7.75, 1.7, 2.3, -2.7, -1.6, FRONT);
    m.box(7.45, 7.75, 1.7, 2.3, 1.6, 2.7, FRONT);
    m.box(-7.8, -7.45, 1.8, 2.35, -2.7, -1.6, BACK);
    m.box(-7.8, -7.45, 1.8, 2.35, 1.6, 2.7, BACK);
    wheels(m, -4.7, 4.7);
    return m.done();
  },
  /** Two that are parked, with fewer faces, as there are hundreds of them. */
  still() {
    const m = maker();
    m.box(-7.7, 7.7, 0.85, 2.75, -2.95, 2.95, 0, [0.25, 0.35, 0.18]);
    m.box(-5.6, 3.3, 2.75, 4.6, -2.7, 2.7, GLASS, [1.5, 2.3, 0.55]);
    m.box(-4.0, 0.95, 4.55, 4.72, -2.1, 2.1, 0, [0.1, 0.1, 0.1]);
    axles(m, -4.7, 4.7, 1.1, 3.02);
    return m.done();
  },
  stillTall() {
    const m = maker();
    m.box(-7.8, 7.8, 1, 3.25, -3.1, 3.1, 0, [0.15, 0.4, 0.15]);
    m.box(-7.4, 3.0, 3.25, 5.45, -2.9, 2.9, GLASS, [0.8, 2.0, 0.45]);
    m.box(-6.5, 1.0, 5.4, 5.65, -2.4, 2.4, 0, [0.1, 0.1, 0.1]);
    axles(m, -4.9, 4.9, 1.25, 3.17);
    return m.done();
  },
  suv() {
    const m = maker();
    m.box(-7.8, 7.8, 1.0, 3.25, -3.1, 3.1, 0, [0.15, 0.4, 0.15]);
    m.box(-7.4, 3.0, 3.25, 5.45, -2.9, 2.9, GLASS, [0.8, 2.0, 0.45]);
    m.box(-6.5, 1.0, 5.4, 5.65, -2.4, 2.4, 0, [0.1, 0.1, 0.1]);
    m.box(7.5, 7.85, 2.1, 2.75, -2.8, -1.7, FRONT);
    m.box(7.5, 7.85, 2.1, 2.75, 1.7, 2.8, FRONT);
    m.box(-7.9, -7.55, 2.2, 3.0, -2.95, -2.2, BACK);
    m.box(-7.9, -7.55, 2.2, 3.0, 2.2, 2.95, BACK);
    wheels(m, -4.9, 4.9, 1.25, 3.1);
    return m.done();
  },
  van() {
    const m = maker();
    m.box(-9.4, 9.4, 1.1, 3.6, -3.3, 3.3, 0, [0, 0.4, 0.1]);
    m.box(-9.4, 4.6, 3.6, 8.2, -3.2, 3.2, 0, [0.1, 0.5, 0.25]);
    m.box(4.1, 8.0, 3.6, 6.9, -3.0, 3.0, GLASS, [0, 2.3, 0.35]);
    m.box(9.1, 9.5, 2.0, 2.7, -2.9, -1.8, FRONT);
    m.box(9.1, 9.5, 2.0, 2.7, 1.8, 2.9, FRONT);
    m.box(-9.5, -9.2, 2.4, 3.6, -3.1, -2.5, BACK);
    m.box(-9.5, -9.2, 2.4, 3.6, 2.5, 3.1, BACK);
    wheels(m, -5.8, 6.0, 1.3, 3.3);
    return m.done();
  },
  bus() {
    const m = maker();
    m.box(-19, 19, 1.2, 4.1, -4.2, 4.2, 1);
    m.box(-18.9, 18.9, 4.1, 8.0, -4.1, 4.1, GLASS);
    m.box(-19, 19, 8.0, 10.2, -4.2, 4.2, TRIM, [0.2, 0.2, 0.3]);
    for (let x = -18.9; x < 19; x += 5.4) for (const z of [-4.18, 4.02]) m.box(x, x + 0.5, 4.1, 8.0, z, z + 0.16, TRIM);
    m.box(18.8, 19.15, 2.0, 2.8, -3.8, -2.6, FRONT);
    m.box(18.8, 19.15, 2.0, 2.8, 2.6, 3.8, FRONT);
    m.box(-19.15, -18.8, 2.2, 3.4, -4.0, -3.3, BACK);
    m.box(-19.15, -18.8, 2.2, 3.4, 3.3, 4.0, BACK);
    wheels(m, -11, 12, 1.6, 4.2);
    return m.done();
  },
  /** Someone 5.6 ft tall who faces x. limb: which way a part swings, and how high it hangs from. */
  person() {
    const m = maker();
    for (const [z, way] of [[-0.27, 1], [0.27, -1]]) {
      m.box(-0.24, 0.24, 0.25, 2.85, z - 0.21, z + 0.21, 1, [], [way, 2.8]);
      m.box(-0.26, 0.5, 0, 0.27, z - 0.2, z + 0.2, DARK, [], [way, 2.8]);
    }
    m.box(-0.3, 0.3, 2.75, 4.75, -0.52, 0.52, 0, [0.02, 0.02, 0.0]);
    m.box(-0.24, 0.24, 4.72, 4.9, -0.4, 0.4, 0, [0.05, 0.05, 0.2]);
    for (const [z, way] of [[-0.68, -1], [0.68, 1]]) {
      m.box(-0.17, 0.17, 2.95, 4.68, z - 0.15, z + 0.15, 0, [], [way * 0.8, 4.6]);
      m.box(-0.14, 0.14, 2.6, 2.98, z - 0.13, z + 0.13, 2, [], [way * 0.8, 4.6]);
    }
    m.ball(0.03, 5.26, 0, 0.4, 2, 1.12);
    m.ball(-0.06, 5.39, 0, 0.42, DARK, 1.02);
    return m.done();
  },
  /** One car of the train, 84 ft long. */
  train() {
    const m = maker();
    m.box(-41.5, 41.5, 1.2, 4.6, -5.1, 5.1, 0);
    m.box(-41.4, 41.4, 4.6, 5.3, -5.12, 5.12, 1);
    m.box(-41.5, 41.5, 5.3, 6.4, -5.1, 5.1, 0);
    m.box(-41.3, 41.3, 6.4, 9.4, -4.98, 4.98, GLASS);
    m.box(-41.5, 41.5, 9.4, 12.2, -5.1, 5.1, 0, [0.4, 0.4, 1.1]);
    for (let i = 0; i <= 8; i++) for (const z of [-5.1, 4.98]) m.box(-41.5 + i * 10.1, -39.9 + i * 10.1, 6.4, 9.4, z, z + 0.12, 0);
    // doors
    for (const x of [-22, 22]) for (const z of [-5.16, 5.04]) m.box(x - 2.4, x + 2.4, 1.5, 9.6, z, z + 0.12, TRIM);
    m.box(-38, -26, 0.1, 1.3, -4, 4, DARK);
    m.box(26, 38, 0.1, 1.3, -4, 4, DARK);
    return m.done();
  },
  /** One light of a traffic light. */
  lens() {
    const m = maker();
    m.ball(0, 0, -1.2, 0.44, GLOW);
    return m.done();
  },
  /** Water in the air. */
  drop() {
    const m = maker();
    m.box(-0.065, 0.065, -0.2, 0.2, -0.065, 0.065, GLOW, [0.03, 0.03, 0.03]);
    return m.done();
  },
  bird() {
    // a body and two wings. limb: how much a wing moves
    const g = new THREE.BufferGeometry(),
      p = [1.4, 0, 0, -1.2, 0, 0.18, -1.2, 0, -0.18, 0.5, 0.05, 0, -0.5, 0.05, 0, -0.2, 0.05, 3, 0.5, 0.05, 0, -0.2, 0.05, -3, -0.5, 0.05, 0];
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('tone', new THREE.Float32BufferAttribute(Array(9).fill(0), 1));
    g.setAttribute('limb', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 2));
    return g;
  },
};
const built = {};
export const shapeOf = (name) => (built[name] = built[name] || SHAPE[name]());

/** Where the finished picture of the Render look is kept while things move over it. See look/render.js. */
export const over = { uMask: { value: 0 }, tStill: { value: null }, uOne: { value: new THREE.Vector2(1, 1) } };
const FIXED = ['#2b3a45', '#26272a', '#fff3cf', '#c8322a', '#e9ebea', '#3a322e'];

/**
 * A material that colors faces by their tone, swings limbs, and in the Render look hides what is behind the still picture.
 * wing: limbs flap up and down instead. ends: the board from west to east, past which nothing of a train shows.
 */
export function moving({ wing = false, ends = null } = {}) {
  const real = app.look,
    c = (h) => (real ? new THREE.Color(h).convertSRGBToLinear() : new THREE.Color(h)),
    m = real ? new THREE.MeshStandardMaterial({ roughness: 0.55, side: wing ? THREE.DoubleSide : THREE.FrontSide }) : new THREE.MeshLambertMaterial({ side: wing ? THREE.DoubleSide : THREE.FrontSide }),
    fixed = { value: FIXED.map(c) };
  m.customProgramCacheKey = () => `merrick life ${real} ${wing} ${!!ends}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, over, { uFixed: fixed, uNight: night, uGlow: real ? glow : night, ...(ends && { uEnds: { value: new THREE.Vector2(...ends) } }) });
    s.vertexShader = `
      attribute float tone;
      attribute vec2 limb;
      attribute vec3 colorA;
      attribute vec3 colorB;
      attribute vec3 colorC;
      attribute vec2 swing; // how far along a step, and how wide the steps are
      uniform vec3 uFixed[6];
      varying vec3 vTint;
      varying float vTone;
      varying float vAlong;
      ${s.vertexShader}`
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = position;
        ${
          wing
            ? 'transformed.y += limb.x * sin(swing.x) * swing.y;'
            : 'if (limb.x != 0.0 && swing.y != 0.0) { float a = limb.x * sin(swing.x) * swing.y, h = transformed.y - limb.y; transformed.x = transformed.x * cos(a) - h * sin(a); transformed.y = limb.y + h * cos(a) + position.x * sin(a); }'
        }
        vTone = tone;
        vTint = tone < 0.5 ? colorA : tone < 1.5 ? colorB : tone < 2.5 ? colorC : tone > 8.5 ? colorA : uFixed[int(tone - 2.5)];`,
      )
      .replace('#include <project_vertex>', '#include <project_vertex>\nvAlong = (instanceMatrix * vec4(transformed, 1.0)).x;');
    s.fragmentShader = `
      uniform float uMask;
      uniform sampler2D tStill;
      uniform vec2 uOne;
      uniform float uNight;
      uniform float uGlow;
      ${ends ? 'uniform vec2 uEnds;' : ''}
      varying vec3 vTint;
      varying float vTone;
      varying float vAlong;
      ${s.fragmentShader}`
      .replace('void main() {', `void main() {
        ${ends ? 'if (vAlong < uEnds.x || vAlong > uEnds.y) discard;' : ''}
        if (uMask > 0.5 && gl_FragCoord.z > texture2D(tStill, gl_FragCoord.xy * uOne).r + 0.000002) discard;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = vTint${real ? '' : ' * (1.0 - 0.55 * uNight)'};`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (vTone > 8.5) totalEmissiveRadiance += vTint * max(1.0, uGlow);
        if (vTone > 4.5 && vTone < 6.5) totalEmissiveRadiance += vTint * max(0.25, 0.9 * uGlow);
        ${ends ? 'if (vTone > 2.5 && vTone < 3.5) totalEmissiveRadiance += vec3(1.0, 0.84, 0.6) * ' + NIGHT.train.toFixed(2) + ' * uGlow; // the windows of a train' : ''}`);
    if (real) lamplit(s);
  };
  return m;
}

const spare = new THREE.Object3D();
/** Many of one shape. set(i, place) puts one somewhere, and paint(i, a, b, c) gives it its colors. */
export function many(name, n, material) {
  const g = shapeOf(name).clone(),
    m = new THREE.InstancedMesh(g, material, n),
    attr = (size) => new THREE.InstancedBufferAttribute(new Float32Array(n * size), size),
    [a, b, c, swing] = [attr(3), attr(3), attr(3), attr(2)];
  g.setAttribute('colorA', a);
  g.setAttribute('colorB', b);
  g.setAttribute('colorC', c);
  g.setAttribute('swing', swing);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.frustumCulled = false;
  m.receiveShadow = true;
  const real = app.look,
    col = new THREE.Color();
  return {
    mesh: m,
    /** at: [x, y, dx, dy] in the design's axes. h: ft above the ground. */
    set(i, [x, y, dx, dy], h, size = 1) {
      spare.position.set(x, h, -y);
      spare.rotation.set(0, Math.atan2(dy, dx), 0);
      spare.scale.setScalar(size);
      spare.updateMatrix();
      m.setMatrixAt(i, spare.matrix);
    },
    paint(i, ...list) {
      [a, b, c].forEach((t, k) => {
        if (!list[k]) return;
        col.set(list[k]);
        if (real) col.convertSRGBToLinear();
        t.setXYZ(i, col.r, col.g, col.b);
        t.needsUpdate = true;
      });
    },
    swing(i, along, wide) {
      swing.setXY(i, along, wide);
    },
    /** After some were moved. */
    moved() {
      m.instanceMatrix.needsUpdate = true;
      swing.needsUpdate = true;
    },
  };
}

let soft;
/** The soft shade under a car or a person. The real shadow of something that moves would mean working out the shadows of the whole board again. */
export function shade(n) {
  if (!soft) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d'),
      r = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.55, 'rgba(255,255,255,.65)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    soft = new THREE.CanvasTexture(c);
  }
  const mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: app.look ? 0.55 : 0.34, alphaMap: null, map: null, depthWrite: false });
  mat.customProgramCacheKey = () => 'merrick shade';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, over, { tSoft: { value: soft } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = uv;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vAt;\nuniform sampler2D tSoft;\nuniform float uMask;\nuniform sampler2D tStill;\nuniform vec2 uOne;')
      .replace('void main() {', 'void main() {\nif (uMask > 0.5 && gl_FragCoord.z > texture2D(tStill, gl_FragCoord.xy * uOne).r + 0.00002) discard;')
      .replace('#include <alphatest_fragment>', 'diffuseColor.a *= texture2D(tSoft, vAt).a;\n#include <alphatest_fragment>');
  };
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, n);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.frustumCulled = false;
  m.renderOrder = 2;
  return {
    mesh: m,
    set(i, [x, y, dx, dy], h, long, wide) {
      spare.position.set(x, h, -y);
      spare.rotation.set(0, Math.atan2(dy, dx), 0);
      spare.scale.set(long, 1, wide);
      spare.updateMatrix();
      m.setMatrixAt(i, spare.matrix);
    },
    moved() {
      m.instanceMatrix.needsUpdate = true;
    },
  };
}

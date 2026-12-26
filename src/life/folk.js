// Draws the people. Each body of figures.js is one mesh that is drawn many times, bent by gait.js. Those who are close have
// round bodies, those who are far and the ones on the map have few faces, and those who are out of sight are left out.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { lamplit } from '../look/lamplit.js';
import { night } from '../look/night.js';
import { bodyOf, FIGURES, LEVELS, outfit } from './figures.js';
import { BODY, JOINTS } from './gait.js';
import { over } from './models.js';

const NEAR = 75; // ft from the eye, up to which the bodies are round
const ft = (k) => BODY[k].toFixed(3);

const BEND = `
attribute vec3 part; // what it is made of, what it hangs on and how dark it is
attribute vec4 poseA; // hip, knee and toe on the left, hip on the right
attribute vec4 poseB; // knee and toe on the right, arm and elbow on the left
attribute vec4 poseC; // arm and elbow on the right, how far the shoulders turn, how far the body is let down
attribute vec4 paintA;
attribute vec4 paintB;
varying vec3 vTint;
vec3 colorIn(float c) { return mod(floor(c / vec3(65536.0, 256.0, 1.0)), 256.0) / 255.0; }
vec2 turned(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }
/** Bends a limb at its middle joint. up and down: the angles above and below it. */
void limb(inout vec3 p, inout vec3 n, float top, float mid, float up, float down) {
  float w = 1.0 - smoothstep(mid - 0.2, mid + 0.2, p.y);
  vec2 joint = vec2(0.0, top) + turned(vec2(0.0, mid - top), up);
  p.xy = mix(vec2(0.0, top) + turned(p.xy - vec2(0.0, top), up), joint + turned(p.xy - vec2(0.0, mid), down), w);
  n.xy = turned(n.xy, mix(up, down, w));
}
/** How far ahead of the hip a leg is, d ft below it. */
float legAt(float d, float hip, float knee) { return sin(hip) * min(d, ${(BODY.hip - BODY.knee).toFixed(3)}) + sin(hip - knee) * max(d - ${(BODY.hip - BODY.knee).toFixed(3)}, 0.0); }
void bend(inout vec3 p, inout vec3 n) {
  float on = abs(part.y), side = sign(part.y), turn = 1.0;
  vec3 leg = side > 0.0 ? vec3(poseA.w, poseB.xy) : poseA.xyz;
  vec2 arm = side > 0.0 ? poseC.xy : poseB.zw;
  if (on < 0.5) turn = smoothstep(${ft('hip')}, 4.2, p.y) * (1.0 - smoothstep(4.62, 4.95, p.y));
  else if (on < 1.5) {
    limb(p, n, ${ft('hip')}, ${ft('knee')}, leg.x, leg.x - leg.y);
    turn = 0.0;
  } else if (on < 2.5) {
    vec2 ankle = vec2(0.0, ${ft('hip')}) + turned(vec2(0.0, ${(BODY.knee - BODY.hip).toFixed(3)}), leg.x) + turned(vec2(0.0, ${(BODY.ankle - BODY.knee).toFixed(3)}), leg.x - leg.y);
    p.xy = ankle + turned(p.xy - vec2(0.0, ${ft('ankle')}), leg.z);
    n.xy = turned(n.xy, leg.z);
    turn = 0.0;
  } else if (on > 3.5 && on < 4.5) {
    // cloth that hangs over the legs: it goes along a little, and further where a leg pushes it
    float d = ${ft('hip')} - p.y, own = mix(legAt(d, poseA.x, poseA.y), legAt(d, poseA.w, poseB.x), smoothstep(-0.3, 0.3, p.z)), f = clamp(p.x / 0.3, -1.0, 1.0);
    p.x += 0.3 * own;
    p.x += f * max(0.0, sign(f) * (own - p.x) + 0.25);
    turn = 0.0;
  } else {
    float low = max(0.0, ${ft('elbow')} - p.y);
    if (on < 3.5) limb(p, n, ${ft('shoulder')}, ${ft('elbow')}, arm.x, arm.x + arm.y);
    else {
      p.xy += turned(vec2(0.0, ${(BODY.elbow - BODY.shoulder).toFixed(3)}), arm.x) + turned(vec2(0.0, ${(BODY.wrist - BODY.elbow).toFixed(3)}), arm.x + arm.y) - vec2(0.0, ${(BODY.wrist - BODY.shoulder).toFixed(3)});
      low = 0.0;
    }
    p.z -= side * low * 0.5 * smoothstep(0.35, 1.6, arm.y); // a bent arm comes in front of the body
  }
  float a = poseC.z * turn, c = cos(a), s = sin(a);
  p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s);
  n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s);
  p.y -= poseC.w;
}`;

function cloth() {
  const real = app.look,
    m = real ? new THREE.MeshStandardMaterial({ roughness: 0.86 }) : new THREE.MeshLambertMaterial();
  m.customProgramCacheKey = () => `merrick folk ${real}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, over, { uNight: night });
    s.vertexShader = `${BEND}\n${s.vertexShader}`
      .replace('#include <beginnormal_vertex>', `vec3 bent = position, objectNormal = normal;
        bend(bent, objectNormal);
        vTint = colorIn(part.x < 0.5 ? paintA.x : part.x < 1.5 ? paintA.y : part.x < 2.5 ? paintA.z : part.x < 3.5 ? paintA.w : part.x < 4.5 ? paintB.x : part.x < 5.5 ? paintB.y : part.x < 6.5 ? paintB.z : paintB.w);
        // the map is a bright model town, and so are the clothes on it
        ${real ? 'vTint = pow(vTint, vec3(2.2));' : 'vTint = clamp(mix(vec3(dot(vTint, vec3(0.3, 0.6, 0.1))), vTint, 1.5) * 1.3, 0.0, 1.0);'}
        vTint *= 1.0 - part.z;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = bent;');
    s.fragmentShader = `uniform float uMask;\nuniform sampler2D tStill;\nuniform vec2 uOne;\nuniform float uNight;\nvarying vec3 vTint;\n${s.fragmentShader}`
      .replace('void main() {', 'void main() {\nif (uMask > 0.5 && gl_FragCoord.z > texture2D(tStill, gl_FragCoord.xy * uOne).r + 0.000002) discard;')
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = vTint${real ? '' : ' * (1.0 - 0.55 * uNight)'};`);
    if (real) lamplit(s);
  };
  return m;
}

/** n people, who are the same ones each time. */
export function folk(n) {
  const who = Array.from({ length: n }, (_, i) => {
      const { figure, colors } = outfit(i);
      return { figure, paint: new Float32Array(colors.map((c) => parseInt(c.slice(1), 16))) };
    }),
    material = cloth(),
    /** One body at one level, for all who have it. */
    set = (figure, level) => {
      const b = bodyOf(figure, level),
        most = Math.max(1, who.filter((w) => w.figure === figure).length),
        g = new THREE.BufferGeometry(),
        // the pose and the paint of one after the other
        all = new THREE.InstancedInterleavedBuffer(new Float32Array(most * 20), 20).setUsage(THREE.DynamicDrawUsage);
      for (const k of ['position', 'normal', 'part']) g.setAttribute(k, new THREE.Float32BufferAttribute(b[k], 3));
      g.setIndex(b.index);
      ['poseA', 'poseB', 'poseC', 'paintA', 'paintB'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(all, 4, i * 4)));
      const m = new THREE.InstancedMesh(g, material, most);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.receiveShadow = true;
      m.count = 0;
      return { m, all };
    },
    sets = Object.values(LEVELS).map((level) => FIGURES.map((_, k) => set(k, level))),
    flat = sets.flat(),
    eye = new THREE.Vector3(),
    view = new THREE.Matrix4(),
    sight = new THREE.Frustum(),
    ball = new THREE.Sphere(new THREE.Vector3(), 4.5);
  let near = 0,
    axes;
  return {
    meshes: flat.map(({ m }) => m),
    /** Starts over, for what cam sees now. home: from the design's axes to the scene. */
    start(cam, home) {
      cam.updateMatrixWorld();
      sight.setFromProjectionMatrix(view.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      eye.setFromMatrixPosition(cam.matrixWorld);
      axes = home;
      near = app.street ? NEAR : 0;
      for (const { m } of flat) m.count = 0;
    },
    /** Person i stands at [x, y, dx, dy] in the design's axes, h ft over the ground. bend(list, o): writes their pose, if they are seen. */
    put(i, [x, y, dx, dy], h, tall, bend) {
      ball.center.set(x, h + 2.8, -y).applyMatrix4(axes);
      if (!sight.intersectsSphere(ball)) return;
      const { figure, paint } = who[i],
        { m, all } = sets[!near ? LEVELS.map : ball.center.distanceTo(eye) < near ? LEVELS.near : LEVELS.far][figure],
        k = m.count++,
        l = Math.hypot(dx, dy) || 1,
        [c, s] = [(dx / l) * tall, (dy / l) * tall],
        M = m.instanceMatrix.array,
        o = k * 16;
      // turned around the upright axis
      M[o] = c, M[o + 1] = 0, M[o + 2] = -s, M[o + 3] = 0;
      M[o + 4] = 0, M[o + 5] = tall, M[o + 6] = 0, M[o + 7] = 0;
      M[o + 8] = s, M[o + 9] = 0, M[o + 10] = c, M[o + 11] = 0;
      M[o + 12] = x, M[o + 13] = h, M[o + 14] = -y, M[o + 15] = 1;
      bend(all.array, k * 20);
      all.array.set(paint, k * 20 + JOINTS.length);
    },
    /** After all of them were put somewhere. */
    done() {
      for (const { m, all } of flat) {
        if (!m.count) continue;
        m.instanceMatrix.updateRange.count = m.count * 16;
        all.updateRange.count = m.count * 20;
        m.instanceMatrix.needsUpdate = all.needsUpdate = true;
      }
    },
    /** How many are drawn, for the tests. */
    drawn: () => sets.map((list) => list.reduce((a, { m }) => a + m.count, 0)),
  };
}

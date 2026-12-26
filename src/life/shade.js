// The shade of what moves. A real shadow would mean working out the shadows of the whole board again for each picture, so these
// are soft pictures of one that lie on the ground: a round one right under a car or a person, and a long one away from the sun.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { over } from './models.js';

const spare = new THREE.Object3D();
const smooth = (a, b, x) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
/** A picture with only a darkness, 0 to 1, at u along and v across it, both 0 to 1. */
function picture(w, h, dark) {
  const d = new Uint8Array(w * h * 4).fill(255);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) d[(j * w + i) * 4 + 3] = 255 * dark((i + 0.5) / w, (j + 0.5) / h);
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
const round = (u, v) => 1 - smooth(0.12, 1, 2 * Math.hypot(u - 0.5, v - 0.5));
/** Half of how wide someone is, from their feet at 0 to the top of their head at 1. */
const WIDE = [[0, 0.3], [0.25, 0.32], [0.5, 0.42], [0.72, 0.5], [0.8, 0.46], [0.85, 0.2], [0.93, 0.24], [1, 0.05]];
/** Someone who stands in the sun: sharp at the feet, and softer further away. */
function someone(u, v) {
  const t = u * 1.12 - 0.04,
    i = Math.max(1, WIDE.findIndex(([a]) => a >= t)),
    [[a, x], [b, y]] = t >= 1 ? [WIDE[6], WIDE[7]] : [WIDE[i - 1], WIDE[i]],
    wide = x + ((y - x) * (Math.min(1, t) - a)) / (b - a),
    soft = 0.09 + 0.24 * Math.max(0, t),
    off = Math.abs(2 * v - 1);
  return (1 - smooth(wide - soft, wide + soft, off)) * smooth(-0.04, 0.03, t) * (1 - smooth(0.94, 1.08, t)) * (1 - 0.3 * t);
}
/** Under a car: dark over nearly all of its length and width, and soft at the edges. */
const boxed = (u, v) => (1 - smooth(0.7, 1, Math.abs(2 * u - 1))) * (1 - smooth(0.52, 1, Math.abs(2 * v - 1)));
let soft, tall, low;
const DARK = 0.78; // how much of the light the shadow of someone takes away

/**
 * Many flat pictures of a shade on the ground. sunny: they only show where the sun does. shape: how dark it is at vAt, where that
 * is worked out and not a picture, with what it needs in the shaders and the uniforms.
 */
function flat(n, map, dark, sunny, { key = '', lift = 0.22, shape = 'texture2D(tSoft, vAt).a', vertex = '', at = '', fragment = '', uniforms = {} } = {}) {
  const mat = sunny ? new THREE.ShadowMaterial() : new THREE.MeshBasicMaterial({ color: 0x000000 }),
    m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, n);
  Object.assign(mat, { transparent: true, opacity: dark, depthWrite: false });
  mat.customProgramCacheKey = () => `merrick shade ${!!sunny} ${key}`;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, over, uniforms, { tSoft: { value: map } });
    s.vertexShader = `varying vec2 vAt;\n${vertex}\n${s.vertexShader}`.replace('#include <project_vertex>', `#include <project_vertex>
      vAt = uv;
      ${at}
      // the ground is not at one height to the inch. This lifts the shade over it by a few, without moving it on the screen
      if (!isOrthographic) {
        gl_Position = projectionMatrix * vec4(mvPosition.xyz * (1.0 - clamp(${lift.toFixed(2)} / max(cameraPosition.y - (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y, 1.0), 0.0, 0.08)), 1.0);
      }`);
    s.fragmentShader = `varying vec2 vAt;\nuniform sampler2D tSoft;\nuniform float uMask;\nuniform sampler2D tStill;\nuniform vec2 uOne;\n${fragment}\n${s.fragmentShader}`
      .replace('void main() {', 'void main() {\nif (uMask > 0.5 && gl_FragCoord.z > texture2D(tStill, gl_FragCoord.xy * uOne).r + 0.000002) discard;')
      .replace('#include <alphatest_fragment>', `diffuseColor.a *= ${shape};\n#include <alphatest_fragment>`)
      // the first light is the sun
      .replace('( 1.0 - getShadowMask() )', `${shape}
        #if NUM_DIR_LIGHT_SHADOWS > 0
          * getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0])
        #endif
      `);
  };
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.frustumCulled = false;
  m.receiveShadow = !!sunny;
  m.renderOrder = 2;
  return {
    mesh: m,
    /** at: [x, y, dx, dy] in the design's axes. h: ft above the ground. long and wide: how big it is along dx, dy and across. */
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
    /** k: how much of it is there, 0 to 1. */
    fade(k) {
      mat.opacity = dark * k;
    },
  };
}
/** The soft shade right under a car or a person. */
export const shade = (n) => flat(n, (soft = soft || picture(64, 64, round)), app.look ? 0.6 : 0.34);
/** The shadow of people in the sun. Its picture goes from their feet along x. */
export const cast = (n) => flat(n, (tall = tall || picture(128, 32, someone)), DARK, true);
/** The dark right under a car on the street, in the shape of the car. */
export const underCar = (n, dark) => flat(n, (low = low || picture(64, 32, boxed)), dark, false, { key: 'under', lift: 0.02 });

/** The shadow of cars in the sun. Its shape is that of two boxes, the body and the cabin on it, moved over the ground away from the sun. */
export function castCars(n) {
  const size = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), // half its length and its width, how high the body is and the cabin
    cabin = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2), // from and to
    away = { value: new THREE.Vector3() }, // how far a shadow goes for each ft up
    c = flat(n, null, DARK, true, {
      key: 'cars',
      lift: 0.02,
      uniforms: { uAway: away },
      vertex: 'attribute vec4 size;\nattribute vec2 cabin;\nuniform vec3 uAway;\nvarying vec4 vSize;\nvarying vec4 vCabin;',
      at: `{
        vec3 ex = instanceMatrix[0].xyz, ez = instanceMatrix[2].xyz;
        vec2 by = vec2(length(ex), length(ez)), go = vec2(dot(uAway, ex) / by.x, dot(uAway, ez) / by.y);
        vAt = position.xz * by + go * size.w * 0.5;
        vSize = size;
        vCabin = vec4(cabin, go);
      }`,
      fragment: `varying vec4 vSize;
      varying vec4 vCabin;
      /** ft from the edge of what a box shades, less than 0 in it. mid, half_: the box from above. from, to: its height. */
      float shaded(vec2 mid, vec2 half_, float from, float to) {
        vec2 go = vCabin.zw, m = go * (to - from) * 0.5, d = vAt - mid - go * (from + to) * 0.5, e = abs(d) - half_ - abs(m), n = normalize(vec2(-go.y, go.x) + 1e-5);
        return max(max(e.x, e.y), abs(dot(d, n)) - dot(half_, abs(n)));
      }
      float ofCar() {
        vec2 out_ = max(abs(vAt) - vSize.xy, 0.0);
        float soft = 0.14 + 0.045 * length(out_);
        float d = min(shaded(vec2(0.0), vSize.xy - vec2(0.25, 0.1), 0.0, vSize.z), shaded(vec2((vCabin.x + vCabin.y) * 0.5, 0.0), vec2((vCabin.y - vCabin.x) * 0.5, vSize.y - 0.5), vSize.z * 0.8, vSize.w));
        return 1.0 - smoothstep(-soft, soft, d);
      }`,
      shape: 'ofCar()',
    }),
    set = c.set;
  c.mesh.geometry.setAttribute('size', size);
  c.mesh.geometry.setAttribute('cabin', cabin);
  /** x, z: how far a shadow goes over the ground for each ft of height, in the group's axes. */
  c.sun = (x, z) => away.value.set(x, 0, z);
  /** b: its body, see carbodies.js. */
  c.set = (i, [x, y, dx, dy], h, { long, wide, belt, top, glass, type }) => {
    const l = Math.hypot(dx, dy) || 1,
      [ax, az] = [away.value.x, away.value.z],
      [ex, ez] = [(ax * dx - az * dy) / l, (ax * dy + az * dx) / l],
      high = Math.max(...top.map((p) => p[1])) - 0.15,
      roof = type === 1 || type === 2 ? [-long / 2, type === 1 ? 5 : long / 2] : [Math.max(glass.back[0], -long / 2) - 0.5, glass.front[0] + 0.7];
    set(i, [x + (ax * high) / 2, y - (az * high) / 2, dx / l, dy / l], h, long + Math.abs(ex) * high + 2, wide + Math.abs(ez) * high + 2);
    size.setXYZW(i, long / 2, wide / 2, belt[1][1], high);
    cabin.setXY(i, ...roof);
    size.needsUpdate = cabin.needsUpdate = true;
  };
  return c;
}

// The light of the lamps and the shops in the Render look, at night. Hundreds of lamps are too many for real lights with
// shadows, so each surface works out the few lamps close to it by itself: see lampcells.js. What the shops throw on the
// sidewalk is painted once on a map of the ground, from the windows that are there. Every setting is in night.js.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { renderer, scene } from '../scene/renderer.js';
import { lampCells, PER } from './lampcells.js';
import { KINDS, lit, NOISE, SHOP_LIGHT } from './lamplit.js';
import { glow, NIGHT } from './night.js';

const WIDE = 2048; // points across the map of the ground

// ---- The lamps

const boardOf = () => app.design.base.map((v) => v / 10);
/** list: [{ at: [x, y] in the design's axes, on: [x, z] in the scene, h: the ground it stands on, kind }]. */
export function setLamps(list) {
  const { a, x, y } = app.design.turn,
    b = boardOf(),
    [w, h] = [b[2] - b[0], b[3] - b[1]],
    [c, s] = [Math.cos(a), Math.sin(a)],
    { cols, rows, of } = lampCells(list.map(({ at, kind }) => ({ at, reach: KINDS[kind].reach, high: KINDS[kind].high })), b),
    data = new Float32Array(of.length * 4);
  of.forEach((n, i) => {
    const l = list[n];
    data.set(l ? [...l.on, l.h, l.kind] : [0, 0, 0, -1], i * 4);
  });
  lit.uAcross.value.set(c / w, -s / w, (-c * x - s * y - b[0]) / w);
  lit.uUpward.value.set(-s / h, -c / h, (s * x - c * y - b[1]) / h);
  lit.uCells.value.set(cols, rows);
  lit.uLamps.value?.dispose();
  lit.uLamps.value = Object.assign(new THREE.DataTexture(data, cols * PER, rows, THREE.RGBAFormat, THREE.FloatType), { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
  shines(list);
}

// ---- The glow at their heads, and the light in the air under them

/** Added to the picture, and nothing behind it gets darker. */
export const ADDS = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
export const uFar = { value: 0 }; // how fast things fade with distance. render.js sets it

let glows = null;
/** Draws them for all the lamps there are. */
function shines(list) {
  const geometry = (g) => {
      const i = new THREE.InstancedBufferGeometry();
      i.setIndex(g.index);
      i.setAttribute('position', g.attributes.position);
      i.setAttribute('uv', g.attributes.uv);
      i.setAttribute('lamp', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => [l.on[0], l.h + KINDS[l.kind].high, l.on[1], l.kind])), 4));
      i.instanceCount = list.length;
      return i;
    },
    tints = { uLampGlow: glow, uFar, uTint: lit.uTint },
    halo = new THREE.Mesh(
      geometry(new THREE.PlaneGeometry(2, 2)),
      new THREE.ShaderMaterial({
        ...ADDS,
        uniforms: { ...tints, uSize: { value: new THREE.Vector2(NIGHT.halo.size, NIGHT.halo.bright) } },
        vertexShader: `
        attribute vec4 lamp;
        uniform vec2 uSize;
        uniform float uFar;
        varying vec2 vAt;
        varying vec2 vHow; // the kind, and how much of it is left
        void main() {
          vec4 at = viewMatrix * vec4(lamp.xyz, 1.0);
          float far = length(at.xyz), size = uSize.x * (lamp.w < 0.5 ? 1.0 : 0.72);
          // it lies in front of the housing, and seen from right above the housing hides it
          at.xyz *= 1.0 - min(1.4 / far, 0.3);
          at.xy += position.xy * size;
          vAt = position.xy;
          vHow = vec2(lamp.w, exp(-pow(far * uFar, 1.35)) * smoothstep(1.0, 0.75, normalize(cameraPosition - lamp.xyz).y));
          gl_Position = projectionMatrix * at;
        }`,
        fragmentShader: `
        uniform vec2 uSize;
        uniform vec3 uTint[3];
        uniform float uLampGlow;
        varying vec2 vAt;
        varying vec2 vHow;
        void main() {
          float r = length(vAt), edge = max(0.0, 1.0 - r);
          float s = 1.6 * exp(-r * r * 60.0) + 0.42 * exp(-r * r * 9.0) + 0.16 * edge * edge;
          gl_FragColor = vec4((vHow.x < 0.5 ? uTint[0] : vHow.x < 1.5 ? uTint[1] : uTint[2]) * s * edge * vHow.y * uSize.y * uLampGlow, 0.0);
        }`,
      }),
    ),
    cone = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true).translate(0, 0.5, 0),
    beam = new THREE.Mesh(
      geometry(cone),
      new THREE.ShaderMaterial({
        ...ADDS,
        uniforms: { ...tints, uBeam: { value: new THREE.Vector3(NIGHT.lamp.high, NIGHT.beam.wide, NIGHT.beam.bright) } },
        vertexShader: `
        attribute vec4 lamp;
        uniform vec3 uBeam;
        uniform float uFar;
        varying vec3 vOut;
        varying vec3 vTo;
        varying float vDown;
        varying float vLeft;
        void main() {
          float down = 1.0 - position.y, wide = 0.7 + uBeam.y * down;
          vec3 p = lamp.xyz + vec3(position.x * wide, -0.3 - down * uBeam.x, position.z * wide);
          vOut = vec3(position.x, uBeam.y / uBeam.x, position.z);
          vTo = cameraPosition - p;
          vDown = down;
          float far = length(cameraPosition.xz - lamp.xz);
          // only the lamps of the streets throw all of it down
          vLeft = (lamp.w < 0.5 ? 1.0 : 0.0) * smoothstep(9.0, 26.0, far) * exp(-pow(far * uFar, 1.35));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
        fragmentShader: `
        uniform vec3 uBeam;
        uniform vec3 uTint[3];
        uniform float uLampGlow;
        varying vec3 vOut;
        varying vec3 vTo;
        varying float vDown;
        varying float vLeft;
        void main() {
          float in_ = max(0.0, dot(normalize(vOut), normalize(vTo)));
          gl_FragColor = vec4(uTint[0] * uBeam.z * uLampGlow * vLeft * in_ * in_ * in_ * pow(max(0.0, 1.0 - vDown), 1.4) / (0.12 + vDown), 0.0);
        }`,
      }),
    );
  if (glows) {
    for (const m of glows.children) (m.geometry.dispose(), m.material.dispose());
    glows.parent?.remove(glows);
  }
  glows = new THREE.Group();
  for (const m of [halo, beam]) {
    m.frustumCulled = false;
    m.renderOrder = 4;
    glows.add(m);
  }
  glows.name = 'glows';
  glows.visible = glow.value > 0;
  return glows;
}
/** The glow of the lamps, to put beside them. */
export const glowing = () => glows;
/** It gets dark, or light again. */
export function dim() {
  if (glows) glows.visible = glow.value > 0;
}

// ---- What the shops throw on the sidewalk

let map = null,
  painted = '';
/** Paints it again where the shops are others than before. */
export function paintSpill() {
  if (!(glow.value > 0)) return;
  const panes = [];
  scene.traverse((o) => o.isMesh && o.name.startsWith('glass ') && panes.push(o));
  const key = panes.map((o) => o.geometry.uuid).join();
  if (map && key === painted) return;
  painted = key;
  const b = boardOf(),
    [w, h] = [b[2] - b[0], b[3] - b[1]],
    from = [],
    to = [],
    out = [],
    high = [],
    mid = [];
  for (const { geometry: { attributes: a }, matrixWorld } of panes)
    // four corners for each window: left and right at the bottom, right and left at the top
    for (let i = 0; i < a.position.count; i += 4) {
      const [x0, y0, z0, x1, , z1] = [0, 1].flatMap((k) => [a.position.getX(i + k), a.position.getY(i + k), a.position.getZ(i + k)]),
        y1 = a.position.getY(i + 2);
      if (y0 > 6) continue; // upstairs
      from.push(x0, -z0);
      to.push(x1, -z1);
      out.push(a.normal.getX(i), -a.normal.getZ(i));
      high.push(Math.max(0.05, y0 - 0.8), y1 - 0.8);
      const m = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2).applyMatrix4(matrixWorld);
      mid.push(m.x, m.z);
    }
  map = map || new THREE.WebGLRenderTarget(WIDE, Math.round((WIDE * h) / w), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const g = new THREE.InstancedBufferGeometry(),
    set = (name, list) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(list), 2));
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  set('from', from);
  set('to', to);
  set('out_', out);
  set('high', high);
  set('mid', mid);
  g.instanceCount = from.length / 2;
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      ...ADDS,
      side: THREE.DoubleSide,
      depthTest: false,
      uniforms: { uBase: { value: new THREE.Vector4(b[0], b[1], w, h) }, uShop: { value: new THREE.Vector2(NIGHT.shop.spill, NIGHT.shop.reach) } },
      vertexShader: `
      attribute vec2 from, to, out_, high, mid;
      uniform vec4 uBase;
      uniform vec2 uShop;
      varying vec4 vP; // along the window from its middle, away from it, and half its width
      varying vec2 vHigh;
      varying vec2 vMid;
      void main() {
        vec2 way = to - from;
        float l = length(way), side = (position.x - 0.5) * (l + 1.7 * uShop.y), off = position.y * uShop.y;
        vP = vec4(side, off, l * 0.5, 0.0);
        vHigh = high;
        vMid = mid;
        vec2 p = (from + to) * 0.5 + way / l * side + out_ * off;
        gl_Position = vec4((p - uBase.xy) / uBase.zw * 2.0 - 1.0, 0.0, 1.0);
      }`,
      fragmentShader: `
      uniform vec2 uShop;
      varying vec4 vP;
      varying vec2 vHigh;
      varying vec2 vMid;
      ${NOISE}
      ${SHOP_LIGHT}
      void main() {
        float d = vP.y + 0.35, far = clamp(length(vec2(max(0.0, abs(vP.x) - vP.z), vP.y)) / uShop.y, 0.0, 1.0);
        // the light of a bright window that goes from high.x to high.y, on flat ground d ft away
        float up = d / sqrt(d * d + vHigh.x * vHigh.x) - d / sqrt(d * d + vHigh.y * vHigh.y);
        float a = vP.x + vP.z, b = vP.x - vP.z, wide = 0.5 * (a / sqrt(a * a + d * d) - b / sqrt(b * b + d * d));
        gl_FragColor = vec4(shopLight(vMid) * up * wide * pow(1.0 - far * far, 2.0) * uShop.x, 0.0);
      }`,
    }),
  );
  m.frustumCulled = false;
  const s = new THREE.Scene(),
    was = renderer.getRenderTarget(),
    auto = renderer.shadowMap.needsUpdate;
  s.add(m);
  renderer.shadowMap.needsUpdate = false;
  renderer.setRenderTarget(map);
  renderer.clear();
  if (from.length) renderer.render(s, new THREE.Camera());
  renderer.setRenderTarget(was);
  renderer.shadowMap.needsUpdate = auto;
  g.dispose();
  m.material.dispose();
  lit.uSpill.value = map.texture;
}

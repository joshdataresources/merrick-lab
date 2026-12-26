// The lights of cars, buses and trains at night, in the Render look: what they throw on the road, red behind them, and the shine
// of the lamps. They go where the cars go, and like them they lie over the still picture. The settings are in look/night.js.
import THREE from '../three-global.js';
import { ADDS, uFar } from '../look/lamps.js';
import { glow, NIGHT } from '../look/night.js';
import { over } from './models.js';

const OVER = 0.25; // ft over the road: over its paint, and lower than a curb
/** One flat shape for all lights of a car. part: 0 the light ahead, 1 the red behind, 2 a front lamp, 3 a back lamp. */
function shape({ front, back = front, wide, high, road }) {
  const p = [],
    corner = [],
    part = [],
    ix = [],
    quad = (at, k) => {
      const n = part.length;
      for (const [x, y, z, u, v] of at) (p.push(x, y, z), corner.push(u, v), part.push(k));
      ix.push(n, n + 1, n + 2, n, n + 2, n + 3);
    },
    // flat over the road, corners in ft from the end of the car
    flat = (from, to, z, k, s) => quad([[from, OVER, -z], [to, OVER, -z], [to, OVER, z], [from, OVER, z]].map(([d, y, w]) => [s * d, y, w, d - (k ? back : front), w]), k);
  if (road) {
    flat(front, front + 62, 17, 0, 1);
    flat(back, back + 16, 8, 1, -1);
  }
  for (const z of [-wide, wide]) for (const [k, x] of [[2, front], [3, -back]]) quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [x, high, z, u, v]), k);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2));
  g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(ix);
  return g;
}
/** Where the lamps are on each kind of car: ft from the middle to the front, to one side, and up from the road. */
const AT = {
  sedan: { front: 7.8, wide: 2.15, high: 2, road: true },
  suv: { front: 7.9, wide: 2.3, high: 2.45, road: true },
  van: { front: 9.5, wide: 2.4, high: 2.5, road: true },
  bus: { front: 19.2, wide: 3.2, high: 2.5, road: true },
};

/** mesh: the cars, whose places these lights share. ends: the board from west to east, past which nothing shows. */
export function beams(name, mesh, at = AT[name], ends = [-1e6, 1e6]) {
  const m = new THREE.InstancedMesh(
    shape(at),
    new THREE.ShaderMaterial({
      ...ADDS,
      side: THREE.DoubleSide,
      uniforms: { ...over, uFar, uGlow: glow, uCar: { value: new THREE.Vector3(NIGHT.car.front, NIGHT.car.back, NIGHT.car.glare) }, uEnds: { value: new THREE.Vector2(...ends) } },
      vertexShader: `
      attribute vec2 corner;
      attribute float part;
      uniform float uFar;
      varying vec2 vAt;
      varying float vPart;
      varying float vLeft;
      varying float vAlong;
      void main() {
        vec4 on = instanceMatrix * vec4(position, 1.0), at = viewMatrix * modelMatrix * on;
        vec3 ahead = normalize((viewMatrix * modelMatrix * instanceMatrix * vec4(part < 2.5 ? 1.0 : -1.0, 0.0, 0.0, 0.0)).xyz);
        float far = length(at.xyz);
        vAt = corner;
        vPart = part;
        vAlong = on.x;
        vLeft = exp(-pow(far * uFar, 1.35));
        if (part > 1.5) {
          // lamps shine at who is in front of them
          float seen = dot(ahead, normalize(-at.xyz));
          vLeft *= smoothstep(0.02, 0.5, seen) * (0.35 + 0.65 * seen * seen);
          at.xyz *= 1.0 - min(0.5 / far, 0.3);
          at.xy += corner * (part < 2.5 ? 1.5 : 1.0) * (1.0 + smoothstep(60.0, 500.0, far) * 1.2);
        } else at.xyz *= 1.0 - 0.0006;
        gl_Position = projectionMatrix * at;
      }`,
      fragmentShader: `
      uniform float uMask;
      uniform sampler2D tStill;
      uniform vec2 uOne, uEnds;
      uniform float uGlow;
      uniform vec3 uCar;
      varying vec2 vAt;
      varying float vPart;
      varying float vLeft;
      varying float vAlong;
      void main() {
        if (vAlong < uEnds.x || vAlong > uEnds.y) discard;
        if (uMask > 0.5 && gl_FragCoord.z > texture2D(tStill, gl_FragCoord.xy * uOne).r + 0.00002) discard;
        vec3 c;
        if (vPart < 0.5) {
          // two beams that lie close together and get wider
          float side = abs(vAt.y) - 1.8 - vAt.x * 0.03, wide = 1.6 + vAt.x * 0.17;
          c = vec3(1.0, 0.92, 0.78) * uCar.x * smoothstep(0.0, 9.0, vAt.x) * exp(-vAt.x / 17.0) * smoothstep(62.0, 40.0, vAt.x) * exp(-side * side / (wide * wide)) * smoothstep(17.0, 9.0, abs(vAt.y));
        } else if (vPart < 1.5) {
          c = vec3(1.0, 0.07, 0.03) * uCar.y * exp(-vAt.x * vAt.x / 40.0 - vAt.y * vAt.y / 14.0) * smoothstep(8.0, 5.0, abs(vAt.y));
        } else {
          float r = length(vAt), edge = max(0.0, 1.0 - r);
          c = (vPart < 2.5 ? vec3(1.0, 0.93, 0.8) : vec3(1.0, 0.1, 0.05) * 0.6) * uCar.z * edge * (2.2 * exp(-r * r * 70.0) + 0.3 * exp(-r * r * 8.0));
        }
        gl_FragColor = vec4(c * vLeft * uGlow, 0.0);
      }`,
    }),
    mesh.instanceMatrix.count,
  );
  m.instanceMatrix = mesh.instanceMatrix;
  m.frustumCulled = false;
  m.renderOrder = 3;
  return m;
}

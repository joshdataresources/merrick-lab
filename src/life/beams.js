// The lights of cars, buses and trains at night, in the Render look: what they throw on the road, red behind them, and the shine
// of the lamps. They go where the cars go, and like them they lie over the still picture. The settings are in look/night.js.
import THREE from '../three-global.js';
import { LEFT, lit } from '../look/lamplit.js';
import { ADDS } from '../look/lamps.js';
import { glow, NIGHT } from '../look/night.js';
import { BODIES } from './carbodies.js';
import { over } from './models.js';

const OVER = 0.1; // ft over the road: over its paint, and lower than a curb
const UNDER = 4; // ft under the car from where the red behind it comes up
/** One flat shape for the lights of a car, those on the road or its lamps. part: 0 the light ahead, 1 the red behind, 2 a front lamp, 3 a back lamp. */
function shape({ front, back = front, wide, high, wideB = wide, highB = high }, road) {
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
    flat(back - UNDER, back + 16, 8, 1, -1);
  } else for (const s of [-1, 1]) for (const [k, x, y, z] of [[2, front, high, wide], [3, -back, highB, wideB]]) quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [x, y, s * z, u, v]), k);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2));
  g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(ix);
  return g;
}
/** Where the lamps are on each body: ft from the middle to the front, to one side, and up from the road. */
const AT = Object.fromEntries(Object.entries(BODIES).map(([name, { long, wide, front: f, back: b, nose, tail }]) => {
  const side = (z, corner) => (z + wide / 2 - corner) / 2 + 0.1;
  return [name, { front: long / 2 + 0.05, wide: side(f[2], nose[1]), high: (f[0] + f[1]) / 2, wideB: side(b[2], tail[1]), highB: (b[0] + b[1]) / 2, road: true }];
}));

/**
 * mesh: the cars, whose places these lights share. ends: the board from west to east, past which nothing shows. What lies on the road
 * is drawn before the shade of the cars, so it does not go on under the next one, and the lamps after it.
 */
export function beams(name, mesh, at = AT[name], ends = [-1e6, 1e6]) {
  return (at.road ? [true, false] : [false]).map((road) => one(mesh, at, ends, road));
}
function one(mesh, at, ends, road) {
  const m = new THREE.InstancedMesh(
    shape(at, road),
    new THREE.ShaderMaterial({
      ...ADDS,
      side: THREE.DoubleSide,
      uniforms: { ...over, uFar: lit.uFar, uGlow: glow, uCar: { value: new THREE.Vector3(NIGHT.car.front, NIGHT.car.back, NIGHT.car.glare) }, uEnds: { value: new THREE.Vector2(...ends) } },
      vertexShader: `
      attribute vec2 corner;
      attribute float part;
      uniform vec2 uFar;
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
        vLeft = ${LEFT('far')};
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
          c = vec3(1.0, 0.07, 0.03) * uCar.y * smoothstep(-${UNDER.toFixed(1)}, 1.0, vAt.x) * exp(-pow(max(vAt.x, 0.0), 2.0) / 40.0 - vAt.y * vAt.y / 14.0) * smoothstep(8.0, 5.0, abs(vAt.y));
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
  m.renderOrder = road ? 1 : 3;
  return m;
}

// Soft blue waves behind the board, drawn as a full-screen shader in the same WebGL view. No lines.
// They drift slowly, and hold still when the device asks for reduced motion.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { C } from './materials.js';
import { scene } from './renderer.js';

const VS = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// Layered sine waves blend two blues.
const FS = `
uniform float t;
uniform float aspect;
uniform vec3 a;
uniform vec3 b;
varying vec2 vUv;
void main() {
  vec2 p = vec2(vUv.x * aspect, vUv.y);
  float s = t * 0.06;
  float w = sin(p.x * 2.2 + s + 1.3 * sin(p.y * 2.7 - s * 0.8))
          + 0.7 * sin(p.y * 3.4 - s * 1.1 + 1.6 * sin(p.x * 1.6 + s * 0.6))
          + 0.4 * sin((p.x + p.y) * 4.1 + s * 1.4);
  vec3 col = mix(a, b, smoothstep(-1.8, 1.8, w));
  gl_FragColor = vec4(col, 1.0);
}`;

let mesh, still;

export function init() {
  still = matchMedia('(prefers-reduced-motion: reduce)');
  mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: {
        t: { value: 0 },
        aspect: { value: 1 },
        a: { value: new THREE.Color() },
        b: { value: new THREE.Color() },
      },
      vertexShader: VS,
      fragmentShader: FS,
      depthTest: false,
      depthWrite: false,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  scene.add(mesh);
  app.plainScene.push(mesh);
}

/** Called every frame before rendering. */
export function tickBackground() {
  if (!mesh) return;
  const u = mesh.material.uniforms;
  u.t.value = still.matches ? 0 : performance.now() / 1000;
  u.aspect.value = (app.VW || 1) / Math.max(app.VH || 1, 1);
  if (C['wave-a']) {
    u.a.value.copy(C['wave-a']);
    u.b.value.copy(C['wave-b']);
  }
}

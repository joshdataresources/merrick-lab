// A pass over the whole picture: one rectangle that a small program of the graphics card fills.
import THREE from '../three-global.js';
import { renderer } from '../scene/renderer.js';

const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
export const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export const pass = (uniforms, fragmentShader) => {
  const s = new THREE.Scene(),
    m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false }));
  m.frustumCulled = false;
  s.add(m);
  return { u: uniforms, draw: (to) => (renderer.setRenderTarget(to), renderer.render(s, flat)) };
};

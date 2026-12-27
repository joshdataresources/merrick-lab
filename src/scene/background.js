// Soft blue waves behind the board, drawn as a full-screen shader in the same WebGL view. No lines.
// They drift slowly, and hold still when the device asks for reduced motion.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { C } from './materials.js';
import { renderer, scene } from './renderer.js';
import { waves, WAVES } from './waves.js';

/** What is behind everything is drawn after everything that covers it, so the graphics card only works out what shows. */
export const BEHIND = { renderOrder: 6, vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }' };

let still;

export function init() {
  still = matchMedia('(prefers-reduced-motion: reduce)');
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: waves,
      vertexShader: BEHIND.vertexShader,
      fragmentShader: `varying vec2 vUv;\n${WAVES}\nvoid main() { gl_FragColor = vec4(waveAt(vUv), 1.0); }`,
      depthWrite: false,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = BEHIND.renderOrder;
  scene.add(mesh);
  app.plainScene.push(mesh);
}

/** Called every frame before rendering. */
export function tickBackground() {
  waves.uWaveT.value = still.matches ? 0 : performance.now() / 1000;
  waves.uWaveWide.value = (app.VW || 1) / Math.max(app.VH || 1, 1);
  renderer.getDrawingBufferSize(waves.uPicture.value);
  if (C['wave-a']) {
    waves.uWaveA.value.copy(C['wave-a']);
    waves.uWaveB.value.copy(C['wave-b']);
  }
}
/** One even color in place of the waves, for the next picture only. */
export function even(color) {
  waves.uWaveA.value.copy(color);
  waves.uWaveB.value.copy(color);
}

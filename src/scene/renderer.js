import THREE from '../three-global.js';
import { app } from '../app.js';

export const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
export const scene = new THREE.Scene();
export const pcam = new THREE.PerspectiveCamera(32, 1, 20, 40000);
export const ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, -20000, 20000);
export const sun = new THREE.DirectionalLight(0xffffff, 0.55);
export let stage;

export function init() {
  stage = document.getElementById('stage');
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // the model holds still, so shadows are drawn again only when it changes
  renderer.shadowMap.autoUpdate = false;
  stage.appendChild(renderer.domElement);
  const soft = new THREE.HemisphereLight(0xffffff, 0x9a9488, 0.56);
  const R = Math.hypot(app.half, app.half) * 1.02;
  sun.position.set(-R * 0.62, R * 1.15, R * 0.42);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 1.2;
  Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 10, far: R * 4 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(soft, sun, sun.target);
  // what moves is on a layer of its own, and is lit by the same lights
  for (const l of [soft, sun]) l.layers.enable(1);
  app.plainScene = [soft, sun]; // what the Render look has its own of
}

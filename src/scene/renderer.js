import THREE from '../three-global.js';
import { app } from '../app.js';
import { sunShare, towardSun } from '../look/sun.js';

export const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
export const scene = new THREE.Scene();
export const pcam = new THREE.PerspectiveCamera(32, 1, 20, 40000);
export const ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, -20000, 20000);
export const sun = new THREE.DirectionalLight(0xffffff, 0.55);
const soft = new THREE.HemisphereLight(0xffffff, 0x9a9488, 0.56),
  // at night, so walls and roofs still read. It has no shadows
  moon = new THREE.DirectionalLight(0xd4e0ff, 0);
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
  R = Math.hypot(app.half, app.half) * 1.02;
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 1.2;
  Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 10, far: R * 4 });
  sun.shadow.camera.updateProjectionMatrix();
  moon.position.set(-0.62, 1.15, 0.42);
  scene.add(soft, sun, sun.target, moon);
  // what moves is on a layer of its own, and is lit by the same lights
  for (const l of [soft, sun, moon]) l.layers.enable(1);
  app.plainScene = [soft, sun, moon]; // what the Render look has its own of
}

let R; // ft from the middle of the model to its corners
const WARM = new THREE.Color('#ffcf94'),
  WHITE = new THREE.Color('#ffffff');
/**
 * Lights the map from where the sun is: { up, from } in degrees. How bright it gets is a look: a low sun lights the ground less,
 * so there is more light in the shade then, and the model stays easy to read. The shadows are where they really are.
 */
export function shine({ up, from }, night) {
  const d = towardSun({ from, up: Math.max(up, 1.5) }),
    part = (a, b) => Math.max(0, Math.min(1, (up - a) / (b - a))),
    low = 1 - part(0, 24),
    c = sun.shadow.camera,
    far = up > 0 ? 4 * R : 11;
  sun.position.set(...d).multiplyScalar(1.6 * R);
  // the ground is as bright as at midday for as long as that does not make the walls glare
  sun.intensity = sunShare(up) * Math.max(0.55, Math.min(0.66 + 0.29 * part(4, 12), 0.46 / d[1]));
  sun.color.copy(WHITE).lerp(WARM, low * low);
  soft.intensity = (0.56 + 0.24 * low * low) * (1 - night) + 0.7 * night;
  moon.intensity = 0.4 * night;
  // the shadows of the sun would lie over the light of the moon too, so nothing is in them while the sun is down
  if (c.far !== far) {
    c.far = far;
    c.updateProjectionMatrix();
  }
}

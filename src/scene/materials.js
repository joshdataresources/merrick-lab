import THREE from '../three-global.js';
import { renderer } from './renderer.js';

/** How solid the points floors look. A look, not a measurement. Same as Hub Massing Lab. */
export const PTS_GLASS = 0.55;
/** How strong the zone colors are on open lots. A look. */
export const LOT_TINT = 0.55;
export const C = {};
const NAMES =
  'land side road paving lots grass house roof crown trunk now rail3d water edge g0 g1 pts com deck open white zT5 zT4 zT3 zT2 zcommercial zdeck zpublic zpark zchurch plan brick bike paint-white paint-yellow lot meas wave-a wave-b'.split(' ');

export function readColors() {
  const probe = document.createElement('span');
  document.body.appendChild(probe);
  for (const n of NAMES) {
    probe.style.color = `var(--${n})`;
    C[n] = new THREE.Color(getComputedStyle(probe).color);
  }
  probe.remove();
  // open lots: the zone's own color, lighter
  for (const z of ['T5', 'T4', 'T3', 'T2', 'commercial', 'deck', 'park', 'public', 'church']) C[`o${z}`] = C[`z${z}`].clone().lerp(C.land, 1 - LOT_TINT);
  // the block that is commercial and T5 at once: between the two, with stripes on the plan
  for (const k of ['z', 'o']) C[`${k}mix`] = C[`${k}commercial`].clone().lerp(C[`${k}T5`], 0.5);
}

export let floorTex;
export function init() {
  readColors();
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 8, 64);
  g.fillStyle = '#a19a96';
  g.fillRect(0, 0, 8, 4);
  floorTex = new THREE.CanvasTexture(c);
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
}

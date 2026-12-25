import THREE from '../three-global.js';
import { app } from '../app.js';
import { punched } from '../look/holes.js';
import { TOWN } from '../look/palette.js';
import { skin } from '../look/skins.js';
import { isNight } from '../look/town.js';
import { renderer } from './renderer.js';

export const C = {};
const NAMES =
  'land side road paving lots grass house house-b house-c house-d roof roof-b crown crown-b crown-c trunk now rail3d water pool edge g0 com deck open white zT5 zT4 zT3 zT1 zcommercial zdeck zpublic zpark zchurch ushops uhomes uoffices uparking inside plan brick bike paint-white paint-yellow lot meas lots3d join wave-a wave-b'.split(' ');

export function readColors() {
  const probe = document.createElement('span');
  document.body.appendChild(probe);
  for (const n of NAMES) {
    probe.style.color = `var(--${n})`;
    C[n] = new THREE.Color(getComputedStyle(probe).color);
  }
  probe.remove();
  // the block that is commercial and T5 at once: between the two, with stripes on the lot
  C.zmix = C.zcommercial.clone().lerp(C.zT5, 0.5);
  // the facades of parking are as bright as the fronts of the buildings, by day and at night
  for (const n in TOWN.decks) C[n] = new THREE.Color(TOWN.decks[n]).multiplyScalar(isNight() ? 0.45 : 1);
}

/** The material of a surface, by the name of its color. It is set back a hair, so the lines along its edges always show. */
export function surface(name, o) {
  // leaves and thin metal show from behind too
  if (/^deck(leaf|panel)/.test(name)) o = { ...o, side: THREE.DoubleSide };
  if (app.look) return skin(name, o);
  const m = new THREE.MeshLambertMaterial({ color: C[name], polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...(TOWN.decks[name] && { emissive: C[name].clone().multiplyScalar(0.15) }), ...o });
  return name.startsWith('deckpanel') && !app.drawing ? punched(m) : m;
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

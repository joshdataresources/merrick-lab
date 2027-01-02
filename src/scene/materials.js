import THREE from '../three-global.js';
import { app } from '../app.js';
import { punched } from '../look/holes.js';
import { TOWN } from '../look/palette.js';
import { skin } from '../look/skins.js';
import { night } from '../look/night.js';
import { textured } from './grain.js';
import { renderer, scene } from './renderer.js';

/** The colors of the town as they are now. They go from the ones for the day to the ones for the night, and each stays the same object. */
export const C = {};
/** The colors by day. */
export const DAY = {};
const NIGHT = {};
const BRIGHT = { ...TOWN.decks, ...TOWN.civic };
/** The windows that are lit at night on the map, as those of the other buildings are. */
const LIT = new THREE.Color(1, 0.78, 0.45).multiplyScalar(0.85);
const NAMES =
  'land side road paving lots grass house house-b house-c house-d roof roof-b crown crown-b crown-c trunk now rail3d water pool edge g0 com deck open white zT5 zT4 zT3 zT1 zcommercial zdeck zpublic zpark zchurch ushops uhomes uoffices uparking inside plan brick bike tactile paint-white paint-yellow lot meas lots3d join wave-a wave-b'.split(' ');

/** Reads both sets from the styles, whatever the panels look like: light ones for the day and dark ones for the night. */
function readColors() {
  const probe = document.createElement('span');
  document.body.appendChild(probe);
  for (const [set, scheme, bright] of [[DAY, 'light', 1], [NIGHT, 'dark', 0.45]]) {
    probe.style.colorScheme = scheme;
    for (const n of NAMES) {
      probe.style.color = `var(--${n})`;
      set[n] = new THREE.Color(getComputedStyle(probe).color);
    }
    // T6, which the plan stripes in the colors of T5 and commercial: between the two, with stripes on the lot
    set.zmix = set.zcommercial.clone().lerp(set.zT5, 0.5);
    set.infield = set.paving.clone(); // the bare ground of the ball fields
    // the facades of parking and the buildings that stay are as bright as the fronts of the buildings, by day and at night
    for (const n in BRIGHT) set[n] = new THREE.Color(BRIGHT[n]).multiplyScalar(bright);
  }
  probe.remove();
  for (const n in DAY) C[n] = DAY[n].clone();
}

/** Keeps a material in the colors of the time of day. how(material, night) sets them, now and each time it gets darker or lighter. */
export function follow(m, how) {
  m.userData.follow = how;
  how(m, night.value);
  return m;
}
/** The colors that the legend and the panel show the town in, so they match it. */
const SHOWN = NAMES.filter((n) => /^[zu]/.test(n)).concat('now', 'roof', 'deck', 'open', 'g0', 'plan');
/** Colors the town for how dark it is, 0 to 1, without drawing it again. */
export function fade(n) {
  for (const k in C) C[k].lerpColors(DAY[k], NIGHT[k], n);
  scene.traverse((o) => o.material?.userData?.follow?.(o.material, n));
  const { style, dataset } = document.documentElement;
  for (const k of SHOWN) style.setProperty(`--${k}`, C[k].getStyle());
  style.setProperty('--shade', 1 - 0.55 * n);
  dataset.sky = n > 0.5 ? 'night' : 'day';
}

/**
 * The material of a surface, by the name of its color. It is set back a hair, so the lines along its edges always show.
 * past: it is past the edge of the board, or goes on there, so it fades.
 */
export function surface(name, { past, ...o } = {}) {
  // leaves and thin metal show from behind too
  if (/^deck(leaf|panel)/.test(name)) o = { ...o, side: THREE.DoubleSide };
  if (app.look) return skin(name, o);
  const m = follow(new THREE.MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...o }), (m, n) => {
    m.color.copy(C[name]);
    if (BRIGHT[name]) m.emissive.copy(C[name]).multiplyScalar(0.15);
    if (/^civic-.*lit$/.test(name)) m.emissive.lerp(LIT, n);
  });
  if (app.drawing) return m;
  textured(m, name, past);
  return name.startsWith('deckpanel') ? punched(m) : m;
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

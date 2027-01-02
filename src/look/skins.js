// What surfaces are made of in the Render look: asphalt, concrete, grass, brick, plaster and glass. The patterns are drawn
// by the graphics card from where a point is, so they keep their real size on every building and fade out far away.
import THREE from '../three-global.js';
import { DAY } from '../scene/materials.js';
import { STYLES, styleOf } from './facade.js';
import { PANES, PATTERNS } from './panes.js';
import { HOLES } from './holes.js';
import { addLamps, HAZE, LAMPS, lit, NOISE, SHOP_LIGHT } from './lamplit.js';
import { TOLD } from './stores.js';
import { glow, NIGHT } from './night.js';
import { FILL, SCREENS } from './screens.js';
import { PALETTE } from './palette.js';

const KIND = { road: 'asphalt', bike: 'asphalt', lots: 'asphalt', paving: 'concrete', brick: 'paver', tactile: 'bumps', grass: 'grass', land: 'grass', open: 'earth', infield: 'earth', 'paint-white': 'paint', 'paint-yellow': 'paint', concrete: 'garage', now: 'plaster', house: 'siding', 'house-b': 'siding', 'house-c': 'siding', 'house-d': 'siding', pool: 'water', roof: 'shingle', 'roof-b': 'shingle', unit: 'deck', rail3d: 'deck', stone: 'stone', deckfloor: 'garage', decktop: 'deck', deckbrick: 'brick', deckstone: 'stone', deckfin: 'bark', 'deckfin-b': 'bark', deckplanter: 'siding', deckpanel: 'holes', 'deckpanel-b': 'holes', deckbase: 'garage', deckleaf0: 'leaf', deckleaf1: 'leaf', deckleaf2: 'leaf', inside: 'hall', ...Object.fromEntries(['brown', 'red', 'orange', 'tan'].map((k) => [`civic-${k}`, 'brick'])), 'civic-plaster': 'stone', 'civic-boards': 'siding', 'civic-trim': 'stone', 'civic-stone': 'stone', 'civic-pale': 'panel', 'civic-panel': 'panel', 'civic-smoke': 'sash', 'civic-smokelit': 'sashlit', 'civic-pane': 'sash', 'civic-lit': 'sashlit', 'civic-copper': 'deck', 'civic-shingle': 'shingle', 'civic-brownroof': 'shingle', 'civic-metal': 'seam', 'civic-whiteroof': 'deck', 'civic-flat': 'deck', 'civic-unit': 'deck', 'civic-paver': 'paver', deckslat: 'slat', deckrail: 'slat', 'deckslat-light': 'slatmetal', 'deckslat-dark': 'slatmetal' };
const ROUGH = { slatmetal: 0.45, seam: 0.5, sash: 0.08, sashlit: 0.08, glass: 0.07, asphalt: 0.92, paint: 0.7, panel: 0.55, holes: 0.5 };

/** Shared by every skin, and set in render.js. turn: the design's streets. leaf: how much sun comes through one. */
export const shared = {
  uTurn: { value: new THREE.Vector2(1, 0) },
  uLeaf: { value: 0 },
  uRoof: { value: new THREE.Color() },
  uFrame: { value: new THREE.Color() },
  uGlass: { value: new THREE.Color() },
  uBlind: { value: new THREE.Color() },
  uDoor: { value: new THREE.Color() },
  uHandle: { value: new THREE.Color() },
  uGlow: glow,
  ...lit,
};

const COMMON = `
varying vec3 vAt;
varying vec2 vFloor;
uniform vec2 uTurn;
uniform vec3 uRoof;
uniform vec3 uFrame;
uniform vec3 uJoint;
uniform float uGlow;
${NOISE.trim()}
float cloudy(vec2 p) { return 0.5 * noise(p) + 0.25 * noise(p * 2.03 + 7.1) + 0.125 * noise(p * 4.1 + 3.7) + 0.0625 * noise(p * 8.3); }
// 1 on a line every "size", "wide" across, and softer where a pixel covers more of it
float ruled(float x, float size, float wide, float px) {
  float d = abs(fract(x / size + 0.5) - 0.5) * size;
  return (1.0 - smoothstep(wide * 0.5 - px * 0.5, wide * 0.5 + px * 0.5 + 0.001, d)) * min(1.0, wide / max(px, 0.001)) * (1.0 - smoothstep(size * 0.35, size, px));
}
// how much of a pixel "soft" wide at x lies between a and b
float within(float x, float a, float b, float soft) { return clamp((min(x + soft * 0.5, b) - max(x - soft * 0.5, a)) / soft, 0.0, 1.0); }
${LAMPS}
${HAZE}
`;
/** A color of night.js in a shader, as bright as it is there. */
const shine = ({ color, bright }) => `vec3(${color.map((v) => (v * bright).toFixed(4)).join()})`,
  num = (v) => v.toFixed(4);

/** Changes the color c, how rough it is and how much it mirrors. w: the wall or ground in ft, along and up. px: ft in a pixel. */
const SKIN = {
  plain: '',
  water: `
    c *= 0.72 + 0.5 * cloudy(g * 0.55);
    rough = 0.08;
    pane = 0.5;`,
  asphalt: `
    c *= 0.86 + 0.28 * cloudy(g * 0.06) + 0.1 * cloudy(g * 0.9);
    c *= 1.0 + (hash(floor(g * 14.0)) - 0.5) * 0.34 * (1.0 - smoothstep(0.03, 0.25, px));`,
  // slabs of 5 ft. Each was poured on its own day, a few are new, dirt sits in the joints and here and there one has cracked
  concrete: `
    c *= 0.9 + 0.22 * cloudy(g * 0.13);
    c *= 1.0 + (noise(g * 9.0) - 0.5) * 0.08 * (1.0 - smoothstep(0.05, 0.4, px));
    if (up > 0.5) {
      vec2 slab = floor(g / 5.0), at = (fract(g / 5.0) - 0.5) * 5.0;
      float near = 1.0 - smoothstep(0.08, 0.5, px), own = hash(slab + 0.5), other = hash(slab * 1.7 + 3.3);
      c *= 0.95 + 0.1 * own;
      c = mix(c, c * vec3(1.13, 1.12, 1.1), step(0.94, other));
      c = mix(c, c * vec3(0.87, 0.88, 0.89), step(other, 0.07));
      float in_ = 2.5 - max(abs(at.x), abs(at.y));
      c *= 1.0 - 0.13 * exp(-in_ * 4.5) * (0.4 + 1.2 * noise(g * 0.7 + 5.0));
      if (px < 0.4) {
        // old gum and drops of oil
        vec2 spot = floor(g / 1.7), to = (spot + 0.15 + 0.7 * vec2(hash(spot + 2.0), hash(spot + 9.0))) * 1.7;
        float gum = step(0.8, hash(spot + 4.0)) * (1.0 - smoothstep(0.035, 0.075, length((g - to) * vec2(1.0, 0.8 + 0.5 * own))));
        c *= 1.0 - 0.3 * gum * (1.0 - smoothstep(0.015, 0.08, px));
        // a crack from one side of the slab to another
        float a = 6.283 * hash(slab + 31.0), off = dot(at, vec2(cos(a), sin(a))) + (noise(g * 1.1) - 0.5) * 1.3 + (noise(g * 4.7) - 0.5) * 0.24;
        c *= 1.0 - 0.5 * near * step(0.9, hash(slab + 17.0)) * clamp((0.02 - abs(off)) / max(px, 0.004) + 0.5, 0.0, 1.0) * min(1.0, 0.04 / max(px, 0.004));
      }
      // wider joints every 20 ft
      c *= 1.0 - max(0.42 * max(ruled(g.x, 5.0, 0.07, px), ruled(g.y, 5.0, 0.07, px)), 0.52 * max(ruled(g.x, 20.0, 0.1, px), ruled(g.y, 20.0, 0.1, px)));
    }`,
  grass: `
    // a lawn over a garage is a concrete ceiling from below
    bool lawn = gl_FrontFacing;
    float tuft = noise(g * 2.3) * 0.5 + noise(g * 6.1) * 0.5;
    c *= 0.74 + 0.5 * cloudy(g * 0.045) + 0.3 * (tuft - 0.5) * (1.0 - smoothstep(0.2, 1.6, px));
    c = mix(c, c * vec3(1.16, 1.04, 0.72), noise(g * 0.021 + 9.0) * 0.45);
    // dry spots and clover. From close by there are blades, and leaves that came down
    c = mix(c, c * vec3(1.42, 1.16, 0.8), 0.6 * smoothstep(0.62, 0.86, noise(g * 0.16 + 3.0) * 0.6 + noise(g * 0.9) * 0.4));
    c = mix(c, c * vec3(0.7, 0.86, 0.8), 0.7 * smoothstep(0.6, 0.8, noise(g * 0.33 + 31.0) * 0.65 + noise(g * 1.7 + 4.0) * 0.35));
    if (px < 0.3) {
      // short strokes that lie two ways
      vec2 u = vec2(dot(g, vec2(0.89, 0.45)), dot(g, vec2(-0.45, 0.89))), v = vec2(dot(g, vec2(0.6, -0.8)), dot(g, vec2(0.8, 0.6)));
      float blades = max(noise(u * vec2(34.0, 6.0)), noise(v * vec2(37.0, 7.0) + 19.0));
      c *= 1.0 + (blades - 0.62) * 0.75 * (1.0 - smoothstep(0.02, 0.16, px));
      c = mix(c, vec3(0.3, 0.2, 0.06), 0.8 * step(0.93, hash(floor(g * 2.2))) * step(length(fract(g * 2.2) - 0.5), 0.16) * (1.0 - smoothstep(0.05, 0.3, px)));
    }
    if (!lawn) c = vec3(0.4, 0.38, 0.35) * (0.9 + 0.22 * cloudy(g * 0.13)) * (1.0 - 0.35 * max(ruled(g.x, 12.0, 0.12, px), ruled(g.y, 12.0, 0.12, px)));`,
  earth: `
    c *= 0.8 + 0.4 * cloudy(g * 0.07);
    c *= 1.0 + (noise(g * 7.0) - 0.5) * 0.14 * (1.0 - smoothstep(0.06, 0.5, px));
    c = mix(c, vec3(0.2, 0.24, 0.1), smoothstep(0.52, 0.72, cloudy(g * 0.09 + 4.0)) * 0.35);`,
  brick: `
    if (up > 0.5) { c = uRoof * (0.84 + 0.3 * cloudy(g * 0.09)); }
    else {
      float row = floor(w.y / 0.2222), shift = mod(row, 2.0) * 0.3333;
      float near = 1.0 - smoothstep(0.05, 0.22, px);
      float gap = max(ruled(w.y, 0.2222, 0.034, px), ruled(w.x + shift + 0.1667, 0.6667, 0.034, px));
      c *= 0.88 + 0.24 * cloudy(w * 0.12) + near * 0.34 * (hash(vec2(floor((w.x + shift) / 0.6667), row)) - 0.5);
      c = mix(c, joint * 0.8, gap * near * 0.75);
      c *= 1.0 - 0.3 * ruled(vFloor.y * 11.0, 11.0, 0.55, px);
    }`,
  plaster: `
    if (up > 0.5) { c = uRoof * (0.84 + 0.3 * cloudy(g * 0.09)); }
    else {
      c *= 0.93 + 0.14 * cloudy(w * 0.1) - 0.05 * noise(vec2(w.x * 0.8, w.y * 0.05));
      c *= 1.0 - 0.34 * ruled(vFloor.y * 11.0, 11.0, 0.28, px) - 0.2 * ruled(w.x, panel, 0.12, px);
    }`,
  // plaster with a grain, and a light band at every floor in place of joints
  stucco: `
    if (up > 0.5) { c = uRoof * (0.84 + 0.3 * cloudy(g * 0.09)); }
    else {
      c *= 0.92 + 0.16 * cloudy(w * 0.16) - 0.04 * noise(vec2(w.x * 0.7, w.y * 0.05));
      c *= 1.0 + (noise(w * 7.0) - 0.5) * 0.16 * (1.0 - smoothstep(0.05, 0.35, px)) + (hash(floor(w * 26.0)) - 0.5) * 0.1 * (1.0 - smoothstep(0.02, 0.1, px));
      float band = ruled(vFloor.y * 11.0, 11.0, 0.9, px), under_ = ruled((vFloor.y + 0.052) * 11.0, 11.0, 0.22, px);
      c = mix(c, joint * (0.94 + 0.1 * cloudy(w * 0.3)), band * 0.85) * (1.0 - 0.25 * under_);
    }`,
  // bricks a foot long and 2 in high, each course a third further along than the one under it
  longbrick: `
    if (up > 0.5) { c = uRoof * (0.84 + 0.3 * cloudy(g * 0.09)); }
    else {
      float row = floor(w.y / 0.1667), shift = mod(row, 3.0) * 0.3333;
      float near = 1.0 - smoothstep(0.04, 0.18, px);
      float gap = max(ruled(w.y, 0.1667, 0.026, px), ruled(w.x + shift + 0.5, 1.0, 0.026, px));
      c *= 0.9 + 0.2 * cloudy(w * 0.1) + near * 0.42 * (hash(vec2(floor(w.x + shift), row)) - 0.5);
      c = mix(c, joint * 0.8, gap * near * 0.7);
      c *= 1.0 - 0.35 * ruled(vFloor.y * 11.0, 11.0, 0.22, px);
    }`,
  // rows of bumps, a little over 2 in apart
  bumps: `
    vec2 to = fract(g / 0.2) - 0.5;
    float near = 1.0 - smoothstep(0.03, 0.12, px), bump = smoothstep(0.3, 0.2, length(to));
    c *= 0.9 + 0.16 * cloudy(g * 0.2);
    c *= 1.0 + near * (0.12 * bump - 0.3 * smoothstep(0.12, 0.3, length(to - vec2(0.08, -0.08))) * (1.0 - bump) * smoothstep(0.44, 0.3, length(to)));`,
  paver: `
    c *= 0.86 + 0.28 * hash(floor(g * vec2(1.5, 3.0) + vec2(mod(floor(g.y * 3.0), 2.0) * 0.5, 0.0))) * (1.0 - smoothstep(0.1, 0.5, px)) + 0.1 * cloudy(g * 0.1);`,
  siding: `
    c *= 0.95 + 0.08 * cloudy(w * 0.2);
    if (up < 0.5) c *= 1.0 - 0.24 * ruled(w.y, 0.5, 0.06, px);`,
  shingle: `
    c *= 0.8 + 0.36 * cloudy(g * 0.35) + 0.2 * (hash(floor(vec2(g.x * 1.0, vAt.y * 2.2))) - 0.5) * (1.0 - smoothstep(0.2, 0.9, px));`,
  // sheets of metal with a rib where two meet, down the slope of the roof
  seam: `
    c *= 0.92 + 0.14 * cloudy(g * 0.12);
    c *= 1.0 - 0.34 * ruled(w.x, 1.6, 0.14, px) + 0.16 * ruled(w.x + 0.16, 1.6, 0.12, px);
    metal = 0.25;`,
  // the panes of a building that is drawn window by window
  sash: `
    c *= 0.3 + 0.16 * cloudy(g * 0.2);
    pane = 1.0;
    metal = 0.5;`,
  // no two leaves are quite as bright. From further away only the crown has its lighter and darker parts
  leaf: `
    c *= 0.82 + 0.4 * noise(vAt.xz * 0.35 + vAt.y * 0.3);
    #ifdef USE_ALPHAMAP
      c *= 0.42 + 0.78 * texture2D(alphaMap, vFloor).r;
    #endif`,
  bark: `
    c *= 0.7 + 0.6 * noise(vec2(w.x * 3.0 + g.x, vAt.y * 0.5));`,
  // where tires ran over it for years, the street shows through
  paint: `
    c *= 0.82 + 0.18 * cloudy(g * 1.1);
    float gone = smoothstep(0.52, 0.62, noise(g * 1.3) * 0.25 + noise(g * 6.1) * 0.35 + noise(g * 17.0) * 0.4) * (0.3 + 0.7 * smoothstep(0.35, 0.65, noise(g * 0.07)));
    c = mix(c, joint, 0.5 * gone * (1.0 - smoothstep(0.1, 0.7, px)) + 0.08);`,
  deck: `
    c *= 0.88 + 0.22 * cloudy((up > 0.5 ? g : w) * 0.12) - 0.05 * noise(vec2(w.x * 0.7, w.y * 0.07));
    if (up > 0.5) c *= 1.0 - 0.2 * max(ruled(g.x, 18.0, 0.1, px), ruled(g.y, 18.0, 0.1, px));`,
  // the smooth strips at the floor lines of a glass office
  panel: `
    if (up > 0.5) { c = uRoof * (0.84 + 0.3 * cloudy(g * 0.09)); }
    else c *= 0.95 + 0.08 * cloudy(w * 0.15);`,
  // the metal panels of a parking deck
  holes: `${HOLES}
    c *= 0.95 + 0.08 * cloudy(w * 0.15);`,
  stone: `
    c *= 0.9 + 0.2 * cloudy((up > 0.5 ? g : w) * 0.5) + (hash(floor((up > 0.5 ? g : w) * 22.0)) - 0.5) * 0.1 * (1.0 - smoothstep(0.02, 0.15, px));`,
  // A shop window or a door. vFloor: ft from its left side and above the sidewalk. vBay: its width, less than 0 for a door,
  // and its top. uShop: the ledge, the height of a door and the frame, in ft, and 1 for doors of glass
  glass: `
    vec3 store = toldStore(vBay.y);
    float wide = abs(vBay.x), top = store.x, out_ = abs(vFloor.x - wide * 0.5);
    bool door = vBay.x < 0.0;
    vec2 soft = max(fwidth(vFloor), vec2(1e-4));
    float fr = uShop.z, low = door ? 0.0 : uShop.x;
    // glass above and below the bar at the height of a door, with a bar up the middle
    float across = within(out_, fr * 0.5, wide * 0.5 - fr, soft.x);
    float light = within(vFloor.y, uShop.y + fr * 0.5, top - fr, soft.y), show = within(vFloor.y, low + fr, uShop.y - fr * 0.5, soft.y);
    vec3 frame = uFrame;
    pane = across * (light + show);
    float metal_ = 0.0;
    if (door && uShop.w > 0.5) {
      // two leaves of glass in a thin frame, with a bar for a handle on each
      pane = across * (light + within(vFloor.y, 0.25, uShop.y - fr * 0.5, soft.y));
      metal_ = within(out_, 0.25, 0.4, soft.x) * within(vFloor.y, 3.0, 4.2, soft.y);
      frame = mix(frame, uHandle, metal_);
      pane *= 1.0 - metal_;
    } else if (door) {
      // two leaves of wood, each with a tall pane, a closed foot and a handle by the middle
      float leaf = within(vFloor.y, 0.04, uShop.y - fr * 0.5, soft.y) * within(out_, 0.03, wide * 0.5 - fr, soft.x);
      pane = across * light + within(out_, 0.5, wide * 0.5 - fr - 0.45, soft.x) * within(vFloor.y, 1.5, uShop.y - fr * 0.5 - 0.5, soft.y);
      frame = mix(frame, uDoor * (0.8 + 0.4 * noise(vec2(vFloor.x * 14.0, vFloor.y * 0.9))), leaf);
      metal_ = within(out_, 0.2, 0.31, soft.x) * within(vFloor.y, 2.9, 4.5, soft.y);
      frame = mix(frame, uHandle, metal_);
    }
    c = mix(frame, c * (0.26 + 0.3 * vFloor.y / top), pane);
    rough = mix(mix(0.6, 0.35, metal_), rough, pane);
    metal = 0.62 * pane;
    // at night the shops are lit, and one sees into them
    if (uGlow > 0.0 && pane > 0.0) {
      vec3 ray = isOrthographic ? inverseTransformDirection(vec3(0.0, 0.0, -1.0), viewMatrix) : normalize(vAt - cameraPosition);
      totalEmissiveRadiance += room(vec2(vFloor.x, vFloor.y), vec3(dot(ray.xz, along), ray.y, max(0.02, -dot(ray, face))), wide, top, storeAt(store, vAt.xz - along * (vFloor.x - wide * 0.5)), store.y, px) * uGlow * pane;
    }`,
};

// parking is dark inside: its ceilings are too, or the light from the ground would make them bright
// and at night a dim, even light comes from them
SKIN.garage = `${SKIN.deck}
    if (face.y < -0.5) c *= 0.4;
    if (uGlow > 0.0) totalEmissiveRadiance += ${shine(NIGHT.deck)} * uGlow * (face.y < -0.5 ? vec3(1.0) : up > 0.5 ? 1.2 * c : 0.4 * c);`;
// the lamps behind them shine on both sides of the slats, and hardly on their edges
SKIN.slat = `
    if (uGlow > 0.0) totalEmissiveRadiance += ${shine(NIGHT.deck)} * uGlow * mix(0.04, 0.3, smoothstep(0.1, 0.5, abs(face.y)));`;
SKIN.slatmetal = `${SKIN.slat}
    c *= 0.94 + 0.1 * cloudy(w * 0.4);
    metal = 0.3;`;
// one of them with its light on
SKIN.sashlit = `${SKIN.sash}
    if (uGlow > 0.0) totalEmissiveRadiance += vec3(1.0, 0.72, 0.42) * ${num(NIGHT.home.bright)} * (0.75 + 0.5 * noise(w * 0.6 + g * 0.11)) * uGlow;`;
SKIN.hall = `
    if (uGlow > 0.0) totalEmissiveRadiance += ${shine(NIGHT.deck)} * uGlow * (face.y < -0.5 ? 1.0 : 0.35);`;

/**
 * The windows of a wall, over its brick or plaster. The settings are the ones in facade.js. vFloor.x counts windows along the
 * wall and vFloor.y goes from 0 to 1 up a floor. vBay: ft from one window to the next, and ft from floor to floor.
 */
const WINDOWS = {
  head: `
uniform vec4 uWin; // width, sill, height, and how far in the glass is
uniform vec4 uBar; // frame, panes, blinds, and how far the stone sill reaches past the window
uniform vec3 uGlass;
uniform vec3 uBlind;
uniform vec3 uClosed[3]; // the closed panes of a mosaic
${PANES}
varying float vHome; // a number of its own for each building, and 1 more for offices
/**
 * What comes out of a window at night. Homes are two windows wide and offices go on for four, so the lit ones come together.
 * which: the window. q: ft from the middle of it and up from the floor. eye: how what is further in seems to move. size: half
 * its width, its sill and its top.
 */
vec3 lights(vec2 which, vec2 q, vec2 eye, vec3 size, float blind, float blur) {
  float own = fract(vHome) * 97.0, office = step(1.0, vHome);
  float share = mix(mix(${num(NIGHT.home.share[0])}, ${num(NIGHT.home.share[1])}, fract(own * 1.7)), mix(${num(NIGHT.office.share[0])}, ${num(NIGHT.office.share[1])}, fract(own * 2.3)), office);
  vec2 home = vec2(floor(which.x / mix(2.0, 4.0, office)), which.y) + own;
  float who = hash(home + 7.7), one = hash(which + own + 3.1);
  float on = step(1.0 - share, who) * mix(step(0.22, one), 1.0, office);
  // warm in most homes, whiter in some and in offices
  float warm = hash(home + 21.3);
  vec3 tone = mix(mix(vec3(1.0, 0.58, 0.26), vec3(1.0, 0.76, 0.48), warm), vec3(0.94, 0.92, 0.82), office);
  float level = mix(${num(NIGHT.home.bright)} * (0.4 + 0.75 * hash(home + 4.9)), ${num(NIGHT.office.bright)} * (0.8 + 0.3 * warm), office);
  // brighter to the top, where the lamps are, and around the one that shows
  float up_ = clamp((q.y - size.y) / (size.z - size.y), 0.0, 1.0);
  vec2 at = q - eye * 5.0 - vec2((one - 0.5) * 2.4 * size.x, mix(size.y, size.z, 0.72));
  float lamp = exp(-dot(at, at) * 0.9);
  // curtains at the sides of some
  float curtain = step(0.45, fract(one * 7.3)) * (1.0 - office) * smoothstep(0.5, 0.62, abs(q.x) / size.x);
  float look = mix((0.55 + 0.5 * up_ + 1.1 * lamp * (1.0 - office)) * (1.0 - 0.42 * curtain) * (1.0 - 0.4 * blind), 0.85, blur);
  return tone * level * look * mix(on, share * 0.85, blur);
}`,
  body: `
    if (up < 0.5 && vBay.x > 0.0) {
      vec2 soft = max(fwidth(vFloor * vBay), vec2(1e-4)), at = vec2((fract(vFloor.x) - 0.5) * vBay.x, vFloor.y * vBay.y);
      // a window is never wider than the space from one to the next
      float half_ = min(uWin.x, vBay.x) * 0.5, low = uWin.y, high = min(uWin.y + uWin.z, vBay.y - 1.0);
      // too far away to tell them apart, a wall gets the mix of both
      float blur = smoothstep(0.3, 0.8, soft.x / vBay.x);
      float hole = mix(within(at.x, -half_, half_, soft.x), 2.0 * half_ / vBay.x, blur) * within(at.y, low, high, soft.y);
      // a stone sill
      float ledge = within(at.x, -half_ - uBar.w, half_ + uBar.w, soft.x) * within(at.y, low - 0.4, low, soft.y) * (1.0 - blur) * step(0.001, uBar.w);
      c = mix(c, mix(c, joint, 0.6) * 1.12, ledge);
      // the glass is behind the wall, so what shows in the opening depends on where one looks from
      vec3 eye = isOrthographic ? inverseTransformDirection(vec3(0.0, 0.0, 1.0), viewMatrix) : normalize(cameraPosition - vAt);
      vec2 q = at - vec2(dot(eye.xz, along), eye.y) * uWin.w / max(dot(eye, face), 0.2);
      float glass = mix(within(q.x, -half_, half_, soft.x), 0.75, blur) * within(q.y, low, high, soft.y);
      vec3 side = c * (q.y > high ? 0.3 : q.y < low ? 1.05 : 0.6);
      float pw = 2.0 * half_ / uBar.y, bar = abs(fract((q.x + half_) / pw + 0.5) - 0.5) * pw;
      float open = within(bar, uBar.x * 0.5, 1e3, soft.x) * within(q.x, -half_ + uBar.x, half_ - uBar.x, soft.x) * within(q.y, low + uBar.x, high - uBar.x, soft.y);
      open = mix(open, 0.8, blur);
      // the bars of a glass front are at the front of the wall, with the glass behind them
      vec4 pattern_ = panes(at, vBay, floor(vFloor.x), vAt.y - at.y, soft);
      if (uPanes > 0.5) {
        open = 1.0;
        glass = within(q.y, low, high, soft.y);
        hole = within(at.y, low, high, soft.y) * (1.0 - pattern_.x);
        if (uPanes > 1.5 && uPanes < 2.5) c *= mix(0.45, 1.0, pattern_.x);
      }
      // no two windows are the same: some darker, some with a blind partly down
      vec2 which = vec2(floor(vFloor.x) + floor(dot(along, vec2(7.0, 13.0)) + 0.5) * 31.0, floor(vAt.y - vFloor.y * vBay.y + 0.5));
      float a = hash(which + 0.5), b = hash(which + 17.3);
      vec3 pan = uGlass * mix(0.1 + 0.2 * a, 0.2, blur);
      float blind = step(a, uBar.z) * (1.0 - blur) * within(q.y, high - (high - low) * (0.25 + 0.55 * b), high, soft.y);
      pan = mix(pan, uBlind * 0.5, blind);
      pan *= 1.0 + 0.5 * pattern_.w * step(0.5, uPanes);
      pan = mix(pan, (pattern_.z < 0.5 ? uClosed[0] : pattern_.z < 1.5 ? uClosed[1] : uClosed[2]) * 0.8, pattern_.y);
      c = mix(c, mix(side, mix(uFrame, pan, open), glass), hole);
      pane = hole * glass * open;
      rough = mix(rough, 0.08, pane);
      metal = 0.55 * pane * (1.0 - 0.6 * blind) * (1.0 - pattern_.y);
      if (uGlow > 0.0) totalEmissiveRadiance += (1.0 - pattern_.y) * lights(which, q, vec2(dot(eye.xz, along), eye.y) / max(dot(eye, face), 0.25), vec3(half_, low, high), blind, blur) * uGlow * pane;
    }`,
};

/** The same openings on a parking floor, with a screen in them and a solid wall up to the height of a headlight. */
const PARKING = {
  head: `${WINDOWS.head}${SCREENS}
/** How much of the light behind the bars gets out between them. */
float gaps(vec2 p, vec2 soft) {
  float far = smoothstep(0.3, 0.7, soft.y / uPark.y), t = fract(p.y / uPark.y);
  if (uPark.x < 1.5) return (1.0 - bars(p.x, soft.x)) * (1.0 - bars(p.y, soft.y));
  if (uPark.x < 2.5) return mix(0.2 + 0.7 * smoothstep(0.2, 1.0, t), 0.5, far);
  return 0.75;
}`,
  body: `
    if (up < 0.5 && vBay.x > 0.0) {
      vec2 soft = max(fwidth(vFloor * vBay), vec2(1e-4)), at = vec2((fract(vFloor.x) - 0.5) * vBay.x, vFloor.y * vBay.y);
      float half_ = min(uWin.x, vBay.x) * 0.5, sill = uWin.y, low = max(sill, uPark.w), high = min(uWin.y + uWin.z, vBay.y - 1.0);
      float blur = smoothstep(0.3, 0.8, soft.x / vBay.x);
      float hole = mix(within(at.x, -half_, half_, soft.x), 2.0 * half_ / vBay.x, blur) * within(at.y, sill, high, soft.y);
      float ledge = within(at.x, -half_ - uBar.w, half_ + uBar.w, soft.x) * within(at.y, sill - 0.4, sill, soft.y) * (1.0 - blur) * step(0.001, uBar.w);
      c = mix(c, mix(c, joint, 0.6) * 1.12, ledge);
      vec3 eye = isOrthographic ? inverseTransformDirection(vec3(0.0, 0.0, 1.0), viewMatrix) : normalize(cameraPosition - vAt);
      vec2 q = at - vec2(dot(eye.xz, along), eye.y) * uWin.w / max(dot(eye, face), 0.2);
      float in_ = mix(within(q.x, -half_, half_, soft.x), 0.75, blur) * within(q.y, sill, high, soft.y);
      vec3 side = c * (q.y > high ? 0.3 : q.y < sill ? 1.05 : 0.6);
      // the frame, with a bar down the middle where the windows have one
      float pw = 2.0 * half_ / uBar.y, bar = abs(fract((q.x + half_) / pw + 0.5) - 0.5) * pw;
      float open = within(bar, uBar.x * 0.5, 1e3, soft.x) * within(q.x, -half_ + uBar.x, half_ - uBar.x, soft.x) * within(q.y, sill + uBar.x, high - uBar.x, soft.y) * (1.0 - within(q.y, low - uBar.x * 0.5, low + uBar.x * 0.5, soft.y) * step(sill + 0.1, low));
      open = mix(open, 0.8, blur);
      bool glassy = uPark.x > 2.5;
      vec3 closed = uBars * (glassy ? 0.5 : 0.75);
      vec3 pan = mix(filling(vec2(q.x, q.y - low), soft), closed, within(q.y, -1.0, low, soft.y));
      c = mix(c, mix(side, mix(uFrame, pan, open), in_), hole);
      float show = hole * in_ * open;
      // frosted glass mirrors no more than a soft shine
      pane = glassy ? 0.22 * show : 0.0;
      rough = mix(rough, glassy ? 0.3 : 0.6, show);
      metal = glassy ? 0.0 : 0.25 * show;
      // a dim, even light at night, a little brighter under the ceiling
      if (uGlow > 0.0) totalEmissiveRadiance += ${shine(NIGHT.deck)} * uGlow * show * gaps(vec2(q.x, q.y - low), soft) * step(low, q.y) * (0.75 + 0.5 * clamp((q.y - low) / (high - low), 0.0, 1.0));
    }`,
};

/** Townhouses: every house front has its own color and brick or plaster, in turns, and a line where it meets the next. */
const FRONTS = (n) => ({
  head: `
uniform vec3 uFront[${n}];
uniform vec3 uJoints[${n}];
uniform float uBricks[${n}];
uniform float uSeed; // so buildings side by side start with another front
uniform float uPair; // windows on one front`,
  body: `
    float front = vBay.x != 0.0 ? floor(vFloor.x / uPair + 1e-4) : 0.0;
    // by the count along the wall only, so the sides of an opening have the color of the front they are in
    float k = mod(front * 3.0 + uSeed, ${n}.0);
    float brick_ = uBricks[0];
    c = uFront[0];
    joint = uJoints[0];
    for (int i = 1; i < ${n}; i++)
      if (abs(k - float(i)) < 0.5) { c = uFront[i]; joint = uJoints[i]; brick_ = uBricks[i]; }
    if (brick_ > 0.5) {${SKIN.brick}
    } else {${SKIN.plaster}
    }
    if (up < 0.5 && vBay.x != 0.0) c *= 1.0 - 0.4 * ruled(w.x, abs(vBay.x) * uPair, 0.35, px);`,
});

const SHOP = `
uniform vec4 uShop; // the ledge, the height of a door, the frame, and 1 for doors of glass
uniform vec3 uDoor;
uniform vec3 uHandle;
${SHOP_LIGHT}
${TOLD}
// Small things inside, each on a sheet that stands so many ft behind the glass. q: where one looks through that sheet.
float round_(vec2 q, vec2 c, vec2 r) { return smoothstep(1.08, 0.92, length((q - c) / r)); }
float slab_(vec2 q, vec2 a, vec2 b) { return step(a.x, q.x) * step(q.x, b.x) * step(a.y, q.y) * step(q.y, b.y); }
float every(float x, float n) { return (fract(x / n) - 0.5) * n; }
/** One of six bright colors. */
vec3 bright(float n) { return 0.5 + 0.5 * cos(6.283 * (floor(fract(n) * 6.0) / 6.0 + vec3(0.0, 0.33, 0.67))); }

/** Shelves with goods on them, up a wall that is s ft along. tone: which colors and things. */
vec3 shelves(vec3 wall, float s, float y, float tone) {
  float row = floor(y / 1.55), in_ = fract(y / 1.55) * 1.55, n = floor(s / 0.62 + row * 0.37), kind = hash(vec2(n, row + floor(tone * 40.0)));
  // goods of different heights on shelves up to 6 ft, some of them empty. Each shelf keeps the light off the back of the one under it
  vec3 goods = mix(vec3(0.46, 0.2, 0.1), mix(vec3(0.62, 0.48, 0.28), mix(vec3(0.16, 0.27, 0.28), vec3(0.7, 0.64, 0.54), step(0.7, fract(kind * 6.3))), step(0.55, fract(kind * 5.1))), step(0.3, fract(kind * 3.7)));
  float full = step(in_, 0.4 + 0.8 * fract(kind * 9.1)) * step(0.16, kind) * step(0.1, in_) * step(1.0, row);
  vec3 shelf = mix(wall * 0.4 * (0.5 + 0.6 * (1.0 - in_ / 1.55)), goods * (0.5 + 0.45 * smoothstep(0.0, 1.2, in_)), full);
  return mix(shelf, vec3(0.5, 0.33, 0.19), step(in_, 0.1) * step(1.0, row));
}
/** A restaurant: panels of wood, framed pictures over them, and a bright opening to the kitchen in the back. */
vec3 diningWall(vec3 wall, float s, float y, float tone, bool back, float near) {
  vec3 c = mix(wall * 1.15, vec3(0.3, 0.16, 0.09) * (0.8 + 0.3 * step(0.06, abs(every(s, 1.4)))), step(y, 3.4));
  c = mix(c, vec3(0.44, 0.27, 0.15), step(abs(y - 3.4), 0.1));
  float n = floor(s / 4.5), f = hash(vec2(n, floor(tone * 50.0)));
  vec2 q = vec2(every(s, 4.5), y - 5.7), h = vec2(0.7 + 0.7 * f, 0.7 + 0.5 * fract(f * 7.0));
  float frame = slab_(q, -h, h), art = slab_(q, -h + 0.14, h - 0.14);
  c = mix(c, mix(vec3(0.12, 0.08, 0.05), mix(vec3(0.72, 0.62, 0.46), bright(f * 3.0) * 0.55 + 0.1, step(0.0, sin(q.x * 3.0 + f * 9.0) + q.y * 2.0)), art), frame * near);
  if (back) {
    float k = abs(every(s + tone * 13.0, 26.0));
    c = mix(c, vec3(0.16, 0.15, 0.14), step(k, 4.6) * step(3.4, y) * step(y, 7.2));
    c = mix(c, vec3(1.5, 1.4, 1.2) * (0.75 + 0.25 * step(0.1, abs(every(y, 1.1)))), step(k, 4.3) * step(3.6, y) * step(y, 7.0));
    c = mix(c, vec3(0.3, 0.3, 0.3), step(k, 4.3) * step(3.6, y) * step(y, 4.1 + 0.7 * hash(vec2(floor(s / 0.9), 5.0))) * near);
  }
  return c;
}
/** A bar: dark walls, and in the back three lit shelves with bottles. */
vec3 barWall(vec3 wall, float s, float y, float tone, bool back, float near) {
  vec3 c = wall * vec3(0.2, 0.15, 0.17), shine = mix(vec3(1.5, 0.72, 0.24), vec3(0.35, 1.05, 1.15), step(0.62, fract(tone * 9.0)));
  if (!back) return mix(c, shine * 0.5, smoothstep(0.5, 0.0, abs(y - 8.2)) * 0.5);
  float row = floor((y - 3.9) / 1.35), in_ = fract((y - 3.9) / 1.35) * 1.35, n = floor(s / 0.42), kind = hash(vec2(n, row + 7.0)), x = abs(every(s, 0.42)), tall = 0.62 + 0.45 * fract(kind * 7.0);
  float on = step(3.9, y) * step(y, 7.95) * step(0.3, abs(every(s, 9.0)));
  vec3 glassy = mix(vec3(0.5, 0.2, 0.05), mix(vec3(0.08, 0.34, 0.16), mix(vec3(0.75, 0.72, 0.6), vec3(0.55, 0.06, 0.08), step(0.75, kind)), step(0.5, fract(kind * 5.0))), step(0.45, kind));
  // a bottle has a neck
  float bottle = step(in_, tall) * step(x, in_ > tall * 0.66 ? 0.055 : 0.15) * step(0.08, in_) * step(0.1, kind);
  vec3 shelf = mix(shine * (0.5 + 0.8 * exp(-in_ * 1.6)), glassy * 1.1, mix(0.4, bottle, near));
  return mix(c, mix(shelf, vec3(0.1, 0.06, 0.04), step(in_, 0.08)), on);
}
/** A place for games: dark walls with strips of colored light, machines with lit screens in the back, and boxes of games on the sides. */
vec3 gamesWall(float s, float y, float tone, bool back, float near) {
  vec3 a = vec3(0.1, 0.75, 1.3), b = vec3(1.25, 0.18, 0.9), c = vec3(0.04, 0.035, 0.09);
  c += mix(a, b, 0.5 + 0.5 * sin(s * 0.16 + tone * 20.0)) * (0.85 * exp(-abs(y - 8.4) * 2.8) + 0.05);
  if (!back) {
    float row = floor(y / 1.3), in_ = fract(y / 1.3) * 1.3, kind = hash(vec2(floor(s / 0.5), row + 3.0));
    vec3 box = mix(vec3(0.3), bright(kind * 5.0 + 0.1), 0.7) * (0.22 + 0.24 * step(0.35, in_));
    return mix(c, mix(vec3(0.03), mix(vec3(0.2), box, near), step(in_, 0.95) * step(0.12, kind)), step(y, 6.5) * step(1.0, row));
  }
  float n = floor(s / 2.9), kind = hash(vec2(n, floor(tone * 30.0))), x = every(s, 2.9);
  vec2 dot_ = floor(vec2(x, y) * 5.0);
  vec3 glow_ = bright(kind * 4.0), body = mix(vec3(0.05), glow_ * 0.28, step(0.5, fract(kind * 11.0)));
  float screen = slab_(vec2(x, y), vec2(-0.85, 3.5), vec2(0.85, 5.0));
  vec3 play = mix(vec3(0.02, 0.03, 0.12), bright(hash(dot_ + n)), step(0.66, hash(dot_ * 1.7 + n))) * 1.7;
  vec3 m = mix(body, mix(glow_ * 0.6, play, near), screen);
  m = mix(m, glow_ * 1.7 + 0.25, slab_(vec2(x, y), vec2(-1.05, 5.5), vec2(1.05, 6.3)));
  m = mix(m, vec3(0.5), slab_(vec2(x, y), vec2(-1.05, 2.9), vec2(1.05, 3.1)));
  return mix(c, m, step(abs(x), 1.2) * step(y, 6.5));
}
/**
 * The room behind the glass of a shop at night, with lamps on the ceiling and what is laid out in the window. at: where one
 * looks through the glass. ray: along it, up and in. mid: the middle of the window, so each shop has colors of its own. kind:
 * one of ROOMS in stores.js.
 */
vec3 room(vec2 at, vec3 ray, float wide, float top, vec2 mid, float kind, float px) {
  bool food = kind > 0.5 && kind < 1.5, bar = kind > 1.5 && kind < 2.5, games = kind > 2.5;
  float high = top + 1.4, deep = ${num(NIGHT.shop.room)};
  vec2 side = vec2(-3.5, wide + 3.5);
  vec3 r = vec3(abs(ray.x) < 1e-3 ? 1e-3 : ray.x, abs(ray.y) < 1e-3 ? 1e-3 : ray.y, ray.z);
  vec3 to = vec3(((r.x > 0.0 ? side.y : side.x) - at.x) / r.x, ((r.y > 0.0 ? high : 0.0) - at.y) / r.y, deep / r.z);
  float t = min(to.x, min(to.y, to.z));
  vec3 p = vec3(at, 0.0) + r * t;
  // from far away the small things would only flicker
  float near = 1.0 - smoothstep(0.08, 0.35, px), tone = noise(mid * 0.045 + 11.0);
  vec3 wall = mix(vec3(0.58, 0.4, 0.25), mix(vec3(0.27, 0.36, 0.33), vec3(0.6, 0.5, 0.4), smoothstep(0.45, 0.55, tone)), smoothstep(0.3, 0.4, tone));
  vec3 c;
  if (t == to.y) {
    vec2 l = (fract(vec2(p.x / 4.5 + 0.5, p.z / 5.0)) - 0.5) * vec2(4.5, 5.0);
    float pool = exp(-dot(l, l) * 0.3);
    // lamps in rows on the ceiling, and planks on the floor with the light of the lamps on them
    c = r.y > 0.0 ? vec3(0.2) + 0.24 * pool + 3.0 * exp(-dot(l, l) * 6.0) : vec3(0.3, 0.19, 0.11) * (0.7 + 0.75 * pool) * (0.85 + 0.3 * hash(vec2(floor(p.x * 1.6), 3.0)) * near);
    if (food && r.y < 0.0) c = mix(c, mix(vec3(0.11, 0.1, 0.1), vec3(0.62, 0.56, 0.46), mix(0.5, mod(floor(p.x / 1.5) + floor(p.z / 1.5), 2.0), near)) * (0.55 + 0.6 * pool), step(0.5, fract(tone * 23.0)));
    if (bar) c *= r.y > 0.0 ? 0.3 : 0.55;
    if (games) c = r.y > 0.0 ? vec3(0.02, 0.02, 0.05) : mix(vec3(0.035, 0.03, 0.09), bright(hash(floor(p.xz * 2.2)) * 3.0) * 0.22, step(0.86, hash(floor(p.xz * 2.2) + 9.0)) * near) + vec3(0.1, 0.02, 0.12) * pool;
  } else {
    bool back = t == to.z;
    float s = back ? p.x : p.z + 40.0, l = (fract(s / 4.5 + 0.5) - 0.5) * 4.5, down = high - p.y;
    // each lamp throws a soft arch of light down the wall
    float arch = exp(-l * l / (0.7 + down * 0.55)) * exp(-down * 0.16);
    if (food) c = diningWall(wall, s, p.y, tone, back, near) * (0.5 + 0.8 * arch);
    else if (bar) c = barWall(wall, s, p.y, tone, back, near);
    else if (games) c = gamesWall(s, p.y, tone, back, near);
    else {
      c = wall * (0.34 + 1.05 * arch);
      c = mix(c, mix(wall * 0.42, shelves(wall, s, p.y, tone), near) * (0.75 + 0.5 * arch), step(p.y, 6.3) * step(0.2, tone));
    }
    if (!back) c *= 0.8;
  }
  c *= 1.0 - 0.28 * clamp(p.z / deep, 0.0, 1.0);
  float in_ = t * r.z; // ft to what is seen so far, straight in
  vec2 w;
  if (bar) {
    // the bar from wall to wall, its stools, and the small lamps over it
    w = at + r.xy * (10.0 / r.z);
    if (in_ > 10.0 && w.y < 3.7 && w.y > 0.0) c = w.y > 3.45 ? vec3(0.85, 0.5, 0.24) : vec3(0.2, 0.09, 0.05) * (0.8 + 0.5 * step(0.08, abs(every(w.x, 2.2)))) + vec3(0.5, 0.24, 0.07) * exp(-(3.45 - w.y) * 2.4);
    w = at + r.xy * (8.4 / r.z);
    float x = every(w.x, 2.5), stool = (in_ > 8.4 && w.x > side.x + 1.0 && w.x < side.y - 1.0 ? 1.0 : 0.0) * near;
    c = mix(c, vec3(0.34, 0.08, 0.06), stool * slab_(vec2(x, w.y), vec2(-0.6, 2.4), vec2(0.6, 2.7)));
    c = mix(c, vec3(0.05), stool * max(slab_(vec2(x, w.y), vec2(-0.06, 0.1), vec2(0.06, 2.4)), slab_(vec2(x, w.y), vec2(-0.45, 0.9), vec2(0.45, 1.0))));
    w = at + r.xy * (9.6 / r.z);
    vec2 l = vec2(every(w.x, 3.2), w.y - 6.9);
    if (in_ > 9.6) c += vec3(1.0, 0.62, 0.26) * (2.6 * round_(l, vec2(0.0), vec2(0.3)) + 0.34 * exp(-dot(l, l) * 1.1));
    // a ring and a glass of neon in the window
    w = at + r.xy * (0.7 / r.z) - vec2(wide * (0.3 + 0.4 * fract(tone * 31.0)), top * 0.66);
    vec3 neon = mix(vec3(1.5, 0.2, 0.55), vec3(0.2, 1.1, 1.5), step(0.5, fract(tone * 47.0)));
    float ring = abs(length(w) - 1.15), cup = max(abs(abs(w.x) - max(0.0, w.y + 0.1)) - 0.0, step(0.62, w.y) * 9.0 + step(w.y, -0.1) * 9.0), stem = max(abs(w.x), max(w.y + 0.1, -w.y - 0.7) * 9.0);
    c += neon * (2.0 * smoothstep(0.09, 0.03, ring) + 0.3 * exp(-ring * 3.0)) + vec3(1.5, 1.1, 0.5) * 1.6 * smoothstep(0.08, 0.02, min(cup, stem)) * near;
    return c * shopLight(mid) * ${num(NIGHT.shop.bright)};
  }
  if (games) {
    // a table with two screens that stand back to back, and boxes laid out in the window
    w = at + r.xy * (6.0 / r.z);
    float x = every(w.x + tone * 9.0, 7.5), n = floor((w.x + tone * 9.0) / 7.5);
    if (in_ > 6.0) {
      c = mix(c, vec3(0.13, 0.12, 0.2), max(slab_(vec2(x, w.y), vec2(-2.6, 2.3), vec2(2.6, 2.5)), max(slab_(vec2(x, w.y), vec2(-2.5, 0.0), vec2(-2.35, 2.3)), slab_(vec2(x, w.y), vec2(2.35, 0.0), vec2(2.5, 2.3)))));
      vec2 q = vec2(abs(x) - 1.25, w.y - 3.5);
      c = mix(c, vec3(0.02), slab_(q, vec2(-1.1, -0.72), vec2(1.1, 0.72)));
      vec2 d = floor(q * 6.0);
      c = mix(c, mix(bright(hash(vec2(n, 2.0))) * 0.9, mix(vec3(0.05, 0.1, 0.3), bright(hash(d + n * 3.0 + sign(x))), step(0.6, hash(d * 1.3 + n))) * 1.5, near), slab_(q, vec2(-1.0, -0.62), vec2(1.0, 0.62)));
    }
    w = at + r.xy * (1.4 / r.z);
    float item = floor(w.x / 0.95), lot = hash(vec2(item, floor(tone * 60.0) + 4.0)), tall = 0.7 + 0.8 * fract(lot * 5.0);
    c = mix(c, mix(vec3(0.3), bright(lot * 7.0), 0.6) * (0.2 + 0.25 * step(tall * 0.45, w.y - uShop.x)), step(0.3, lot) * slab_(vec2(every(w.x, 0.95), w.y - uShop.x), vec2(-0.38, 0.0), vec2(0.38, tall)) * step(0.2, w.x) * step(w.x, wide - 0.2) * near);
    return c * mix(vec3(1.0), shopLight(mid), 0.5) * ${num(NIGHT.shop.bright)};
  }
  if (food) {
    // two rows of tables with a cloth on some, chairs on both sides, a candle, and a shade that hangs over each
    for (int k = 1; k >= 0; k--) {
      float d = k == 1 ? 9.5 : 3.6, n = 6.4;
      if (in_ < d) continue;
      w = at + r.xy * (d / r.z);
      float x = every(w.x + float(k) * 3.0 + tone * 11.0, n), cloth = step(0.5, fract(tone * 29.0));
      vec2 q = vec2(abs(x), w.y);
      vec3 seat = mix(vec3(0.3, 0.14, 0.07), vec3(0.16, 0.26, 0.25), step(0.5, fract(tone * 37.0)));
      c = mix(c, seat, max(slab_(q, vec2(1.55, 1.45), vec2(2.35, 1.65)), max(slab_(q, vec2(2.2, 0.0), vec2(2.35, 3.1)), slab_(q, vec2(1.55, 0.0), vec2(1.65, 1.5))) * near));
      c = mix(c, vec3(0.1, 0.07, 0.05), slab_(q, vec2(0.0), vec2(0.09, 2.4)));
      c = mix(c, mix(vec3(0.5, 0.31, 0.17), vec3(0.5, 0.45, 0.37) * (0.75 + 0.25 * smoothstep(1.6, 2.5, w.y)), cloth), slab_(q, vec2(0.0, 2.42 - 0.75 * cloth), vec2(1.45, 2.56)));
      c = mix(c, vec3(0.62), near * slab_(vec2(abs(q.x - 0.8), w.y), vec2(0.0, 2.56), vec2(0.36, 2.64)));
      c += vec3(1.3, 0.8, 0.35) * (1.4 * round_(vec2(x, w.y), vec2(0.0, 2.86), vec2(0.09, 0.22)) * near + 0.16 * exp(-dot(vec2(x, w.y - 2.9), vec2(x, w.y - 2.9)) * 1.6));
      // the shade, open at the bottom
      vec2 l = vec2(x, w.y - (top - 2.6));
      c = mix(c, vec3(0.05), step(abs(l.x), 0.05) * step(0.3, l.y) * near);
      c = mix(c, mix(vec3(0.55, 0.12, 0.07), vec3(0.14, 0.2, 0.19), step(0.5, fract(tone * 41.0))), step(0.0, l.y) * step(l.y, 0.62) * step(abs(l.x), 0.85 - l.y * 1.05));
      c += vec3(1.0, 0.86, 0.6) * (2.4 * step(abs(l.x), 0.7) * step(-0.14, l.y) * step(l.y, 0.0) + 0.3 * exp(-dot(l, l) * 0.6) * step(l.y, 0.0));
    }
    return c * shopLight(mid) * ${num(NIGHT.shop.bright)};
  }
  // a counter 9 ft in
  w = at + r.xy * (9.0 / r.z);
  float from = mix(-2.0, wide * 0.4, fract(tone * 17.0));
  if (in_ > 9.0 && w.y < 3.4 && w.x > from && w.x < from + 7.0) c = w.y > 3.2 ? vec3(0.62, 0.45, 0.28) : vec3(0.24, 0.14, 0.08) * (0.7 + 0.15 * w.y);
  // lamps that hang 5 ft in
  w = at + r.xy * (5.0 / r.z);
  float l = (fract(w.x / 4.5 + 0.5) - 0.5) * 4.5, up = w.y - (top - 1.9);
  if (tone > 0.38 && in_ > 5.0 && w.x > -1.0 && w.x < wide + 1.0) {
    c = mix(c, vec3(0.05), step(abs(l), 0.05) * step(0.3, up) * near);
    c += vec3(1.0, 0.9, 0.72) * (2.4 * smoothstep(0.42, 0.34, length(vec2(l, up * 1.25))) + 0.3 * exp(-(l * l + up * up) * 0.7));
  }
  // what is laid out in the window, lower than the eyes
  w = at + r.xy * (1.6 / r.z);
  float item = floor(w.x / 1.5), lot = hash(vec2(item, floor(tone * 60.0))), mid_ = (fract(w.x / 1.5) - 0.5) * 1.5, tall = 0.35 + 1.15 * lot * lot;
  // round shapes: jars, loaves, hats
  float thing = smoothstep(0.03, -0.03, length(vec2(mid_ / (0.3 + 0.3 * fract(lot * 13.0)), max(0.0, w.y - uShop.x) / tall)) - 1.0) * step(0.25, lot) * step(0.0, w.x) * step(w.x, wide) * step(uShop.x, w.y);
  c = mix(c, mix(vec3(0.5, 0.25, 0.12), mix(vec3(0.2, 0.26, 0.22), vec3(0.7, 0.6, 0.45), step(0.6, fract(lot * 7.0))), step(0.4, fract(lot * 4.3))) * (0.45 + 0.4 * (w.y - uShop.x) / tall), thing * near);
  if (w.y < uShop.x) c = mix(c, vec3(0.4, 0.27, 0.16), near * step(uShop.x - 0.14, w.y));
  return c * shopLight(mid) * ${num(NIGHT.shop.bright)};
}`;

function build(kind, color, { joint, side, ghost, windows, pattern, shop, fronts, park, seed = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color).convertSRGBToLinear(),
    roughness: ROUGH[kind] ?? 0.96,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    ...(side && { side }),
    ...(ghost && { transparent: true, opacity: ghost }),
  });
  const uJoint = { value: new THREE.Color(joint || color).convertSRGBToLinear() },
    w = windows,
    bays = w || shop || kind === 'holes', // it knows where the windows of its wall are, or the edges of a panel
    lin = (c) => new THREE.Color(c).convertSRGBToLinear(),
    own = shop
      ? { uShop: { value: new THREE.Vector4(shop.seat, shop.tall, shop.frame, shop.glassDoors ? 1 : 0) } }
      : w && {
          uWin: { value: new THREE.Vector4(w.w, w.sill, w.h, w.set) },
          uBar: { value: new THREE.Vector4(w.frame, w.panes, w.blinds, w.sills) },
          uPanes: { value: Math.max(0, PATTERNS.indexOf(pattern)) },
          uClosed: { value: PALETTE.mosaic.map(lin) },
          ...(fronts && {
            uFront: { value: fronts.map((f) => lin(f.color)) },
            uJoints: { value: fronts.map((f) => lin(f.joint || f.color)) },
            uBricks: { value: fronts.map((f) => (f.kind === 'brick' ? 1 : 0)) },
            uSeed: { value: seed },
            uPair: { value: w.pair || 1 },
          }),
        },
    many = fronts && FRONTS(fronts.length),
    openings = park ? PARKING : WINDOWS;
  if (park)
    Object.assign(own, {
      uPark: { value: new THREE.Vector4(FILL[park.fill], park.every, park.wide, STYLES.common.deck.base) },
      uBars: { value: lin(PALETTE.screens[park.fill]) },
      uDark: { value: lin(PALETTE.screens.dark) },
    });
  m.customProgramCacheKey = () => `merrick ${kind}${w ? ' with windows' : ''}${park ? ' for cars' : ''}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uJoint }, own);
    s.vertexShader = `varying vec3 vAt;\nvarying vec2 vFloor;\n${bays ? 'attribute vec2 bay;\nvarying vec2 vBay;\n' : ''}${w ? 'attribute float home;\nvarying float vHome;\n' : ''}${s.vertexShader}`.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec4 atW = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        atW = instanceMatrix * atW;
      #endif
      vAt = (modelMatrix * atW).xyz;
      vFloor = uv;
      ${bays ? 'vBay = bay;' : ''}
      ${w ? 'vHome = home;' : ''}`,
    );
    // the sun behind a leaf comes through it, warmer than it is
    if (kind === 'leaf')
      s.fragmentShader = s.fragmentShader.replace(
        '#include <lights_physical_pars_fragment>',
        `#include <lights_physical_pars_fragment>
        uniform float uLeaf;
        void throughLeaf(const in IncidentLight l, const in GeometricContext g, const in PhysicalMaterial m, inout ReflectedLight r) {
          RE_Direct_Physical(l, g, m, r);
          float behind = max(0.0, -dot(g.normal, l.direction)), toward = pow(max(0.0, -dot(g.viewDir, l.direction)), 3.0);
          r.directDiffuse += l.color * m.diffuseColor * vec3(1.15, 1.08, 0.55) * uLeaf * (0.35 * behind + 0.9 * toward);
        }
        #undef RE_Direct
        #define RE_Direct throughLeaf`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}${bays ? 'varying vec2 vBay;' : ''}${w ? openings.head : ''}${shop ? SHOP : ''}${many ? many.head : ''}`)
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        float pane = 0.0;
        {
          vec3 face = normalize(cross(dFdx(vAt), dFdy(vAt)));
          float up = abs(face.y), px = length(fwidth(vAt)) * 0.6;
          // along the design's streets
          vec2 g = vec2(vAt.x * uTurn.x - vAt.z * uTurn.y, -vAt.x * uTurn.y - vAt.z * uTurn.x);
          vec2 along = normalize(vec2(-face.z, face.x) + 1e-5);
          vec2 w = vec2(dot(vAt.xz, along), vAt.y);
          vec3 c = diffuseColor.rgb, joint = uJoint;
          float rough = roughnessFactor, metal = 0.0;
          ${w ? 'if (vBay.x != 0.0) w.x = vFloor.x * abs(vBay.x); // from the start of the wall' : ''}
          // the panels of a plaster wall meet every 12 ft, or halfway between windows
          float panel = ${w ? 'vBay.x != 0.0 ? abs(vBay.x) : ' : ''}12.0;
          ${many ? many.body : SKIN[kind]}
          ${w ? openings.body : ''}
          diffuseColor.rgb = c;
          roughnessFactor = rough;
          metalnessFactor = metal;
        }`,
      )
      // only glass mirrors the sky. The light of the sky on everything else comes from its own lamps
      .replace(
        '#include <lights_fragment_maps>',
        `#include <lights_fragment_maps>
        #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
          iblIrradiance = vec3(0.0);
          radiance *= pane;
        #endif
        ${addLamps('vAt', kind === 'leaf' ? '1.0' : '0.0', kind === 'asphalt' && 'vec3(0.0, 1.0, 0.0)')}`,
      )
      .replace(
        '#include <fog_fragment>',
        'gl_FragColor.rgb = hazy(gl_FragColor.rgb, vAt);',
      );
  };
  m.userData.keep = true; // shared, so it outlives the shapes it is on
  return m;
}

const made = new Map();
let seen = null; // what glass mirrors
/** The material of a surface by its name. Names without a color of their own here are plain, in the app's color for them. */
export function skin(name, { side, transparent, opacity = 0.8 } = {}) {
  const key = [name, side || 0, transparent ? opacity : 0].join();
  if (!made.has(key)) {
    const [, kind, of, n] = /^(face|park) (\w+) (\d)$/.exec(name) || [],
      style = kind && STYLES[of],
      park = kind === 'park' && style.park,
      walls = style && PALETTE[style.colors],
      shop = STYLES[/^glass (\w+)$/.exec(name)?.[1]]?.shop;
    let m;
    if (style?.colors === 'fronts') m = build('fronts', '#ffffff', { side, ghost: transparent && opacity, windows: style.window, fronts: walls, seed: +n, park });
    else if (typeof walls === 'string') m = build('panel', walls, { side, ghost: transparent && opacity, windows: style.window, pattern: park ? undefined : style.pattern, park });
    else if (walls) m = build(walls[n].kind, walls[n].color, { joint: walls[n].joint, side, ghost: transparent && opacity, windows: style.window, park });
    else if (shop) m = build('glass', PALETTE.glass, { side, ghost: transparent && opacity, shop });
    else if (name.startsWith('leaf')) m = build('leaf', PALETTE.leaf[name[4] || 0], { side });
    else if (name === 'trunk') m = build('bark', PALETTE.trunk);
    else if (PALETTE[name]) m = build(KIND[name] || 'plain', PALETTE[name], { joint: PALETTE.joint[name], side, ghost: transparent && opacity });
    else m = build('plain', `#${DAY[name].getHexString()}`, { side, ghost: transparent && opacity });
    if (GLASS.test(key)) m.envMap = seen;
    made.set(key, m);
  }
  return made.get(key);
}
const colorsOf = (style, id) => {
  const walls = PALETTE[STYLES[style].colors];
  return `${style} ${Array.isArray(walls) ? id % walls.length : 0}`;
};
/** The face of a building: the windows and the colors of its style, taking turns so it is not the same as its neighbors. */
export const faceOf = (b, l) => `face ${colorsOf(styleOf(b, l), b.id)}`;
/** The same for a parking floor that looks like the building of that number. */
export const parkFace = ({ style, seed }) => `park ${colorsOf(style, seed)}`;
/** The glass of its shops, with their doors. A style without shops of its own has the common ones. */
export const glassOf = (b, l) => `glass ${STYLES[styleOf(b, l)].shop ? styleOf(b, l) : 'common'}`;

const GLASS = /^(glass|face|park|pool|civic-(pane|lit|smoke))/;
/** Every glass surface mirrors this. */
export function mirror(texture) {
  seen = texture;
  for (const m of [...others, ...[...made].filter(([k]) => GLASS.test(k)).map(([, m]) => m)]) ((m.envMap = texture), (m.needsUpdate = true));
}
const others = new Set();
/** Lets a material that is not one of these mirror the same, for as long as it is there. */
export function mirrors(m) {
  m.envMap = seen;
  others.add(m);
  m.addEventListener('dispose', () => others.delete(m));
  return m;
}

// What surfaces are made of in the Render look: asphalt, concrete, grass, brick, plaster and glass. The patterns are drawn
// by the graphics card from where a point is, so they keep their real size on every building and fade out far away.
import THREE from '../three-global.js';
import { DAY } from '../scene/materials.js';
import { STYLES, styleOf } from './facade.js';
import { HOLES } from './holes.js';
import { glow } from './night.js';
import { FILL, SCREENS } from './screens.js';
import { PALETTE } from './palette.js';

const KIND = { road: 'asphalt', bike: 'asphalt', lots: 'asphalt', paving: 'concrete', brick: 'paver', grass: 'grass', land: 'grass', open: 'earth', far: 'far', 'paint-white': 'paint', 'paint-yellow': 'paint', concrete: 'garage', now: 'plaster', house: 'siding', 'house-b': 'siding', 'house-c': 'siding', 'house-d': 'siding', pool: 'water', roof: 'shingle', 'roof-b': 'shingle', unit: 'deck', rail3d: 'deck', stone: 'stone', deckfloor: 'garage', deckbrick: 'brick', deckstone: 'stone', deckfin: 'bark', 'deckfin-b': 'bark', deckplanter: 'siding', deckpanel: 'holes', 'deckpanel-b': 'holes', deckbase: 'garage', deckleaf0: 'leaf', deckleaf1: 'leaf', deckleaf2: 'leaf' };
const ROUGH = { glass: 0.07, asphalt: 0.92, paint: 0.7, panel: 0.55, holes: 0.5 };

/** Shared by every skin, and set in render.js. turn: the design's streets. haze: how fast things fade with distance. */
export const shared = {
  uSky: { value: null },
  uTurn: { value: new THREE.Vector2(1, 0) },
  uHaze: { value: 0 },
  uRoof: { value: new THREE.Color() },
  uFrame: { value: new THREE.Color() },
  uGlass: { value: new THREE.Color() },
  uBlind: { value: new THREE.Color() },
  uDoor: { value: new THREE.Color() },
  uHandle: { value: new THREE.Color() },
  uGlow: glow,
};

const COMMON = `
varying vec3 vAt;
varying vec2 vFloor;
uniform sampler2D uSky;
uniform vec2 uTurn;
uniform float uHaze;
uniform vec3 uRoof;
uniform vec3 uFrame;
uniform vec3 uJoint;
uniform float uGlow;
float hash(vec2 p) { p = fract(mod(p, 289.0) * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float cloudy(vec2 p) { return 0.5 * noise(p) + 0.25 * noise(p * 2.03 + 7.1) + 0.125 * noise(p * 4.1 + 3.7) + 0.0625 * noise(p * 8.3); }
// 1 on a line every "size", "wide" across, and softer where a pixel covers more of it
float ruled(float x, float size, float wide, float px) {
  float d = abs(fract(x / size + 0.5) - 0.5) * size;
  return (1.0 - smoothstep(wide * 0.5 - px * 0.5, wide * 0.5 + px * 0.5 + 0.001, d)) * min(1.0, wide / max(px, 0.001)) * (1.0 - smoothstep(size * 0.35, size, px));
}
// how much of a pixel "soft" wide at x lies between a and b
float within(float x, float a, float b, float soft) { return clamp((min(x + soft * 0.5, b) - max(x - soft * 0.5, a)) / soft, 0.0, 1.0); }
vec3 skyIn(vec3 d) { return texture2D(uSky, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5)).rgb; }
`;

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
  concrete: `
    c *= 0.9 + 0.22 * cloudy(g * 0.13) + 0.06 * hash(floor(g / 5.0));
    c *= 1.0 + (noise(g * 9.0) - 0.5) * 0.08 * (1.0 - smoothstep(0.05, 0.4, px));
    if (up > 0.5) c *= 1.0 - 0.42 * max(ruled(g.x, 5.0, 0.09, px), ruled(g.y, 5.0, 0.09, px));`,
  grass: `
    float tuft = noise(g * 2.3) * 0.5 + noise(g * 6.1) * 0.5;
    c *= 0.74 + 0.5 * cloudy(g * 0.045) + 0.24 * (tuft - 0.5) * (1.0 - smoothstep(0.2, 1.6, px));
    c = mix(c, c * vec3(1.16, 1.04, 0.72), noise(g * 0.021 + 9.0) * 0.45);`,
  far: `
    c *= 0.62 + 0.7 * cloudy(g * 0.012);`,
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
  paver: `
    c *= 0.86 + 0.28 * hash(floor(g * vec2(1.5, 3.0) + vec2(mod(floor(g.y * 3.0), 2.0) * 0.5, 0.0))) * (1.0 - smoothstep(0.1, 0.5, px)) + 0.1 * cloudy(g * 0.1);`,
  siding: `
    c *= 0.95 + 0.08 * cloudy(w * 0.2);
    if (up < 0.5) c *= 1.0 - 0.24 * ruled(w.y, 0.5, 0.06, px);`,
  shingle: `
    c *= 0.8 + 0.36 * cloudy(g * 0.35) + 0.2 * (hash(floor(vec2(g.x * 1.0, vAt.y * 2.2))) - 0.5) * (1.0 - smoothstep(0.2, 0.9, px));`,
  leaf: `
    c *= 0.72 + 0.6 * noise(vAt.xz * 0.35 + vAt.y * 0.3);`,
  bark: `
    c *= 0.7 + 0.6 * noise(vec2(w.x * 3.0 + g.x, vAt.y * 0.5));`,
  paint: `
    c *= 0.82 + 0.18 * cloudy(g * 1.1);`,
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
    float wide = abs(vBay.x), top = vBay.y, out_ = abs(vFloor.x - wide * 0.5);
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
    // at night the shops are lit
    totalEmissiveRadiance += vec3(1.0, 0.74, 0.42) * uGlow * pane * (0.55 + 0.35 * vFloor.y / top);`,
};

// parking is dark inside: its ceilings are too, or the light from the ground would make them bright
SKIN.garage = `${SKIN.deck}
    if (face.y < -0.5) c *= 0.4;`;

/**
 * The windows of a wall, over its brick or plaster. The settings are the ones in facade.js. vFloor.x counts windows along the
 * wall and vFloor.y goes from 0 to 1 up a floor. vBay: ft from one window to the next, and ft from floor to floor.
 */
const WINDOWS = {
  head: `
uniform vec4 uWin; // width, sill, height, and how far in the glass is
uniform vec4 uBar; // frame, panes, blinds, and how far the stone sill reaches past the window
uniform vec3 uGlass;
uniform vec3 uBlind;`,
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
      // no two windows are the same: some darker, some with a blind partly down
      vec2 which = vec2(floor(vFloor.x) + floor(dot(along, vec2(7.0, 13.0)) + 0.5) * 31.0, floor(vAt.y - vFloor.y * vBay.y + 0.5));
      float a = hash(which + 0.5), b = hash(which + 17.3);
      vec3 pan = uGlass * mix(0.1 + 0.2 * a, 0.2, blur);
      float blind = step(a, uBar.z) * (1.0 - blur) * within(q.y, high - (high - low) * (0.25 + 0.55 * b), high, soft.y);
      pan = mix(pan, uBlind * 0.5, blind);
      c = mix(c, mix(side, mix(uFrame, pan, open), glass), hole);
      pane = hole * glass * open;
      rough = mix(rough, 0.08, pane);
      metal = 0.55 * pane * (1.0 - 0.6 * blind);
      // at night about half of them are lit.
      float on = mix(step(0.45, hash(which + 7.7)), 0.55, blur);
      totalEmissiveRadiance += vec3(1.0, 0.7, 0.38) * uGlow * pane * on * (0.35 + 0.4 * a) * (1.0 - 0.45 * blind);
    }`,
};

/** The same openings on a parking floor, with a screen in them and a solid wall up to the height of a headlight. */
const PARKING = {
  head: `${WINDOWS.head}${SCREENS}`,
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
uniform vec3 uHandle;`;

function build(kind, color, { joint, side, ghost, windows, shop, fronts, park, seed = 0 } = {}) {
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
    s.vertexShader = `varying vec3 vAt;\nvarying vec2 vFloor;\n${bays ? 'attribute vec2 bay;\nvarying vec2 vBay;\n' : ''}${s.vertexShader}`.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec4 atW = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        atW = instanceMatrix * atW;
      #endif
      vAt = (modelMatrix * atW).xyz;
      vFloor = uv;
      ${bays ? 'vBay = bay;' : ''}`,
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
        #endif`,
      )
      .replace(
        '#include <fog_fragment>',
        `if (uHaze > 0.0) {
          vec3 d = vAt - cameraPosition;
          float l = length(d), f = 1.0 - exp(-pow(l * uHaze, 1.35));
          d.y = max(abs(d.y) * 0.3, l * 0.012);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, skyIn(normalize(d)), f);
        }`,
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
    else if (typeof walls === 'string') m = build('panel', walls, { side, ghost: transparent && opacity, windows: style.window, park });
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

const GLASS = /^(glass|face|park|pool)/;
/** Every glass surface mirrors this. */
export function mirror(texture) {
  seen = texture;
  for (const [k, m] of made) if (GLASS.test(k)) ((m.envMap = texture), (m.needsUpdate = true));
}

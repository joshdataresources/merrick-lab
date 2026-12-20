// What surfaces are made of in the Render look: asphalt, concrete, grass, brick, plaster and glass. The patterns are drawn
// by the graphics card from where a point is, so they keep their real size on every building and fade out far away.
import THREE from '../three-global.js';
import { C } from '../scene/materials.js';
import { PALETTE } from './palette.js';

const KIND = { road: 'asphalt', bike: 'asphalt', lots: 'asphalt', paving: 'concrete', brick: 'paver', grass: 'grass', land: 'grass', open: 'earth', far: 'far', 'paint-white': 'paint', 'paint-yellow': 'paint', concrete: 'deck', now: 'plaster', house: 'siding', roof: 'shingle', rail3d: 'deck', glass: 'glass' };
const ROUGH = { glass: 0.07, asphalt: 0.92, paint: 0.7 };

/** Shared by every skin, and set in render.js. turn: the design's streets. haze: how fast things fade with distance. */
export const shared = {
  uSky: { value: null },
  uTurn: { value: new THREE.Vector2(1, 0) },
  uHaze: { value: 0 },
  uRoof: { value: new THREE.Color() },
  uFrame: { value: new THREE.Color() },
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
vec3 skyIn(vec3 d) { return texture2D(uSky, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5)).rgb; }
`;

/** Changes the color c, how rough it is and how much it mirrors. w: the wall or ground in ft, along and up. px: ft in a pixel. */
const SKIN = {
  plain: '',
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
      c = mix(c, uJoint * 0.8, gap * near * 0.75);
      c *= 1.0 - 0.3 * ruled(vFloor.y * 11.0, 11.0, 0.55, px);
    }`,
  plaster: `
    if (up > 0.5) { c = uRoof * (0.84 + 0.3 * cloudy(g * 0.09)); }
    else {
      c *= 0.93 + 0.14 * cloudy(w * 0.1) - 0.05 * noise(vec2(w.x * 0.8, w.y * 0.05));
      c *= 1.0 - 0.34 * ruled(vFloor.y * 11.0, 11.0, 0.28, px) - 0.2 * ruled(w.x, 12.0, 0.12, px);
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
  glass: `
    if (abs(up) > 0.5) { c = uRoof; rough = 0.95; pane = 0.0; }
    else {
      float bar = max(max(ruled(w.x, 5.0, 0.24, px), 1.0 - smoothstep(0.035, 0.045, vFloor.y)), ruled(vFloor.y - 0.64, 1.0, 0.018, px * 0.07));
      float band = smoothstep(0.83, 0.835, vFloor.y);
      pane = (1.0 - clamp(bar, 0.0, 1.0)) * (1.0 - band);
      c = mix(mix(uFrame, uRoof * 0.82, band), c * (0.3 + 0.35 * vFloor.y), pane);
      rough = mix(0.6, rough, pane);
      metal = 0.62 * pane;
    }`,
};

function build(kind, color, { joint, side, ghost } = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color).convertSRGBToLinear(),
    roughness: ROUGH[kind] ?? 0.96,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    ...(side && { side }),
    ...(ghost && { transparent: true, opacity: 0.8 }),
  });
  const uJoint = { value: new THREE.Color(joint || color).convertSRGBToLinear() };
  m.customProgramCacheKey = () => `merrick ${kind}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uJoint });
    s.vertexShader = `varying vec3 vAt;\nvarying vec2 vFloor;\n${s.vertexShader}`.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec4 atW = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        atW = instanceMatrix * atW;
      #endif
      vAt = (modelMatrix * atW).xyz;
      vFloor = uv;`,
    );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}`)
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
          vec3 c = diffuseColor.rgb;
          float rough = roughnessFactor, metal = 0.0;
          ${SKIN[kind]}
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
/** The material of a surface by its name. Names without a color of their own here are plain, in the app's color for them. */
export function skin(name, { side, transparent } = {}) {
  const key = [name, side || 0, !!transparent].join();
  if (!made.has(key)) {
    const f = /^face(\d)$/.exec(name),
      face = f && PALETTE.facades[f[1]];
    let m;
    if (face) m = build(face.kind, face.color, { joint: face.joint, side, ghost: transparent });
    else if (name.startsWith('leaf')) m = build('leaf', PALETTE.leaf[name[4] || 0], { side });
    else if (name === 'trunk') m = build('bark', PALETTE.trunk);
    else if (PALETTE[name]) m = build(KIND[name] || 'plain', PALETTE[name], { side, ghost: transparent });
    else m = build('plain', `#${C[name].getHexString()}`, { side, ghost: transparent });
    made.set(key, m);
  }
  return made.get(key);
}
/** The facade of a building. Neighbors get different ones. */
export const faceOf = (b) => `face${b.id % PALETTE.facades.length}`;

/** Every glass surface mirrors this. */
export function mirror(texture) {
  for (const [k, m] of made) if (k.startsWith('glass')) ((m.envMap = texture), (m.needsUpdate = true));
}
/** Colors that come from the styles change with light and dark. */
export function restyle() {
  for (const [k, m] of made) {
    const name = k.split(',')[0];
    if (C[name] && !PALETTE[name]) m.color.copy(C[name]).convertSRGBToLinear();
  }
}

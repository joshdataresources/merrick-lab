// How a surface is lit by the lamps and the shops: the settings and the shader text. lamps.js fills in where the lamps are.
// It starts no renderer, so the shapes that are lit by lamps can be made without a browser too.
import THREE from '../three-global.js';
import { PER } from './lampcells.js';
import { edge, EDGE } from './edge.js';
import { glow, NIGHT } from './night.js';

export const KINDS = [NIGHT.lamp, NIGHT.small, NIGHT.roof]; // a lamp has the number of its kind

/** What everything that is lit by lamps needs. uAcross and uUpward turn a point of the scene into a place on the board, 0 to 1. */
export const lit = {
  uLampGlow: glow,
  uLamps: { value: null },
  uCells: { value: new THREE.Vector2(1, 1) },
  uAcross: { value: new THREE.Vector3() },
  uUpward: { value: new THREE.Vector3() },
  uKind: { value: KINDS.map((k) => new THREE.Vector4(k.high, k.reach, k.bright, k.up)) },
  uTint: { value: KINDS.map((k) => new THREE.Vector3(...k.color)) },
  uSpill: { value: null },
  // and the haze: the sky, which is what things fade into, how fast they do, and from how many ft on
  uSky: { value: null },
  uFar: { value: new THREE.Vector2() },
  // what is behind a view without a horizon, with 1 when there is none, and how high the picture is in pixels
  uPlain: { value: new THREE.Vector4() },
  uHigh: { value: 1 },
  // the sky under the horizon: how much of the height in it counts, and how bright it is straight down
  uUnder: { value: new THREE.Vector2(0.3, 1) },
  ...edge,
};

/** How much is left of something that glows, so many ft away. Needs uFar. */
export const LEFT = (ft) => `exp(-pow(max(${ft} - uFar.y, 0.0) * uFar.x, 1.35))`;

export const LAMPS = `
uniform float uLampGlow;
uniform sampler2D uLamps;
uniform sampler2D uSpill;
uniform vec2 uCells;
uniform vec3 uAcross;
uniform vec3 uUpward;
uniform vec4 uKind[3]; // high, reach, bright, and how much goes sideways and up
uniform vec3 uTint[3];
vec2 onBoard(vec2 p) { return vec2(dot(vec3(p, 1.0), uAcross), dot(vec3(p, 1.0), uUpward)); }
/** The light of the lamps and the shops at p on a surface that faces n. soft: 1 for leaves, which light goes through. */
vec3 lampsOn(vec3 p, vec3 n, float soft) {
  vec2 q = onBoard(p.xz);
  if (min(q.x, q.y) <= 0.0 || max(q.x, q.y) >= 1.0) return vec3(0.0);
  vec2 cell = floor(q * uCells);
  vec3 sum = vec3(0.0);
  // what the lit ground throws back on walls and on what is over it
  float back = (0.5 - 0.5 * n.y) * ${NIGHT.bounce.toFixed(3)} * exp(-max(p.y, 0.0) / 26.0);
  for (int i = 0; i < ${PER}; i++) {
    vec4 l = texture2D(uLamps, vec2((cell.x * ${PER}.0 + float(i) + 0.5) / (uCells.x * ${PER}.0), (cell.y + 0.5) / uCells.y));
    if (l.w < -0.5) break;
    vec4 K = l.w < 0.5 ? uKind[0] : l.w < 1.5 ? uKind[1] : uKind[2];
    float off = length(l.xy - p.xz) / K.y;
    if (p.y > l.z - 2.5) sum += uTint[0] * K.z * back * max(0.0, 1.0 - off * off);
    // one that stands on a deck does not light the street under it
    if (off >= 1.0 || p.y < l.z - 2.5) continue;
    vec3 to = vec3(l.x, l.z + K.x, l.y) - p;
    float d2 = dot(to, to), away = 1.0 - off * off;
    to *= inversesqrt(d2);
    float e = K.z * min(K.x * K.x / d2, 3.0) * away * away * mix(smoothstep(0.0, 0.5, to.y), 1.0, max(K.w, soft * ${NIGHT.leaves.up.toFixed(2)})) * (1.0 + soft * ${(NIGHT.leaves.bright - 1).toFixed(2)});
    sum += (l.w < 0.5 ? uTint[0] : l.w < 1.5 ? uTint[1] : uTint[2]) * e * mix(max(dot(n, to), 0.0), 0.45 + 0.3 * dot(n, to), soft);
  }
  // the shops. A wall gets what falls on the ground in front of it, less further up
  float h = max(p.y - 1.0, 0.0), flat_ = abs(n.y);
  if (h < 24.0 && p.y > -1.0) sum += texture2D(uSpill, onBoard(p.xz + n.xz * 3.0)).rgb * exp(-h * h / 90.0) * (n.y > 0.5 ? 1.0 : mix(0.42, 0.3, flat_));
  return sum * uLampGlow;
}`;
/** What is behind everything: skyAt(d) in a direction, and plainAt(y) for a view without a horizon, y from 0 to 1 up the picture. */
export const SKY = `
uniform sampler2D uSky;
uniform vec4 uPlain;
uniform vec2 uUnder;
vec3 skyAt(vec3 d) {
  d /= length(d);
  // the land out there has the color of the sky over it. Seen from above it is darker at night, further down more so
  float dark = mix(1.0, uUnder.y, smoothstep(0.0, 0.3, -d.y));
  d.y = max(d.y < 0.0 ? -d.y * uUnder.x : d.y, 0.012);
  d /= length(d);
  return texture2D(uSky, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5)).rgb * dark;
}
vec3 plainAt(float y) { return uPlain.rgb * uUnder.y * mix(0.75, 1.25, y); }`;
/** The haze: what is far away takes the color of what is behind it, and so does what is past the edge of the board. at: the place in the scene. */
export const HAZE = `
${SKY}
${EDGE}
uniform vec2 uFar;
uniform float uHigh;
vec3 hazy(vec3 c, vec3 at) {
  float gone = goneAt(at.xz);
  if (uPlain.w > 0.5) return gone > 0.0 ? mix(c, plainAt(gl_FragCoord.y / uHigh), gone) : c;
  vec3 d = at - cameraPosition;
  // things that stand out over the horizon fade like the ones under it
  return mix(c, skyAt(vec3(d.x, -abs(d.y), d.z)), max(gone, 1.0 - ${LEFT('length(d)')}));
}`;
/** The part of a shader that adds it. at: the name of the place in the scene. face: the way it faces, where that is not its normal. */
export const addLamps = (at, soft = '0.0', face = '') => `
  if (uLampGlow > 0.0) reflectedLight.directDiffuse += lampsOn(${at}, ${face || 'inverseTransformDirection(geometry.normal, viewMatrix)'}, ${soft}) * material.diffuseColor;`;

/** Lets the lamps light a material that is not one of the skins, and lets it fade in the haze. Goes into its onBeforeCompile. */
export function lamplit(s) {
  Object.assign(s.uniforms, lit);
  s.vertexShader = `varying vec3 vLit;\n${s.vertexShader}`.replace(
    '#include <project_vertex>',
    `#include <project_vertex>
    vec4 litAt = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      litAt = instanceMatrix * litAt;
    #endif
    vLit = (modelMatrix * litAt).xyz;`,
  );
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLit;\n${LAMPS}\n${HAZE}`).replace('#include <fog_fragment>', 'gl_FragColor.rgb = hazy(gl_FragColor.rgb, vLit);').replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${addLamps('vLit', '0.15')}`);
}

/** The color of the light in a shop: warm in most, whiter in some, and a few have closed. c: the middle of its window, or what storeAt() of stores.js gives. Needs noise(). */
export const SHOP_LIGHT = `
vec3 shopLight(vec2 c) {
  vec3 l = mix(vec3(1.0, 0.7, 0.4), vec3(1.0, 0.86, 0.66), smoothstep(0.3, 0.7, noise(c * 0.045 + 3.0)));
  return l * (c.y < -9000.0 ? 1.0 : mix(0.22, 1.0, smoothstep(0.2, 0.24, noise(c * 0.03 + 40.0))));
}`;
export const NOISE = `
float hash(vec2 p) { p = fract(mod(p, 289.0) * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}`;

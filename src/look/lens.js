// What happens to the finished light of a picture before it shows: the glow around bright things, light that streams through
// gaps on the side of the sun, the film curve, the colors and the darker corners. The settings are in air.js.
import THREE from '../three-global.js';
import { pass } from './pass.js';

/** The picture that is worked on: the one from a moving view, the ones laid over each other, and what moves over them. */
const seen = { tView: { value: null }, tSum: { value: null }, tLife: { value: null }, part: { value: 0 }, lively: { value: 0 } };
const SEEN = `
  uniform sampler2D tView, tSum, tLife;
  uniform float part, lively;
  varying vec2 vUv;
  // the light at a point, and how much of it is not open sky
  vec4 seen(vec2 uv) {
    vec4 c = part <= 0.0 ? texture2D(tView, uv) : part >= 1.0 ? texture2D(tSum, uv) : mix(texture2D(tView, uv), texture2D(tSum, uv), part);
    if (lively > 0.5) { vec4 l = texture2D(tLife, uv); c = vec4(c.rgb * (1.0 - l.a) + l.rgb, max(c.a, l.a)); }
    return c;
  }`;

/** What is bright, at a quarter of the size, and where the open sky is. */
const take = pass(
  { ...seen, one: { value: new THREE.Vector2() }, exposure: { value: 1 }, over: { value: 1 } },
  `${SEEN}
  uniform vec2 one;
  uniform float exposure, over;
  void main() {
    vec3 sum = vec3(0.0);
    float open = 0.0, all = 0.0;
    for (int i = 0; i < 4; i++) {
      vec4 c = seen(vUv + one * (vec2(mod(float(i), 2.0), floor(float(i) * 0.5)) * 2.0 - 1.0));
      vec3 l = max(c.rgb, 0.0) * exposure;
      float b = max(l.r, max(l.g, l.b)), w = 1.0 / (1.0 + b);
      // soft from where it starts, and nothing glows more than a lamp
      float k = max(0.0, b - over);
      k = min(k * k / (k + 0.35), 5.0);
      sum += l / max(b, 1e-4) * k * w;
      all += w;
      open += 1.0 - c.a;
    }
    gl_FragColor = vec4(sum / all, open * 0.25);
  }`,
);
const down = pass(
  { tFrom: { value: null }, one: { value: new THREE.Vector2() } },
  `
  uniform sampler2D tFrom;
  uniform vec2 one;
  varying vec2 vUv;
  void main() {
    vec4 s = texture2D(tFrom, vUv) * 4.0;
    s += texture2D(tFrom, vUv + one) + texture2D(tFrom, vUv - one) + texture2D(tFrom, vUv + vec2(one.x, -one.y)) + texture2D(tFrom, vUv + vec2(-one.x, one.y));
    gl_FragColor = s / 8.0;
  }`,
);
/** Makes the smaller one wider and lays it over the one of its own size. */
const up = pass(
  { tFrom: { value: null }, tOwn: { value: null }, one: { value: new THREE.Vector2() } },
  `
  uniform sampler2D tFrom, tOwn;
  uniform vec2 one;
  varying vec2 vUv;
  void main() {
    vec4 s = texture2D(tFrom, vUv + vec2(2.0 * one.x, 0.0)) + texture2D(tFrom, vUv - vec2(2.0 * one.x, 0.0)) + texture2D(tFrom, vUv + vec2(0.0, 2.0 * one.y)) + texture2D(tFrom, vUv - vec2(0.0, 2.0 * one.y));
    s += 2.0 * (texture2D(tFrom, vUv + one) + texture2D(tFrom, vUv - one) + texture2D(tFrom, vUv + vec2(one.x, -one.y)) + texture2D(tFrom, vUv + vec2(-one.x, one.y)));
    gl_FragColor = 0.5 * texture2D(tOwn, vUv) + 0.62 * s / 12.0;
  }`,
);
/** Light that comes from around the sun and is only stopped by what stands in front of the sky. */
const stream = pass(
  { tSoft: { value: null }, to: { value: new THREE.Vector2() }, wide: { value: 1 }, light: { value: new THREE.Vector3() } },
  `
  uniform sampler2D tSoft;
  uniform vec2 to;
  uniform float wide;
  uniform vec3 light;
  varying vec2 vUv;
  void main() {
    vec2 way = to - vUv;
    float start = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), sum = 0.0, all = 0.0, w = 1.0;
    for (int i = 0; i < 32; i++) {
      vec2 p = vUv + way * (float(i) + start) / 32.0, d = (p - to) * vec2(wide, 1.0);
      float in_ = step(0.0, min(p.x, p.y)) * step(max(p.x, p.y), 1.0);
      sum += in_ * texture2D(tSoft, p).a * exp(-dot(d, d) * 5.0) * w;
      all += w;
      w *= 0.975;
    }
    // what stands close keeps its colors
    gl_FragColor = vec4(light * sum / all * mix(0.6, 1.0, texture2D(tSoft, vUv).a), 1.0);
  }`,
);

/** From light to the colors of a screen: the ACES film curve, the colors of the time of day, then sRGB. */
const show = pass(
  { ...seen, tGlow: { value: null }, tRays: { value: null }, small: { value: new THREE.Vector2() }, exposure: { value: 1 }, glow: { value: 0 }, rays: { value: 0 }, dark: { value: new THREE.Vector3(1, 1, 1) }, light: { value: new THREE.Vector3(1, 1, 1) }, tone: { value: new THREE.Vector3(1, 0, 0) }, wide: { value: 1 } },
  `${SEEN}
  uniform sampler2D tGlow, tRays;
  uniform vec2 small;
  uniform float exposure, glow, rays, wide;
  uniform vec3 dark, light, tone; // tone: how much color, how much contrast, and how much darker the corners are
  vec3 film(vec3 c) {
    const mat3 A = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
    const mat3 B = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
    c = A * (c / 0.6);
    c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
    return clamp(B * c, 0.0, 1.0);
  }
  void main() {
    vec3 c = seen(vUv).rgb * exposure;
    if (glow > 0.0) c += texture2D(tGlow, vUv).rgb * glow;
    if (rays > 0.0) c += (texture2D(tRays, vUv + small).rgb + texture2D(tRays, vUv - small).rgb + texture2D(tRays, vUv + vec2(small.x, -small.y)).rgb + texture2D(tRays, vUv + vec2(-small.x, small.y)).rgb) * 0.25 * rays;
    vec2 q = (vUv - 0.5) * vec2(min(wide, 1.7), 1.0);
    c = film(c * (1.0 - tone.z * smoothstep(0.12, 1.0, dot(q, q) * 1.15)));
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = clamp(mix(vec3(l), c, tone.x) * mix(dark, light, smoothstep(0.0, 0.5, l)), 0.0, 1.0);
    c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
    c = mix(c, c * c * (3.0 - 2.0 * c), tone.y);
    c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
    gl_FragColor = vec4(c, 1.0);
  }`,
);

let bits = null; // the small pictures of the glow and the rays
function targets(w, h) {
  if (bits && bits.w === w && bits.h === h) return false;
  if (bits) for (const t of [bits.rays, ...bits.downs, ...bits.ups]) t.dispose();
  const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false },
    at = (k) => new THREE.WebGLRenderTarget(Math.max(1, Math.round(w / k)), Math.max(1, Math.round(h / k)), o);
  bits = { w, h, downs: [4, 8, 16, 32].map(at), ups: [4, 8, 16].map(at), rays: at(4) };
  return true;
}

/**
 * Develops a picture and puts it on the screen. from: { view, sum, life, part }, w and h: its size, exposure, and air: the
 * settings of the time. sun: { at: where it is on the picture, 0 to 1, light: its color } or nothing when it is not ahead.
 * same: the glow and the rays are the ones from the picture before, which is quicker.
 */
export function develop({ view, sum, life, part, w, h, exposure, air, sun, same = false }) {
  if (targets(w, h)) same = false;
  const s = seen;
  s.tView.value = view;
  s.tSum.value = sum;
  s.tLife.value = life;
  s.part.value = part;
  s.lively.value = life ? 1 : 0;
  const { downs, ups, rays } = bits;
  if (!same && (air.glow > 0 || sun)) {
    take.u.one.value.set(1 / w, 1 / h);
    take.u.exposure.value = exposure;
    take.u.over.value = air.over;
    take.draw(downs[0]);
  }
  if (!same && air.glow > 0) {
    for (let i = 1; i < downs.length; i++) {
      down.u.tFrom.value = downs[i - 1].texture;
      down.u.one.value.set(1 / downs[i - 1].width, 1 / downs[i - 1].height);
      down.draw(downs[i]);
    }
    for (let i = ups.length - 1; i >= 0; i--) {
      const small = i === ups.length - 1 ? downs[i + 1] : ups[i + 1];
      up.u.tFrom.value = small.texture;
      up.u.tOwn.value = downs[i].texture;
      up.u.one.value.set(0.5 / small.width, 0.5 / small.height);
      up.draw(ups[i]);
    }
  }
  if (!same && sun) {
    stream.u.tSoft.value = downs[0].texture;
    stream.u.to.value.set(...sun.at);
    stream.u.wide.value = w / h;
    stream.u.light.value.set(...sun.light);
    stream.draw(rays);
  }
  const u = show.u;
  u.tGlow.value = ups[0].texture;
  u.tRays.value = rays.texture;
  u.small.value.set(1 / rays.width, 1 / rays.height);
  u.exposure.value = exposure;
  u.glow.value = air.glow;
  u.rays.value = sun ? air.rays : 0;
  u.dark.value.set(...air.dark);
  u.light.value.set(...air.light);
  u.tone.value.set(air.color, air.contrast, air.edge);
  u.wide.value = w / h;
  show.draw(null);
}

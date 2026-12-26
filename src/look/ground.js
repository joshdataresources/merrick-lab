// The wear of the streets in the Render look: one thin layer over the asphalt that only makes it darker or lighter, so it is
// lit by whatever lights the street, by day and at night. Where it goes is in wear.js. How strong it is, is here.
import THREE from '../three-global.js';
import { NOISE } from './lamplit.js';
import { uFar } from './lamps.js';
import { CURB, DIRT, feet, wear } from './wear.js';

/** How much darker or lighter each kind makes the ground, where 1 changes nothing. */
const TONE = {
  oil: 0.2, // the dark middle of a lane, and more of it where cars wait
  wait: 0.22,
  tires: 0.075, // the lighter tracks beside it
  fresh: 0.74, // a new patch is darker than the street
  old: 1.13, // and an old one lighter
  seam: 0.6, // around a patch
  tar: 0.55, // in a crack
  cover: 0.68, // of iron
  dirt: 0.36, // at the curb
  curb: 0.95,
  joint: 0.5,
};
const KINDS = ['track', 'patch', 'crack', 'cover', 'gutter', 'curb', 'pit', 'mulch'],
  f = (v) => v.toFixed(3);

const material = () =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.ZeroFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    uniforms: { uFar },
    vertexShader: `
    attribute vec4 mark;
    attribute vec3 what;
    varying vec4 vMark; // ft across, ft along, how long it is, and a number of its own
    varying vec3 vWhat; // the kind, how wide it is, and whether cars wait at its end
    varying vec3 vAt;
    void main() {
      vMark = mark;
      vWhat = what;
      vec4 at = modelMatrix * vec4(position, 1.0);
      vAt = at.xyz;
      gl_Position = projectionMatrix * viewMatrix * at;
    }`,
    fragmentShader: `
    uniform float uFar;
    varying vec4 vMark;
    varying vec3 vWhat;
    varying vec3 vAt;
    ${NOISE}
    // how much of a pixel lies on a line around 0, half wide to each side. px: ft in a pixel
    float line(float d, float half_, float px) { return clamp((half_ - abs(d)) / px + 0.5, 0.0, 1.0) * min(1.0, 2.0 * half_ / px); }
    void main() {
      float d = vMark.x, s = vMark.y, long_ = vMark.z, seed = vMark.w, kind = vWhat.x, half_ = vWhat.y;
      vec2 px = max(fwidth(vMark.xy), vec2(1e-3));
      vec2 q = vec2(d, s) + seed * 91.7;
      vec3 k = vec3(1.0);
      if (kind < 0.5) {
        // what tires leave. The ones in a turn are fainter
        float n = noise(vec2(d * 0.7, s * 0.045) + seed * 57.0), fine = noise(vec2(d * 2.6, s * 0.35) + seed * 31.0);
        float ends = smoothstep(0.0, 14.0, s) * smoothstep(0.0, 14.0, long_ - s) * smoothstep(half_, half_ - 1.2, abs(d));
        float wait = vWhat.z > 0.5 ? smoothstep(75.0, 8.0, long_ - s) : 0.0;
        float oil = exp(-d * d * 0.6) * (0.45 + 0.75 * n), tires = exp(-pow((abs(d) - 2.7) * 1.35, 2.0)) * (0.4 + 0.8 * n);
        float spots = smoothstep(0.62, 0.8, noise(q * vec2(1.3, 0.9))) * exp(-d * d * 0.35);
        k -= ends * (vWhat.z < -0.5 ? 0.4 : 1.0) * (oil * ${f(TONE.oil)} * (0.75 + 0.5 * fine) + wait * (0.5 * oil + 0.8 * spots) * ${f(TONE.wait)} - tires * ${f(TONE.tires)});
      } else if (kind < 1.5) {
        // a patch: its own shade, with a dark seam of tar around it that is not quite straight
        float wob = 0.14 * (noise(vec2(s * 0.9, d * 0.9) + seed * 40.0) - 0.5);
        float in_ = min(half_ - abs(d), min(s, long_ - s)) - 0.2 + wob;
        float edge = max(px.x, px.y);
        float body = clamp(in_ / edge + 0.5, 0.0, 1.0);
        float tone = seed < 0.62 ? mix(${f(TONE.fresh)}, 0.9, seed / 0.62) : mix(1.04, ${f(TONE.old)}, (seed - 0.62) / 0.38);
        tone *= 0.95 + 0.1 * noise(q * 0.8);
        k = vec3(mix(1.0, tone, body));
        k *= 1.0 - (1.0 - ${f(TONE.seam)}) * line(in_, 0.09, edge) * step(0.25, fract(seed * 7.0));
      } else if (kind < 2.5) {
        // a crack that wanders. Most are sealed with tar, which is wide and dark. The others are thin
        float at = (noise(vec2(s * 0.22, seed * 60.0)) - 0.5) * half_ * 1.1 + (noise(vec2(s * 1.4, seed * 23.0)) - 0.5) * 0.36;
        float sealed_ = step(0.35, seed);
        float wide = mix(0.035, 0.085 + 0.05 * noise(vec2(s * 0.8, seed)), sealed_);
        float ends = smoothstep(0.0, 1.5, s) * smoothstep(0.0, 1.5, long_ - s);
        // tar comes and goes along it
        ends *= mix(1.0, smoothstep(0.28, 0.4, noise(vec2(s * 0.12, seed * 77.0))), 0.8);
        k = vec3(1.0 - (1.0 - ${f(TONE.tar)}) * line(d - at, wide, px.x) * ends);
      } else if (kind < 3.5) {
        // an iron cover: a ring, a gap, and a grid that is worn smooth
        vec2 p = vec2(d, s - long_ * 0.5);
        float r = length(p), e = max(px.x, px.y), near = 1.0 - smoothstep(0.03, 0.12, e);
        float disc = clamp((1.04 - r) / e + 0.5, 0.0, 1.0), ring = clamp((1.2 - r) / e + 0.5, 0.0, 1.0);
        float grid = near * (smoothstep(0.3, 0.36, abs(fract(p.x * 4.0) - 0.5)) + smoothstep(0.3, 0.36, abs(fract(p.y * 4.0) - 0.5)));
        k = vec3(mix(1.0, 0.78, ring));
        k = mix(k, vec3(${f(TONE.cover)}) * (0.86 + 0.24 * min(grid, 1.0)) * vec3(1.03, 1.0, 0.95), disc);
        k *= 1.0 - 0.55 * line(r - 1.06, 0.035, e);
      } else if (kind < 4.5) {
        // dust, sand and leaves that the rain takes to the curb
        float n = noise(vec2(s * 0.11, seed * 50.0)), litter = smoothstep(0.66, 0.78, noise(vec2(d * 5.0, s * 4.0))) * (1.0 - smoothstep(0.05, 0.3, px.y));
        float dirt = exp(-d * 1.7) * (0.55 + 0.7 * n) + 0.35 * exp(-d * 5.0);
        k = 1.0 - ${f(TONE.dirt)} * dirt * vec3(0.92, 1.0, 1.12) * (1.0 + 0.5 * litter) * smoothstep(half_, half_ * 0.55, d);
      } else if (kind > 5.5) {
        // the foot of a tree: soil or mulch, darker close to the trunk, with leaves and bits of bark in it
        vec2 p = vec2(d, s - long_ * 0.5);
        float e = max(px.x, px.y), pit = step(kind, 6.5), r = length(p) + (noise(p * 1.6 + seed * 40.0) - 0.5) * 0.7;
        float in_ = pit > 0.5 ? min(half_ - abs(p.x), long_ * 0.5 - abs(p.y)) : half_ * 0.88 - r;
        float bits_ = noise(p * 7.0 + seed * 20.0) * 0.6 + noise(p * 15.0) * 0.4;
        vec3 soil = mix(vec3(0.42, 0.34, 0.27), vec3(0.62, 0.5, 0.38), smoothstep(0.35, 0.75, bits_)) * (pit > 0.5 ? 1.0 : 1.25) * (0.7 + 0.3 * smoothstep(0.4, 1.8, length(p)));
        // it only colors what is under it, so on green grass it has to take out the green
        if (pit < 0.5) soil *= vec3(1.22, 0.66, 1.75);
        k = mix(vec3(1.0), soil, pit > 0.5 ? clamp(in_ / e + 0.5, 0.0, 1.0) : smoothstep(-0.15, 0.45, in_));
        // a sidewalk ends there in a steel edge
        if (pit > 0.5) k *= 1.0 - 0.5 * line(in_ - 0.06, 0.06, e);
      } else {
        // the curb: a strip of its own along the sidewalk, in lengths of 10 ft
        k = vec3(${f(TONE.curb)}) * (0.97 + 0.08 * noise(vec2(s * 0.5, d))) * (0.94 + 0.1 * hash(vec2(floor(s / 10.0), seed * 9.0)));
        float gap = max(line(d - half_ + 0.05, 0.03, px.x), line((fract(s / 10.0 + 0.5) - 0.5) * 10.0, 0.03, px.y));
        k *= 1.0 - (1.0 - ${f(TONE.joint)}) * gap;
        k *= 1.0 - 0.12 * smoothstep(0.12, 0.0, d);
      }
      // in the haze there is less of it, and none far away
      float l = distance(vAt, cameraPosition);
      gl_FragColor = vec4(mix(vec3(1.0), max(k, 0.0), exp(-pow(l * uFar, 1.35))), 1.0);
    }`,
  });

/** All of these marks as one mesh, in the design's axes. high: how high each lies. */
function layer(marks, high) {
  const p = [],
    mark = [],
    what = [],
    ix = [];
  for (const m of marks) {
    const { kind, strip, seed, wait = 0, faint } = m,
      edge = { gutter: DIRT, curb: CURB }[kind],
      half = edge ?? Math.hypot(strip[0][0] - strip[0][2], strip[0][1] - strip[0][3]) / 2,
      // a curb runs on around its block. Its places start over now and then, so they stay small numbers
      from = Math.floor(strip[0][4] / 200) * 200,
      long = strip[strip.length - 1][4] - from,
      h = high(m);
    strip.forEach(([a, b, c, d, s], i) => {
      const k = p.length / 3;
      p.push(a, h, -b, c, h, -d);
      mark.push(edge ? 0 : -half, s - from, long, seed, half, s - from, long, seed);
      for (let j = 0; j < 2; j++) what.push(KINDS.indexOf(kind), half, faint ? -1 : wait);
      if (i) ix.push(k - 2, k - 1, k + 1, k - 2, k + 1, k);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('mark', new THREE.Float32BufferAttribute(mark, 4));
  g.setAttribute('what', new THREE.Float32BufferAttribute(what, 3));
  g.setIndex(ix);
  const m = new THREE.Mesh(g, material());
  m.name = 'wear';
  m.renderOrder = -1; // under the glow of the lamps and the shade of the cars
  return m;
}
const known = new WeakMap(); // the streets stay as they are, so their marks are worked out once
/** The streets. road and walk in high: how high the street and the sidewalk are. The rest is as in wear(). */
export function worn(roads, outlines, how, high) {
  if (!known.has(roads)) known.set(roads, wear(roads, outlines, how));
  return layer(known.get(roads), ({ kind }) => (kind === 'curb' ? high.walk : high.road));
}
/** What is around the feet of trees, as in feet(). walk: how high a sidewalk is. The trees in one stand a little under or over it. */
export const footing = (trees, on, walk) => layer(feet(trees, on), ({ kind, h }) => (kind === 'pit' && h < walk + 0.5 ? walk : h) + 0.05);

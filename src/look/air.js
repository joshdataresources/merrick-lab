/* Pure: the air of the Render look, and how its picture is developed. Every setting is here at the top, in four times of the
   day. Between them it goes over by the height of the sun. All of it is a look, not a measurement. */
import { bright, H, W } from './sky.js';

/**
 * up: the heights of the sun this is for, from and to, in degrees over the horizon.
 * haze: how fast things fade into the color of the sky, for each ft.
 * sun, shade: the light of the sun and the light in the shade, as red, green and blue, against what the sky gives.
 * expose: how bright the whole picture is.
 * sky: the brightest the sky gets, where 1 is what a screen shows as white. Around a low sun it keeps its color that way.
 * low: the tint of the sky close to the horizon, and of the haze.
 * leaf: how much sun comes through a leaf.
 * rays: the light that streams through gaps on the side of the sun.
 * glow, over: the soft glow around bright things, and how bright they have to be for it.
 * dark, light: the tint of the dark parts and of the bright parts.
 * color, contrast: 1 and 0 leave them as they are.
 * edge: how much darker the corners of the picture are.
 */
export const AIR = {
  day: { up: [90, 32], haze: 0.00036, sun: [1.04, 1, 0.94], shade: [1.54, 1.38, 1.2], expose: 0.95, sky: 2.4, low: [1, 1, 1], leaf: 0.4, rays: 0.12, glow: 0.2, over: 1.5, dark: [0.98, 1, 1.03], light: [1.02, 1, 0.98], color: 1.05, contrast: 0.06, edge: 0.12 },
  golden: { up: [14, 5], haze: 0.0006, sun: [1.32, 0.95, 0.6], shade: [1.24, 1, 0.78], expose: 1.04, sky: 1.5, low: [1.12, 0.98, 0.8], leaf: 0.55, rays: 0.5, glow: 0.3, over: 1.2, dark: [0.99, 0.97, 1.05], light: [1.05, 1, 0.93], color: 1.08, contrast: 0.14, edge: 0.16 },
  dusk: { up: [-3, -4], haze: 0.00036, sun: [1.1, 0.9, 0.8], shade: [1, 1, 1], expose: 1.08, sky: 1.4, low: [0.9, 1, 1.06], leaf: 0.5, rays: 0, glow: 0.9, over: 0.55, dark: [0.97, 0.98, 1.08], light: [1.04, 1, 0.95], color: 1.06, contrast: 0.1, edge: 0.18 },
  night: { up: [-12, -90], haze: 0.0004, sun: [1, 1, 1], shade: [1.3, 1.3, 1.3], expose: 1.12, sky: 1.4, low: [1, 1, 1], leaf: 0.5, rays: 0, glow: 1, over: 0.4, dark: [0.96, 0.99, 1.08], light: [1.03, 1, 0.96], color: 1.04, contrast: 0.08, edge: 0.2 },
};

const TIMES = Object.values(AIR);
/** The settings for a height of the sun, in degrees. */
export function airAt(up) {
  const n = TIMES.findIndex((t) => up >= t.up[1]), // the first that is not over yet
    b = TIMES[n],
    a = up > b.up[0] ? TIMES[n - 1] : b,
    x = a === b ? 1 : (a.up[1] - up) / (a.up[1] - b.up[0]),
    k = x * x * (3 - 2 * x),
    mix = (p, q) => (Array.isArray(p) ? p.map((v, i) => mix(v, q[i])) : p + (q - p) * k);
  return Object.fromEntries(Object.keys(a).filter((key) => key !== 'up').map((key) => [key, mix(a[key], b[key])]));
}

/** The sky as the picture shows it, W by H: tinted close to the horizon, and no brighter than most, so around a low sun it has color where it would burn out to white. */
export function tamed(sky, exposure, { sky: most, low }) {
  const out = new Float32Array(sky),
    from = 0.5 * most;
  for (let i = 0; i < out.length; i += 4) {
    const near = Math.exp(-10 * Math.max(0, (Math.floor(i / 4 / W) + 0.5) / H - 0.5));
    for (let c = 0; c < 3; c++) out[i + c] *= 1 + (low[c] - 1) * near;
    const l = bright([out[i], out[i + 1], out[i + 2]]) * exposure;
    if (l <= from) continue;
    const k = (from + (most - from) * (1 - Math.exp(-(l - from) / (most - from)))) / l;
    for (let c = 0; c < 3; c++) out[i + c] *= k;
  }
  return out;
}

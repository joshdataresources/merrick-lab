/* Pure: the light of the sky. Sunlight that the air scatters once, worked out for every direction, so the sky, the light it
   gives and the color of the sun go together at any time of day. Lengths here are in meters. */

const EARTH = 6371e3,
  TOP = 6471e3,
  AIR = [5.5e-6, 13e-6, 22.4e-6], // how much clean air scatters red, green and blue
  DUST = 21e-6, // and haze, all colors alike
  AIR_H = 8000,
  DUST_H = 1200,
  FORWARD = 0.758, // haze scatters mostly ahead
  SUN = 22, // the sun over the air
  MORE = 1.7; // light that is scattered more than once. A look, not a measurement
export const W = 256,
  H = 128;

const reach = (y, dy) => {
  // from height y, to the top of the air
  const b = y * dy;
  return -b + Math.sqrt(Math.max(0, b * b - y * y + TOP * TOP));
};

/** How much of each color comes through the air from the sun. */
function through(h, dy, steps = 8) {
  const y = EARTH + h,
    s = reach(y, dy) / steps;
  let a = 0,
    d = 0;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) * s,
      up = Math.max(0, Math.sqrt(y * y + t * t + 2 * y * t * dy) - EARTH);
    a += Math.exp(-up / AIR_H) * s;
    d += Math.exp(-up / DUST_H) * s;
  }
  return [a, d];
}
const left = ([a, d]) => AIR.map((k) => Math.exp(-(k * a + DUST * 1.1 * d)));

/** The sky in one direction. dir and sun point up and away, with y up. */
export function skyAt(dir, sun) {
  const dy = Math.max(0.004, dir[1]),
    y = EARTH + 10,
    steps = 14,
    s = reach(y, dy) / steps,
    mu = dir[0] * sun[0] + dir[1] * sun[1] + dir[2] * sun[2],
    pa = (3 / (16 * Math.PI)) * (1 + mu * mu),
    g = FORWARD,
    pd = ((3 / (8 * Math.PI)) * (1 - g * g) * (1 + mu * mu)) / (Math.pow(1 + g * g - 2 * g * mu, 1.5) * (2 + g * g));
  let a = 0,
    d = 0;
  const A = [0, 0, 0],
    D = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    // short steps near the ground, where most of the air is
    const u = (i + 0.5) / steps,
      t = u * u * s * steps,
      l = ((2 * i + 1) / (steps * steps)) * s * steps,
      r = Math.sqrt(y * y + t * t + 2 * y * t * dy),
      up = r - EARTH,
      ea = Math.exp(-up / AIR_H) * l,
      ed = Math.exp(-up / DUST_H) * l;
    a += ea;
    d += ed;
    const [sa, sd] = through(up, Math.max(sun[1], 0.01), 5);
    for (let k = 0; k < 3; k++) {
      const f = Math.exp(-(AIR[k] * (a + sa) + DUST * (d + sd)));
      A[k] += ea * f;
      D[k] += ed * f;
    }
  }
  return AIR.map((k, i) => MORE * SUN * (pa * k * A[i] + pd * DUST * D[i]));
}

export const bright = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/**
 * All the light for one place of the sun: { sky, sun, up, ground }. sky: W by H directions, red, green, blue and 1, from
 * straight down to straight up. sun: the sunlight on a surface that faces it. up: the light of the whole sky on flat
 * ground. ground: the light that comes back from the ground, whose color is land.
 */
export function light(sunDir, land) {
  const sky = new Float32Array(W * H * 4),
    sun = left(through(10, Math.max(sunDir[1], 0.01), 16)).map((v) => (v * SUN) / Math.PI),
    up = [0, 0, 0];
  let sum = 0;
  for (let j = H / 2; j < H; j++) {
    const el = ((j + 0.5) / H - 0.5) * Math.PI;
    for (let i = 0; i < W; i++) {
      const az = ((i + 0.5) / W - 0.5) * 2 * Math.PI,
        c = skyAt([Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)], sunDir),
        w = Math.cos(el) * Math.sin(el);
      sky.set([...c, 1], (j * W + i) * 4);
      for (let k = 0; k < 3; k++) up[k] += c[k] * w;
      sum += w;
    }
  }
  for (let k = 0; k < 3; k++) up[k] /= sum;
  const ground = land.map((v, k) => v * (sun[k] * Math.max(sunDir[1], 0) + up[k]));
  for (let j = 0; j < H / 2; j++) for (let i = 0; i < W; i++) sky.set([...ground, 1], (j * W + i) * 4);
  return { sky, sun, up, ground };
}

/** The sky in a direction, out of a table that is already made. */
export function read(sky, [x, y, z]) {
  const i = Math.min(W - 1, Math.floor((Math.atan2(z, x) / (2 * Math.PI) + 0.5) * W)),
    j = Math.min(H - 1, Math.floor((Math.asin(y) / Math.PI + 0.5) * H)),
    o = (j * W + i) * 4;
  return [sky[o], sky[o + 1], sky[o + 2]];
}

/** Directions spread evenly over the sky, however many are taken. */
export function spread(n) {
  const a = (0.5 + n * 0.7548776662466927) % 1,
    y = (0.5 + n * 0.5698402909980532) % 1,
    r = Math.sqrt(1 - y * y);
  return [r * Math.cos(a * 2 * Math.PI), y, r * Math.sin(a * 2 * Math.PI)];
}

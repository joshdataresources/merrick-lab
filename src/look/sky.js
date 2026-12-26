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
 * ground. ground: the light that comes back from the ground, whose color is land. every: works out each so many directions
 * only, and what is between them from those. That is for a sky that changes with each picture.
 */
export function light(sunDir, land, every = 1) {
  const sky = new Float32Array(W * H * 4),
    sun = left(through(10, Math.max(sunDir[1], 0.01), 16)).map((v) => (v * SUN) / Math.PI),
    up = [0, 0, 0];
  let sum = 0;
  const way = (i, j) => {
      const el = ((j + 0.5) / H - 0.5) * Math.PI,
        az = ((i + 0.5) / W - 0.5) * 2 * Math.PI;
      return skyAt([Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)], sunDir);
    },
    wide = W / every,
    // more rows close to the horizon, where the sky changes the most
    rows = every === 1 ? null : [0, 1, 2, 4, 7, 11, 16, 24, 34, 48, 63].map((r) => [r, Array.from({ length: wide }, (_, i) => way(i * every, H / 2 + r))]),
    mix = (p, q, k) => p.map((v, n) => v + (q[n] - v) * k),
    between = (i, j) => {
      const n = rows.findIndex(([r]) => r >= j - H / 2),
        [hi, b] = rows[n],
        [lo, a] = rows[Math.max(0, n - 1)],
        u = Math.floor(i / every),
        v = (u + 1) % wide,
        k = (i % every) / every;
      return mix(mix(a[u], a[v], k), mix(b[u], b[v], k), hi === lo ? 0 : (j - H / 2 - lo) / (hi - lo));
    };
  for (let j = H / 2; j < H; j++) {
    const el = ((j + 0.5) / H - 0.5) * Math.PI;
    for (let i = 0; i < W; i++) {
      const c = rows ? between(i, j) : way(i, j),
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

// The sky after the sun is down, against what a screen shows as white: up is overhead and low is over the horizon. warm: added
// around the place where the sun went down. on: what flat ground gets of it. cloud: the clouds. A look, not a measurement
const NIGHT_SKY = { up: [0.0088, 0.0135, 0.031], low: [0.064, 0.058, 0.07], warm: [0, 0, 0], on: [0.064, 0.078, 0.122], cloud: [0.038, 0.037, 0.049] },
  DUSK_SKY = { up: [0.05, 0.095, 0.26], low: [0.27, 0.27, 0.36], warm: [0.85, 0.34, 0.08], on: [0.13, 0.165, 0.29], cloud: [0.2, 0.175, 0.24] };
/** That light, from just after sunset at late 0 to the dark of the night at 1. white: how much light a screen shows as white. toSun: the way to where the sun went down. */
export function late(land, white, toSun, late_) {
  const mix = (k) => DUSK_SKY[k].map((v, i) => (v + (NIGHT_SKY[k][i] - v) * late_) * white),
    [over, low, warm, up, cloud] = ['up', 'low', 'warm', 'on', 'cloud'].map(mix),
    sky = new Float32Array(W * H * 4),
    ground = land.map((v, k) => v * up[k]),
    sunk = Math.atan2(toSun[2], toSun[0]);
  for (let j = 0; j < H; j++) {
    const el = Math.max(0, (j + 0.5) / H - 0.5) * 2,
      k = Math.pow(1 - el, 5),
      band = Math.exp(-el * 11);
    for (let i = 0; i < W; i++) {
      const near = Math.pow(0.5 + 0.5 * Math.cos(((i + 0.5) / W - 0.5) * 2 * Math.PI - sunk), 3),
        c = j < H / 2 ? ground : over.map((v, n) => v + (low[n] - v) * k + warm[n] * band * near);
      sky.set([...c, 1], (j * W + i) * 4);
    }
  }
  return { sky, sun: [0, 0, 0], up, ground, cloud };
}
/** The dark of the night: near black and blue overhead, with the faint glow of the towns around over the horizon. */
export const dark = (land, white) => late(land, white, [1, 0, 0], 1);
/** What the light of the sky makes of a cloud. */
const clouds = ({ cloud, up }) => cloud || up.map((v) => v * 1.15);
/** Between two lights: k of b, and the sun of a at the share that is over the horizon. */
export function between(a, b, k, share = 1) {
  const mix = (p, q) => p.map((v, i) => v + (q[i] - v) * k);
  return { sky: k ? mix(a.sky, b.sky) : a.sky, sun: mix(a.sun, b.sun).map((v) => v * share), up: mix(a.up, b.up), ground: mix(a.ground, b.ground), cloud: mix(clouds(a), clouds(b)) };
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

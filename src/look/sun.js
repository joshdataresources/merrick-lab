/* Pure: where the sun is over Merrick, from the day and the time on the clock. The formulas are the ones NOAA publishes. */
import { STATION } from '../view/place.js';

const RAD = Math.PI / 180;

/** The days to choose from: the longest, one with equal day and night, and the shortest. utc: hours from the clock to UTC. */
export const DAYS = {
  jun: { name: 'June 21', short: 'Jun 21', day: 172, utc: 4 },
  sep: { name: 'September 22', short: 'Sep 22', day: 265, utc: 4 },
  dec: { name: 'December 21', short: 'Dec 21', day: 355, utc: 5 },
};

/** The sun's height over the horizon and the direction it stands in, clockwise from north, both in degrees. hour: on the clock, 0 to 24. */
export function sunAt(key, hour) {
  const { day, utc } = DAYS[key],
    g = ((2 * Math.PI) / 365) * (day - 1 + (hour + utc - 12) / 24),
    late = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g)),
    d = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g),
    solar = hour * 60 + late + 4 * STATION.lon + 60 * utc, // minutes on a sundial
    h = (solar / 4 - 180) * RAD,
    lat = STATION.lat * RAD,
    up = Math.asin(Math.sin(lat) * Math.sin(d) + Math.cos(lat) * Math.cos(d) * Math.cos(h)),
    from = Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(lat) - Math.tan(d) * Math.cos(lat)) / RAD + 180;
  return { up: up / RAD, from: (from + 360) % 360 };
}

/** When the sun's middle crosses the horizon, in hours on the clock. */
export function daylight(key) {
  const cross = (lo, hi) => {
    const rising = sunAt(key, hi).up > sunAt(key, lo).up;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (sunAt(key, mid).up > 0 === rising) hi = mid;
      else lo = mid;
    }
    return (lo + hi) / 2;
  };
  return { rise: cross(3, 12), set: cross(13, 22.5) };
}

/** Whether it is night, 0 to 1. It gets dark from sunset until the sun is 6 degrees under the horizon, where street lamps are needed. */
export function nightAt(up) {
  const k = Math.max(0, Math.min(1, -up / 6));
  return k * k * (3 - 2 * k) + 0;
}

/** How much of the light of the day is gone from the Render look, 0 to 1. Eyes see most of it go in the first minutes after sunset. */
export const goneAt = (up) => 1 - (1 - nightAt(up)) ** 3;

/** How late it is after sunset, 0 to 1. The last light of the day is gone when the sun is 12 degrees under the horizon. */
export function lateness(up) {
  const k = Math.max(0, Math.min(1, (-up - 2) / 10));
  return k * k * (3 - 2 * k) + 0;
}

/** How high the sun is at Golden hour, about an hour before it sets: low enough for long shadows, and high enough to get into the streets. */
export const GOLDEN = 14;
/** Times to jump to on a day: the sun coming up, at its highest, GOLDEN degrees over the horizon before it sets, 3 under it, and dark for good. */
export function picks(key) {
  const all = Array.from({ length: 288 }, (_, i) => i / 12), // each 5 minutes, one step of the slider
    high = all.reduce((a, h) => (sunAt(key, h).up > sunAt(key, a).up ? h : a)),
    /** The time that comes closest to so many degrees, after midday or before it. */
    at = (up, before) => all.filter((h) => (before ? h < high : h > high)).reduce((a, h) => (Math.abs(sunAt(key, h).up - up) < Math.abs(sunAt(key, a).up - up) ? h : a));
  return { rise: at(0, true), day: high, golden: at(GOLDEN), dusk: at(-3), night: at(-18) };
}

/** How much of the sun is in the shadows, 0 to 1. It goes as the sun comes down to the horizon, and at night there is none. */
export function sunShare(up) {
  const k = Math.max(0, Math.min(1, up / 2.5));
  return k * k * (3 - 2 * k);
}

/** The time everyone starts with. */
export const START = { day: 'sep', hour: 15 };
/** The time that was kept as text, or the one to start with. */
export function timeFrom(text) {
  try {
    const { day, hour } = JSON.parse(text);
    if (Object.hasOwn(DAYS, day) && typeof hour === 'number' && hour >= 0 && hour <= 24) return { day, hour };
  } catch {
    // nothing that was kept can be read
  }
  return { ...START };
}

/** The way to the sun in the scene, where x is east, y is up and z is south. */
export const towardSun = ({ from, up }) => [Math.sin(from * RAD) * Math.cos(up * RAD), Math.sin(up * RAD), -Math.cos(from * RAD) * Math.cos(up * RAD)];

/** "3:15 pm" */
export function clock(hour) {
  const m = Math.round(hour * 60),
    h = Math.floor(m / 60) % 24;
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

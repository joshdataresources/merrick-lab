// The day and the time, one for the whole app: the map, the street and the export all have the light of it. It stays the same
// when one goes down to the street or comes back up, and the last time that was picked is kept in that browser.
import { app } from '../app.js';
import { fade } from '../scene/materials.js';
import { shine } from '../scene/renderer.js';
import { night } from './night.js';
import { setLight } from './render.js';
import { daylight, nightAt, sunAt, timeFrom } from './sun.js';

const KEY = 'merrick-lab-time',
  LONG = 20; // s from sunrise to sunset, when the day is played

let playing = null, // { back, rise, set, gone: s since sunrise was shown, last }
  was = -1;
const heard = []; // called when the time is another one
export const onTime = (f) => heard.push(f);

/** Puts the light of the time that is set on everything. Nothing is drawn again but the shadows. */
function light() {
  const s = sunAt(app.S.day, app.S.hour),
    n = nightAt(s.up);
  night.value = n;
  shine(s, n);
  setLight();
  if (n !== was) fade((was = n));
  app.shadows();
  for (const f of heard) f();
}

/** Another day, another time, or both. */
export function setTime(to) {
  playing = null;
  Object.assign(app.S, to);
  try {
    localStorage.setItem(KEY, JSON.stringify({ day: app.S.day, hour: app.S.hour }));
  } catch {
    // it works until the page closes
  }
  light();
}

export const isPlaying = () => !!playing;
/** Runs the time from sunrise to sunset. Then it is the time from before again. */
export function play() {
  playing = { gone: 0, last: performance.now(), back: app.S.hour, ...daylight(app.S.day) };
  app.S.hour = playing.rise;
  light();
}
export function stop() {
  if (!playing) return;
  app.S.hour = playing.back;
  playing = null;
  light();
}
function step() {
  if (!playing) return;
  const now = performance.now(),
    s = (now - playing.last) / 1000;
  playing.last = now;
  if (app.exporting) return; // the pictures of an export have one time
  playing.gone += Math.min(s, 0.5); // it waits while the page is not in front
  if (playing.gone >= LONG) return stop();
  app.S.hour = playing.rise + ((playing.set - playing.rise) * playing.gone) / LONG;
  light();
}

export function init() {
  let kept = null;
  try {
    kept = localStorage.getItem(KEY);
  } catch {
    // without it, everyone starts with the same time
  }
  Object.assign(app.S, timeFrom(kept));
  light();
  app.frames.push(step);
}

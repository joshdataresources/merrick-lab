// The sound of the town, made in the browser from noise and a few tones: wind and birds from above, and the street, steps and
// the train for whoever stands on it. Off until it is switched on.
import { app } from '../app.js';
import { scaleNow } from './life.js';

let ctx = null,
  mix = null,
  next = 0;

function noise(seconds, soft) {
  const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate),
    d = b.getChannelData(0);
  let v = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    v = soft ? (v + 0.02 * w) / 1.02 : w;
    d[i] = soft ? v * 3.5 : w * 0.5;
  }
  // the end runs into the start
  const n = Math.floor(ctx.sampleRate * 0.4);
  for (let i = 0; i < n; i++) d[i] = d[i] * (i / n) + d[d.length - n + i] * (1 - i / n);
  const s = ctx.createBufferSource();
  s.buffer = b;
  s.loop = true;
  s.start();
  return s;
}
function band(source, type, hz, q = 0.7) {
  const f = ctx.createBiquadFilter(),
    g = ctx.createGain();
  f.type = type;
  f.frequency.value = hz;
  f.Q.value = q;
  g.gain.value = 0;
  source.connect(f).connect(g).connect(mix.out);
  return g;
}
function start() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  mix = { out: ctx.createGain() };
  mix.out.gain.value = 0;
  mix.out.connect(ctx.destination);
  const [brown, white] = [noise(7, true), noise(5, false)];
  mix.wind = band(brown, 'bandpass', 380, 0.5);
  mix.town = band(brown, 'lowpass', 170);
  mix.street = band(white, 'bandpass', 620, 0.6);
  mix.talk = band(white, 'bandpass', 480, 5);
  mix.train = band(brown, 'lowpass', 95);
}

/** Two or three quick falling notes, like a small bird. */
function chirp(loud) {
  const t0 = ctx.currentTime,
    hz = 2600 + Math.random() * 1900,
    n = 2 + Math.floor(Math.random() * 3),
    pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
  if (pan.pan) pan.pan.value = Math.random() * 1.6 - 0.8;
  pan.connect(mix.out);
  for (let i = 0; i < n; i++) {
    const o = ctx.createOscillator(),
      g = ctx.createGain(),
      t = t0 + i * (0.1 + 0.05 * Math.random());
    o.frequency.setValueAtTime(hz * (1 + 0.12 * Math.random()), t);
    o.frequency.exponentialRampToValueAtTime(hz * 0.72, t + 0.08);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(loud, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    o.connect(g).connect(pan);
    o.start(t);
    o.stop(t + 0.12);
  }
}

/** A soft knock, for a block that is put down. */
export function knock() {
  if (!ctx || !app.S.sound) return;
  const t = ctx.currentTime,
    o = ctx.createOscillator(),
    g = ctx.createGain();
  o.frequency.setValueAtTime(190, t);
  o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
  g.gain.setValueAtTime(0.32, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  o.connect(g).connect(mix.out);
  o.start(t);
  o.stop(t + 0.22);
}

export function setSound(on) {
  if (on && !ctx) start();
  if (!ctx) return;
  if (on) ctx.resume();
  mix.out.gain.setTargetAtTime(on ? 0.55 : 0, ctx.currentTime, 0.4);
  if (!on) setTimeout(() => !app.S.sound && ctx.suspend(), 1800);
}

/** Mixes it for where the view is. Called for each picture. train: how far east the train is, in ft. */
export function hear(train) {
  if (!ctx || !app.S.sound) return;
  const now = ctx.currentTime;
  if (now < next) return;
  next = now + 0.25;
  const near = app.street ? 1 : Math.max(0, Math.min(0.7, (scaleNow() - 0.4) / 3)),
    life = app.S.life && !app.S.today ? 1 : 0.15,
    gust = 0.75 + 0.25 * Math.sin(now * 0.23) * Math.sin(now * 0.071 + 1),
    here = app.street ? app.street.at : [518, -330],
    far = Math.hypot((train ?? 1e5) - here[0], -330 - here[1]),
    to = (g, v) => g.gain.setTargetAtTime(v, now, 0.6);
  to(mix.wind, (0.5 - 0.34 * near) * gust);
  to(mix.town, 0.34 + 0.2 * near * life);
  to(mix.street, 0.012 + 0.085 * near * life * (0.7 + 0.3 * Math.sin(now * 0.5)));
  to(mix.talk, 0.05 * near * life * (0.5 + 0.5 * Math.sin(now * 1.7) * Math.sin(now * 0.9)));
  to(mix.train, life * (0.25 + near) * 0.9 * Math.exp(-far / 520));
  if (Math.random() < 0.13) chirp(0.035 + 0.03 * Math.random());
}

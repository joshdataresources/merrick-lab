// The time of day, on a card under the panel: the day, the time as a list of the 24 hours, a slider through all of them, the day
// played from sunrise to sunset, and five times to jump to. All of them show the same time, whichever one it was picked with.
// It is the only place for it, and it is there on the map and on the street.
import { app } from '../app.js';
import { isPlaying, onTime, play, setTime, stop } from '../look/time.js';
import { clock, DAYS, daylight, picks, GOLDEN } from '../look/sun.js';

const $ = (id) => document.getElementById(id),
  PICKS = [
    ['rise', 'Sunrise', ({ rise }) => `The sun comes up at ${clock(rise)}.`],
    ['day', 'Day', () => 'When the sun is highest.'],
    ['golden', 'Golden hour', ({ set }) => `The sun is ${GOLDEN} degrees over the horizon, before it sets at ${clock(set)}.`],
    ['dusk', 'Dusk', () => 'The sun is 3 degrees under the horizon, and the lights come on.'],
    ['night', 'Night', () => 'When it is fully dark.'],
  ],
  ICON = {
    play: '<path d="M8 5.500v13l11-6.500z" fill="currentColor"/>',
    stop: '<rect x="6.500" y="6.500" width="11" height="11" rx="1.500" fill="currentColor"/>',
  },
  options = (list) => list.map(([v, name]) => `<option value="${v}">${name}</option>`).join(''),
  share = (hour) => (hour / 24).toFixed(5);

let times, // of the day that is set
  drawn = '', // the day and what the button does, as they are drawn
  between; // the line in the list for a time that is not a full hour

/** Shows the time in the list of hours. One between two hours gets a line of its own there, for as long as it is the time. */
function showClock(hour) {
  const list = $('clock'),
    m = Math.round(hour * 60) % 1440;
  if (m % 60) {
    const after = list.querySelector(`[value="${m - (m % 60)}"]`);
    between.value = m;
    between.textContent = clock(hour);
    if (after.nextSibling !== between) after.after(between);
  } else between.remove();
  list.value = m;
}

/** What changes with the time. The rest is drawn once. */
function show() {
  const { day, hour } = app.S,
    now = isPlaying();
  if (`${day} ${now}` !== drawn) {
    drawn = `${day} ${now}`;
    times = picks(day);
    const sun = daylight(day),
      el = $('time');
    $('day').value = day;
    el.style.setProperty('--rise', share(sun.rise));
    el.style.setProperty('--set', share(sun.set));
    for (const [k, , tip] of PICKS) el.querySelector(`[data-pick="${k}"]`).dataset.tip = tip(sun);
    $('play').innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[now ? 'stop' : 'play']}</svg>`;
    $('play').setAttribute('aria-label', now ? 'Stop' : 'Play the day');
    $('play').dataset.tip = now ? 'Stops, and goes back to your time.' : 'Play the day: runs the shadows from sunrise to sunset.';
  }
  $('hour').value = Math.round(hour * 60);
  $('hour').setAttribute('aria-valuetext', clock(hour));
  showClock(hour);
  for (const b of document.querySelectorAll('#time [data-pick]')) b.setAttribute('aria-pressed', !now && Math.abs(times[b.dataset.pick] - hour) < 0.01);
}

export function init() {
  const el = $('time');
  el.innerHTML = `
    <div class="when">
      <label for="day">Date</label><select id="day" data-tip="The longest day, one with equal day and night, and the shortest.">${options(Object.entries(DAYS).map(([k, d]) => [k, d.short]))}</select>
      <label for="clock">Time</label><select id="clock">${options(Array.from({ length: 24 }, (_, h) => [h * 60, clock(h)]))}</select>
    </div>
    <div class="hours"><button id="play"></button><input type="range" id="hour" min="0" max="1440" step="5" aria-label="Time of day" /></div>
    <div class="picks" role="group" aria-label="Times to jump to">${PICKS.map(([k, name]) => `<button data-pick="${k}">${name}</button>`).join('')}</div>`;
  between = document.createElement('option');
  $('day').addEventListener('change', (e) => setTime({ day: e.target.value }));
  $('clock').addEventListener('change', (e) => setTime({ hour: e.target.value / 60 }));
  // the list would run along while the day is played, so it opens at the time that was set
  $('clock').addEventListener('pointerdown', stop);
  $('clock').addEventListener('keydown', (e) => e.key !== 'Tab' && stop());
  $('hour').addEventListener('input', (e) => setTime({ hour: e.target.value / 60 }));
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'play') isPlaying() ? stop() : play();
    else setTime({ hour: times[b.dataset.pick] });
  });
  onTime(show);
  show();
  // in a narrow window what the colors mean has the whole width, and the columns stand over it
  const low = $('legend'),
    tell = () => document.documentElement.style.setProperty('--low', `${low.offsetHeight}px`);
  new ResizeObserver(tell).observe(low);
  tell();
}

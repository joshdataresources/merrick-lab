// The time of day, at the bottom: the day, a slider through its 24 hours, four times to jump to, and the day played from
// sunrise to sunset. It is the only place for it, and it is there on the map and on the street.
import { app } from '../app.js';
import { isPlaying, onTime, play, setTime, stop } from '../look/time.js';
import { clock, DAYS, daylight, picks } from '../look/sun.js';

const $ = (id) => document.getElementById(id),
  PICKS = [
    ['day', 'Day', 'When the sun is highest.'],
    ['golden', 'Golden hour', 'The sun is 6 degrees over the horizon, before it sets.'],
    ['dusk', 'Dusk', 'The sun is 3 degrees under the horizon, and the lights come on.'],
    ['night', 'Night', 'When it is fully dark.'],
  ],
  ICON = {
    play: '<path d="M8 5.500v13l11-6.500z" fill="currentColor"/>',
    stop: '<rect x="6.500" y="6.500" width="11" height="11" rx="1.500" fill="currentColor"/>',
  },
  share = (hour) => (hour / 24).toFixed(5);

let times, // of the day that is set
  drawn = ''; // the day and what the button does, as they are drawn

/** What changes with the time. The rest is drawn once. */
function show() {
  const { day, hour } = app.S,
    now = isPlaying();
  if (`${day} ${now}` !== drawn) {
    drawn = `${day} ${now}`;
    times = picks(day);
    const { rise, set } = daylight(day),
      el = $('time');
    $('day').value = day;
    el.style.setProperty('--rise', share(rise));
    el.style.setProperty('--set', share(set));
    el.querySelector('[data-mark="rise"]').dataset.tip = clock(rise);
    el.querySelector('[data-mark="set"]').dataset.tip = clock(set);
    $('play').innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[now ? 'stop' : 'play']}</svg>`;
    $('play').setAttribute('aria-label', now ? 'Stop' : 'Play the day');
    $('play').dataset.tip = now ? 'Stops, and goes back to your time.' : 'Play the day: runs the shadows from sunrise to sunset.';
  }
  $('hour').value = Math.round(hour * 60);
  $('hour').setAttribute('aria-valuetext', clock(hour));
  $('clock').textContent = clock(hour);
  for (const b of document.querySelectorAll('#time [data-pick]')) b.setAttribute('aria-pressed', !now && Math.abs(times[b.dataset.pick] - hour) < 0.01);
}

export function init() {
  const el = $('time');
  el.innerHTML = `
    <select id="day" aria-label="Day" data-tip="The longest day, one with equal day and night, and the shortest.">${Object.entries(DAYS).map(([k, d]) => `<option value="${k}">${d.short}</option>`).join('')}</select>
    <button id="play"></button>
    <div class="hours"><input type="range" id="hour" min="0" max="1440" step="5" aria-label="Time of day" /><span data-mark="rise">Sunrise</span><span data-mark="set">Sunset</span></div>
    <output id="clock" for="hour"></output>
    <div class="picks" role="group" aria-label="Times to jump to">${PICKS.map(([k, l, t]) => `<button data-pick="${k}" data-tip="${t}">${l}</button>`).join('')}</div>`;
  $('day').addEventListener('change', (e) => setTime({ day: e.target.value }));
  $('hour').addEventListener('input', (e) => setTime({ hour: e.target.value / 60 }));
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'play') isPlaying() ? stop() : play();
    else setTime({ hour: times[b.dataset.pick] });
  });
  onTime(show);
  show();
  // in a narrow window the columns stand over it, and move up when it needs two rows
  const low = el.parentNode,
    tell = () => document.documentElement.style.setProperty('--low', `${low.offsetHeight}px`);
  new ResizeObserver(tell).observe(low);
  tell();
}

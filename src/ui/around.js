// Getting around, at the bottom middle beside the time: a compass, on the map and on the street.
import { app } from '../app.js';
import { lightNow } from '../look/render.js';
import { heading, turnTo } from '../scene/cameras.js';
import { apart, nextUp, onRing, streetsUp } from '../view/north.js';
import { face, facing } from '../view/street.js';

// a ring, a needle whose dark half points to true north, its N, and the sun where it stands now
const COMPASS = `<button class="ri" id="compass"><svg viewBox="0 0 48 48" aria-hidden="true">
  <circle class="ring" cx="24" cy="24" r="14.500"/>
  <g class="turns"><path class="to" d="M24 12.500l3.400 11.500h-6.800z"/><path class="fro" d="M24 35.500l3.400-11.500h-6.800z"/><text class="n" x="24" y="5">N</text></g>
  <circle class="sun" cx="24" cy="9.500" r="3"/></svg></button>`;

let shown = '';
/** Turns the needle with the view, and moves the sun on the ring. */
function point() {
  const b = document.getElementById('compass'),
    now = app.street ? facing() : heading(),
    { up, from } = lightNow(),
    n = onRing(0, now),
    s = onRing(from, now),
    north = Math.abs(apart(now, 0)) < 0.5,
    is = [n.toFixed(1), s.toFixed(1), up > 0, north, !!app.street].join();
  if (is === shown) return;
  shown = is;
  b.querySelector('.turns').setAttribute('transform', `rotate(${n.toFixed(1)} 24 24)`);
  // the letter goes around with the needle and stays upright
  b.querySelector('.n').setAttribute('transform', `rotate(${(-n).toFixed(1)} 24 5)`);
  const sun = b.querySelector('.sun');
  sun.setAttribute('transform', `rotate(${s.toFixed(1)} 24 24)`);
  sun.style.display = up > 0 ? '' : 'none';
  b.dataset.tip = app.street ? 'Face true north' : north ? 'True north is up. Line the view up with the streets' : 'Put true north up';
  b.setAttribute('aria-label', `Compass. ${b.dataset.tip}`);
}

export function init() {
  const el = document.getElementById('around');
  el.innerHTML = COMPASS;
  point();
  el.addEventListener('click', (e) => {
    if (e.target.closest('#compass')) app.street ? face(0) : turnTo(nextUp(heading(), streetsUp(app.design.turn)));
  });
  app.frames.push(point);
}

// Getting around, at the bottom middle beside the time: what a drag on the model does, and a compass. Select, Move and Orbit are
// tools like the ones at the top left, so one of all of them is on. The street has only the compass.
import { app } from '../app.js';
import { lightNow } from '../look/render.js';
import { heading, turnTo } from '../scene/cameras.js';
import { apart, nextUp, onRing, streetsUp } from '../view/north.js';
import { face, facing } from '../view/street.js';
import { hold, setTool } from './blocks.js';
import { free, freeSpace, plain } from './keys.js';

const WAYS = [
  ['select', 'Select', 'V', '', '<path d="M7 3.500l11 9.500-5.300.900 3 5.900-2.600 1.300-3-5.900-3.100 3.700z"/>'],
  ['move', 'Move', 'H', 'Dragging slides the view and changes nothing on the board. Hold Space to do it for a moment with any tool.', '<path d="M8 12.500V6.300a1.400 1.400 0 012.800 0V11 4.700a1.400 1.400 0 012.800 0V11 5.900a1.400 1.400 0 012.800 0V12 8.300a1.400 1.400 0 012.800 0V14.500c0 3.700-2.400 6.200-5.900 6.200-2.700 0-4.200-1-5.500-3.100L4.500 13.200c-.900-1.500 1-2.900 2.200-1.700z"/>'],
  ['orbit', 'Orbit', 'O', 'Dragging turns the view and changes nothing on the board.', '<path d="M20.300 9.200C18.900 7.300 15.700 6 12 6c-5 0-9 2.500-9 5.500S7 17 12 17c1 0 1.900-.100 2.800-.300"/><path d="M12.300 13.700l2.900 2.900-2.700 3.100M12 3v5.500"/>'],
];
const way = ([k, name, key, tip, art]) => `<button class="ri" data-tool="${k}" data-tip="${tip}" data-keys="${key}" aria-keyshortcuts="${key}" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true">${art}</svg><span>${name}</span></button>`;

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
  document.getElementById('ways').hidden = !!app.street;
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
  el.innerHTML = `<div class="ways" id="ways" role="group" aria-label="What a drag does">${WAYS.map(way).join('')}</div>${COMPASS}`;
  setTool('select');
  point();
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b?.id === 'compass') app.street ? face(0) : turnTo(nextUp(heading(), streetsUp(app.design.turn)));
    else if (b) setTool(b.dataset.tool);
  });
  addEventListener('keydown', (e) => {
    if (app.street || !plain(e)) return;
    if (e.key === ' ' && freeSpace(e)) {
      e.preventDefault(); // or it scrolls, and presses what was clicked last
      if (!e.repeat) hold(true);
      return;
    }
    const w = !e.repeat && free(e) && WAYS.find(([, , key]) => key === e.key.toUpperCase());
    if (!w) return;
    e.preventDefault();
    setTool(w[0]);
  });
  addEventListener('keyup', (e) => {
    if (e.key !== ' ' || !app.hand) return;
    e.preventDefault();
    hold(false);
  });
  addEventListener('blur', () => hold(false));
  app.frames.push(point);
}

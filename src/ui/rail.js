// The view, at the bottom left: closer and further, how it looks at the board, where from, and a compass.
import { app } from '../app.js';
import { lightNow } from '../look/render.js';
import { goDown, goUp } from './panel.js';
import { fit, heading, isIso, isTop, lookDown, toggleCamera, turnTo, zoomBy } from '../scene/cameras.js';
import { apart, nextUp, onRing, streetsUp } from '../view/north.js';
import { face, facing } from '../view/street.js';

const ICON = {
  in: '<circle cx="11" cy="11" r="7"/><path d="M8 11h6M11 8v6M16 16l5 5"/>',
  out: '<circle cx="11" cy="11" r="7"/><path d="M8 11h6M16 16l5 5"/>',
  iso: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
  persp: '<path d="M3 20L9 6h6l6 14z"/><path d="M6 13h12"/>',
  top: '<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M4 10h16M11 10v10"/>',
  town: '<path d="M4 21V9l6-4v16M10 21V11h10v10M14 15h2M2 21h20"/>',
  street: '<circle cx="12" cy="5" r="2.500"/><path d="M12 8v7M8.500 11h7M12 15l-3 6M12 15l3 6"/>',
  leave: '<path d="M12 20V5M6 11l6-6 6 6"/>',
  all: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
};
const btn = (id, icon, label, title) =>
  `<button class="ri" id="${id}" title="${title}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[icon]}</svg><span>${label}</span></button>`;
// a ring, a needle whose dark half points to true north, its N, and the sun where it stands now
const COMPASS = `<button class="ri" id="compass"><svg viewBox="0 0 48 48" aria-hidden="true">
  <circle class="ring" cx="24" cy="24" r="14.500"/>
  <g class="turns"><path class="to" d="M24 12.500l3.400 11.500h-6.800z"/><path class="fro" d="M24 35.500l3.400-11.500h-6.800z"/><text class="n" x="24" y="5">N</text></g>
  <circle class="sun" cx="24" cy="9.500" r="3"/></svg></button>`;
const pair = (...b) => `<div class="rcol">${b.join('')}</div>`;

export function init() {
  const el = document.getElementById('rail');
  let whole = false; // the whole model was asked for last, so the same button goes back to downtown
  let shown = '';
  /** Turns the needle with the view, and moves the sun on the ring. */
  const point = () => {
    const b = document.getElementById('compass'),
      now = app.street ? facing() : heading(),
      { up, from } = lightNow(),
      n = onRing(0, now),
      s = onRing(from, now),
      north = Math.abs(apart(now, 0)) < 0.5,
      is = [n.toFixed(1), s.toFixed(1), up > 0, north, !!app.street].join();
    if (!b || is === shown) return;
    shown = is;
    b.querySelector('.turns').setAttribute('transform', `rotate(${n.toFixed(1)} 24 24)`);
    // the letter goes around with the needle and stays upright
    b.querySelector('.n').setAttribute('transform', `rotate(${(-n).toFixed(1)} 24 5)`);
    const sun = b.querySelector('.sun');
    sun.setAttribute('transform', `rotate(${s.toFixed(1)} 24 24)`);
    sun.style.display = up > 0 ? '' : 'none';
    b.title = app.street ? 'Face true north' : north ? 'True north is up. Line the view up with the streets' : 'Put true north up';
    b.setAttribute('aria-label', `Compass. ${b.title}`);
  };
  const draw = () => {
    el.classList.toggle('one', !!app.street);
    shown = '';
    if (app.street) {
      el.innerHTML = btn('leave', 'leave', 'Go up', 'Back to the view from above') + COMPASS;
      return point();
    }
    el.innerHTML =
      pair(btn('zin', 'in', 'In', 'Zoom in'), btn('zout', 'out', 'Out', 'Zoom out')) +
      pair(
        isIso() ? btn('cam', 'persp', 'Persp', 'Isometric now. Switch to perspective') : btn('cam', 'iso', 'Iso', 'Perspective now. Switch to isometric'),
        btn('look', 'top', isTop() ? 'Tilt' : 'Top', isTop() ? 'From above now. Tilt the view back' : 'Look straight down'),
      ) +
      pair(
        whole ? btn('all', 'town', 'Center', 'Show downtown') : btn('all', 'all', 'All', 'Show the whole model'),
        app.S.today ? '' : btn('street', 'street', 'Street', 'Stand on the sidewalk'),
      ) +
      pair(COMPASS);
    point();
  };
  draw();
  const again = (id) => {
    draw();
    document.getElementById(id).focus();
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'zin') zoomBy(1.3);
    if (b.id === 'zout') zoomBy(1 / 1.3);
    if (b.id === 'all') {
      fit(whole ? 'downtown' : 'all');
      whole = !whole;
      again('all');
    }
    if (b.id === 'street') goDown();
    if (b.id === 'leave') goUp();
    if (b.id === 'look') {
      lookDown(!isTop());
      again('look');
    }
    if (b.id === 'compass') app.street ? face(0) : turnTo(nextUp(heading(), streetsUp(app.design.turn)));
    if (b.id === 'cam') {
      toggleCamera();
      again('cam');
    }
  });
  app.drawRail = draw;
  app.frames.push(point);
  // turning the view by hand leaves the one from above
  let top = isTop();
  app.frames.push(() => !app.street && isTop() !== top && ((top = isTop()), document.activeElement?.id !== 'look' && draw()));
}

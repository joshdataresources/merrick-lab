// The view, at the bottom left: Move and Orbit, closer and further, how it looks at the board, and where from. On the street
// there is only the way up, and that is at the top.
import { app } from '../app.js';
import { press, toggle, tool } from './blocks.js';
import { free, named, plain, pressed, VIEW } from './keys.js';
import { goDown, goUp } from './panel.js';
import { fit, isIso, isTop, lookDown, toggleCamera, zoomBy } from '../scene/cameras.js';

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
const btn = (id, icon, label, title, off) =>
  `<button class="ri" id="${id}" data-tip="${title}" aria-keyshortcuts="${VIEW[id]}"${off ? ' disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[icon]}</svg><span>${named(label, VIEW[id])}</span></button>`;

export function init() {
  const el = document.getElementById('rail');
  let whole = false; // the whole model was asked for last, so the same button goes back to downtown
  const draw = () => {
    el.classList.toggle('one', !!app.street);
    if (app.street) return void (el.innerHTML = btn('leave', 'leave', 'Go up', 'Back to the view from above'));
    el.innerHTML = [
      tool('move', 'ri'),
      tool('orbit', 'ri'),
      btn('zin', 'in', 'In', 'Zoom in'),
      btn('zout', 'out', 'Out', 'Zoom out'),
      btn('street', 'street', 'Street', app.S.today ? 'Only on your board' : 'Stand on the sidewalk', app.S.today),
      isIso() ? btn('cam', 'persp', 'Persp', 'Isometric now. Switch to perspective') : btn('cam', 'iso', 'Iso', 'Perspective now. Switch to isometric'),
      btn('look', 'top', isTop() ? 'Tilt' : 'Top', isTop() ? 'From above now. Tilt the view back' : 'Look straight down'),
      whole ? btn('all', 'town', 'Center', 'Show downtown') : btn('all', 'all', 'All', 'Show the whole model'),
    ].join('');
    press();
  };
  draw();
  // a key presses its button, where that is there and can be pressed
  addEventListener('keydown', (e) => {
    const id = plain(e) && free(e) && (!e.repeat || '+−'.includes(pressed(e))) && Object.keys(VIEW).find((k) => VIEW[k] === pressed(e) && el.querySelector(`#${k}:enabled`));
    if (!id) return;
    e.preventDefault();
    el.querySelector(`#${id}`).click();
  });
  const again = (id) => {
    draw();
    document.getElementById(id).focus();
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tool) toggle(b.dataset.tool);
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
    if (b.id === 'cam') {
      toggleCamera();
      again('cam');
    }
  });
  app.drawRail = draw;
  // turning the view by hand leaves the one from above
  let top = isTop();
  app.frames.push(() => !app.street && isTop() !== top && ((top = isTop()), document.activeElement?.id !== 'look' && draw()));
}

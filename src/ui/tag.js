// The small label that says how big something is, next to what it is about.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { onMap } from '../scene/design.js';

const v = new THREE.Vector3();
let spot = null; // { p, h } in the design's axes

/** Shows some lines of text over a point, or takes them away without any. */
export function tag(text, p, h = 0) {
  const el = document.getElementById('tag');
  spot = text ? { p, h } : null;
  el.hidden = !text;
  if (!text) return;
  if (el.textContent !== text) el.textContent = text;
  follow();
}

function follow() {
  if (!spot) return;
  const el = document.getElementById('tag'),
    [X, Z] = onMap(spot.p);
  v.set(X, spot.h, Z).project(app.cam);
  // near the top of the screen it goes under the point, clear of the bar
  const y = ((1 - v.y) / 2) * app.VH;
  el.style.left = `${Math.max(90, Math.min(app.VW - 90, ((v.x + 1) / 2) * app.VW))}px`;
  el.style.top = `${y}px`;
  el.classList.toggle('low', y < 170);
}

export function init() {
  app.frames.push(follow);
}

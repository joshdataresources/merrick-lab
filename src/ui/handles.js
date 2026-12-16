// Four handles around the building or parking that is picked. Pulling one moves that side out over more lots, or in.
import { app } from '../app.js';
import { change, tryOut } from '../changes.js';
import { polyArea } from '../layout/clip.js';
import { groundOf, snap, spacesIn } from '../layout/edits.js';
import { onMap, reshape } from '../scene/design.js';
import { buildDowntownScene } from '../scene/downtown.js';
import THREE from '../three-global.js';
import { onGround } from './pointer.js';
import { spacesText } from './spaces.js';

const SIDES = { north: [0, 1], south: [0, -1], east: [1, 0], west: [-1, 0] };
const OUT = 24; // px from the side to its handle
const KEY = 10; // ft for each press of an arrow key
const v = new THREE.Vector3();
let pull = null; // { id, side, from, by, shape } while one is held

const now = () => {
  const b = app.sel == null || app.S.view !== 'design' || app.joining || app.tool || !app.town.visible ? null : pull && pull.shape ? pull.shape : app.P[app.sel];
  return b && !b.open && b.into === undefined && (app.held == null || pull) ? b : null;
};

/** The middle of one side: where a line from the center in that direction leaves the building. */
function sideOf(polys, [sx, sy]) {
  const pts = polys.flatMap((p) => p[0]),
    mid = [0, 1].map((k) => (Math.min(...pts.map((c) => c[k])) + Math.max(...pts.map((c) => c[k]))) / 2),
    a = sx ? 0 : 1, // the way it moves
    c = 1 - a,
    s = sx + sy;
  let far = -Infinity;
  for (const [r] of polys)
    r.forEach((p, i) => {
      const q = r[(i + 1) % r.length];
      if (p[c] > mid[c] !== q[c] > mid[c]) far = Math.max(far, s * (p[a] + ((mid[c] - p[c]) / (q[c] - p[c])) * (q[a] - p[a])));
    });
  if (far === -Infinity) far = Math.max(...pts.map((p) => s * p[a]));
  const out = [...mid];
  out[a] = s * far;
  return out;
}

function screen([x, y], h) {
  const [X, Z] = onMap([x, y]);
  v.set(X, h, Z).project(app.cam);
  return [((v.x + 1) / 2) * app.VW, ((1 - v.y) / 2) * app.VH];
}

/** Keeps the handles at the sides while the view turns. */
function follow() {
  const b = now();
  for (const el of document.querySelectorAll('#handles button')) {
    el.hidden = !b || (pull && pull.side !== el.dataset.side);
    if (el.hidden) continue;
    const dir = SIDES[el.dataset.side],
      p = sideOf(groundOf(b), dir),
      [x, y] = screen(p, b.up || 0),
      [x1, y1] = screen([p[0] + dir[0] * 20, p[1] + dir[1] * 20], b.up || 0),
      l = Math.hypot(x1 - x, y1 - y) || 1;
    el.style.left = `${x + ((x1 - x) / l) * OUT}px`;
    el.style.top = `${y + ((y1 - y) / l) * OUT}px`;
    el.firstElementChild.style.transform = `rotate(${Math.atan2(y1 - y, x1 - x)}rad)`;
  }
  const tag = document.getElementById('size');
  tag.hidden = !pull || !b;
  if (tag.hidden) return;
  const el = document.querySelector(`#handles [data-side="${pull.side}"]`);
  tag.style.left = el.style.left;
  tag.style.top = el.style.top;
  tag.textContent = `${Math.round(area(b)).toLocaleString('en-US')} sq ft${b.deck || b.lot ? `\n${spacesText([spacesIn(b, app.perSpace)])}` : ''}`;
}

const area = (b) => groundOf(b).reduce((a, p) => a + polyArea(p), 0);
const same = (a, b) => Math.abs(area(a) - area(b)) < 1;
const along = (p, [sx, sy]) => p[0] * sx + p[1] * sy;

function end(keep) {
  if (!pull) return;
  const { id, side, by } = pull;
  pull = null;
  app.held = null;
  if (keep && Math.abs(by) >= 1) change({ do: 'pull', id, side, by });
  else buildDowntownScene();
}

export function init() {
  const box = document.getElementById('handles');
  box.innerHTML = `${Object.keys(SIDES)
    .map((s) => `<button data-side="${s}" aria-label="Stretch the ${s} side" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg></button>`)
    .join('')}<span class="name pin" id="size" hidden></span>`;
  box.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('button'),
      b = now();
    if (!el || e.button || !b || pull) return;
    const at = onGround(e, b.up || 0);
    if (!at) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    pull = { id: b.id, side: el.dataset.side, from: along(at, SIDES[el.dataset.side]), by: 0, base: b, pointer: e.pointerId };
    // edges to stop at: every lot, and what stands on them
    pull.near = [...app.plan.filter((l) => l.open || l.site).map((l) => l.foot), ...app.P.filter((m) => m.into === undefined && !m.open && m.id !== b.id).map(groundOf)];
    app.held = b.id;
    buildDowntownScene();
  });
  box.addEventListener('pointermove', (e) => {
    if (!pull || e.pointerId !== pull.pointer) return;
    const at = onGround(e, pull.base.up || 0);
    if (!at) return;
    const by = Math.round(snap(pull.base, pull.side, along(at, SIDES[pull.side]) - pull.from, pull.near) * 10) / 10;
    if (by === pull.by) return;
    const shape = by ? tryOut({ do: 'pull', id: pull.id, side: pull.side, by })[pull.id] : pull.base;
    // pushed in too far, or up against a street: it stays as it was a moment ago
    if (by && same(shape, pull.base)) return;
    pull.by = by;
    pull.shape = shape;
    reshape(pull.shape);
    app.shadows();
  });
  box.addEventListener('pointerup', () => end(true));
  box.addEventListener('pointercancel', () => end(false));
  box.addEventListener('keydown', (e) => {
    const el = e.target.closest('button'),
      n = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!el || !n || pull || !now()) return;
    e.preventDefault();
    const op = { do: 'pull', id: app.sel, side: el.dataset.side, by: n * KEY };
    if (!same(tryOut(op)[app.sel], app.P[app.sel])) change(op);
  });
  addEventListener('keydown', (e) => e.key === 'Escape' && pull && (e.stopImmediatePropagation(), end(false)), true);
  app.frames.push(follow);
}

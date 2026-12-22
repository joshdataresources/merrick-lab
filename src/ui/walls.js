// Handles on the sides of a shape: on the lot lines of a lot that is picked, and on the walls of the floors that are being
// shaped. Pulling one moves that side alone, out or in.
import THREE from '../three-global.js';
import { app, onBoard } from '../app.js';
import { change, tryOut } from '../changes.js';
import { lotAt } from '../layout/board.js';
import { polyArea } from '../layout/clip.js';
import { wallsIn } from '../layout/form.js';
import { sizeText } from '../layout/shape.js';
import { settle } from '../scene/cameras.js';
import { around, mark, onMap } from '../scene/design.js';
import { C } from '../scene/materials.js';
import { ZONES } from '../rules/zones.js';
import { onGround } from './pointer.js';
import { tag } from './tag.js';

const OUT = 20, // px from the side to its handle
  ROOM = 30, // px. A side shorter than this on the screen has no handle until one zooms in
  SNAP = 5, // ft. A side goes to a corner beside it when it comes this close
  KEY = 5; // ft for each press of an arrow key
const v = new THREE.Vector3();
const area = (polys) => polys.reduce((a, p) => a + polyArea(p), 0);
let pull = null; // { w, by, at, pointer } while one is held
let source = null; // { list, h, op, near, show, done } of what has handles now
let known = null;

/** The lot lines of the picked lot that can move: the ones with another lot behind them that can give or take. */
function lotLines() {
  if (!onBoard() || app.street || app.detail || app.S.layer !== 'lot' || app.tool !== 'select' || app.joining || app.sel == null) return null;
  const a = app.P[app.sel];
  if (!a?.cell || a.into !== undefined || a.kept) return null;
  if (known?.a === a) return known.source;
  const mid = (w, d) => [0, 1].map((k) => (w.wall[0][k] + w.wall[1][k]) / 2 + w.n[k] * d),
    beside = (w) => {
      const c = lotAt(app.P, mid(w, 4));
      return c && c.id !== a.id && !c.kept && (c.zone === a.zone || !(ZONES[c.zone].fixed || ZONES[a.zone].fixed));
    };
  known = {
    a,
    source: {
      kind: 'lot',
      list: wallsIn(a.foot, 12).filter(beside),
      h: 1,
      op: (w, by) => ({ do: 'line', id: a.id, wall: w.wall, by }),
      near: app.P.filter((c) => c.cell && c.into === undefined && c.id !== a.id).flatMap((c) => c.foot.flatMap((p) => p[0])),
      show: (V) => {
        const was = area(a.foot),
          now = V ? V.P[a.id].foot : a.foot;
        mark('limit', around(now, C.lots3d, { px: 4 }));
        return `Lot\n${sizeText(now)}\n${Math.round(area(now)).toLocaleString('en-US')} sq ft${Math.abs(area(now) - was) > 1 ? ` (${area(now) > was ? '+' : '−'}${Math.abs(Math.round(area(now) - was)).toLocaleString('en-US')})` : ''}`;
      },
    },
  };
  return known.source;
}

/** What else can have handles, such as the floors that are being shaped. */
export const sources = [lotLines];

function screen([x, y], h) {
  const [X, Z] = onMap([x, y]);
  v.set(X, h, Z).project(app.cam);
  return [((v.x + 1) / 2) * app.VW, ((1 - v.y) / 2) * app.VH, v.z];
}
const middle = (w, by = 0) => [0, 1].map((k) => (w.wall[0][k] + w.wall[1][k]) / 2 + w.n[k] * by);

function follow() {
  const box = document.getElementById('walls');
  if (!pull) source = sources.reduce((m, f) => m || f(), null);
  const list = source?.list || [];
  while (box.children.length < list.length) {
    const b = document.createElement('button');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16M8 7l-5 5 5 5M16 7l5 5-5 5"/></svg>';
    b.dataset.wall = box.children.length;
    box.append(b);
  }
  [...box.children].forEach((el, i) => {
    const w = list[i];
    el.hidden = !w || (pull && pull.w !== w);
    if (el.hidden) return;
    const by = pull ? pull.by : 0,
      m = middle(w, by),
      [x, y] = screen(m, source.h),
      [x1, y1] = screen([m[0] + w.n[0] * 20, m[1] + w.n[1] * 20], source.h),
      [ax, ay] = screen(w.wall[0], source.h),
      [bx, by_] = screen(w.wall[1], source.h),
      l = Math.hypot(x1 - x, y1 - y) || 1;
    el.hidden = !pull && Math.hypot(ax - bx, ay - by_) < ROOM;
    el.className = source.kind;
    el.setAttribute('aria-label', source.kind === 'lot' ? 'Move this lot line' : 'Move this wall');
    el.style.left = `${x + ((x1 - x) / l) * OUT}px`;
    el.style.top = `${y + ((y1 - y) / l) * OUT}px`;
    el.firstElementChild.style.transform = `rotate(${Math.atan2(y1 - y, x1 - x)}rad)`;
  });
}

const along = (p, n) => p[0] * n[0] + p[1] * n[1];
/** Whole feet, or a corner that is close, so sides line up. */
function snapped(w, by) {
  const from = along(w.wall[0], w.n),
    mid = middle(w),
    t = [-w.n[1], w.n[0]],
    stops = source.near.filter((p) => Math.abs(along([p[0] - mid[0], p[1] - mid[1]], t)) < w.len / 2 + 120).map((p) => along(p, w.n) - from).filter((d) => Math.abs(d - by) < SNAP && Math.abs(d) > 0.5);
  return stops.length ? Math.round(stops.reduce((a, b) => (Math.abs(a - by) < Math.abs(b - by) ? a : b)) * 10) / 10 : Math.round(by);
}

function end(keep) {
  if (!pull) return;
  const { w, by, ok } = pull,
    { op, done } = source;
  pull = null;
  known = null;
  mark('limit', null);
  tag(null);
  app.ctl.enabled = true;
  if (!(keep && ok && by && change(op(w, by), { pick: true }))) done?.();
  follow();
}

export function init() {
  const box = document.createElement('div');
  box.id = 'walls';
  document.getElementById('handles').append(box);
  box.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-wall]');
    if (!el || e.button || pull || !source) return;
    settle();
    const at = onGround(e, source.h);
    if (!at) return;
    e.preventDefault();
    e.stopPropagation();
    el.setPointerCapture(e.pointerId);
    pull = { w: source.list[+el.dataset.wall], by: 0, at, pointer: e.pointerId };
    app.ctl.enabled = false;
    tag(source.show(null), middle(pull.w), source.h);
  });
  box.addEventListener('pointermove', (e) => {
    if (!pull || e.pointerId !== pull.pointer) return;
    e.stopPropagation();
    const p = onGround(e, source.h);
    if (!p) return;
    const by = snapped(pull.w, along([p[0] - pull.at[0], p[1] - pull.at[1]], pull.w.n));
    if (by === pull.by) return;
    const V = by ? tryOut(source.op(pull.w, by)) : null;
    // it stays at the last place that worked
    if (by && !V) return;
    pull.by = by;
    pull.ok = !!V;
    tag(source.show(V), middle(pull.w, by), source.h);
  });
  box.addEventListener('pointerup', (e) => (e.stopPropagation(), end(true)));
  box.addEventListener('pointercancel', () => end(false));
  box.addEventListener('keydown', (e) => {
    const el = e.target.closest('[data-wall]'),
      n = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!el || !n || pull || !source) return;
    e.preventDefault();
    e.stopPropagation();
    change(source.op(source.list[+el.dataset.wall], n * KEY), { pick: true });
  });
  addEventListener('keydown', (e) => e.key === 'Escape' && pull && (e.stopImmediatePropagation(), end(false)), true);
  app.frames.push(follow);
}

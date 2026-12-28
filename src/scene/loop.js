import THREE from '../three-global.js';
import { app, onBoard } from '../app.js';
import { pairs, polyArea } from '../layout/clip.js';
import { placeOf } from '../layout/board.js';
import { bounds } from '../layout/shape.js';
import { onMap, pops } from './design.js';
import * as look from '../look/render.js';
import { tickBackground } from './background.js';
import { finer } from './trees.js';
import { renderer, scene } from './renderer.js';
import * as life from '../life/life.js';

const v = new THREE.Vector3();

/** Street and station names: [text, map point in ft, height, is it a pin, point in the design]. */
export function initNames() {
  const box = document.getElementById('names');
  app.names = [
    ['Merrick station', app.station, 45, true],
    ['Sunrise Hwy', app.onSunrise, 4, false, app.designNames.sunrise],
    ['Merrick Ave', app.onMerrick, 4, false, app.designNames.merrick],
    // the lots with a name on the plan, in the middle of each. On the board they go with the lot, see placeNames
    ...app.design.lots.filter((l) => l.n).map((l) => {
      const [x0, y0, x1, y1] = bounds([[pairs(l.p)]]),
        at = onMap([(x0 + x1) / 2, (y0 + y1) / 2]);
      return [l.n, at, 4, false, at, true];
    }),
  ].map(([text, p, y, pin, q = p, plan = false]) => {
    const el = document.createElement('span');
    el.className = pin ? 'name pin' : 'name';
    el.textContent = text;
    box.appendChild(el);
    return { el, p: new THREE.Vector3(p[0], y, p[1]), q: new THREE.Vector3(q[0], y, q[1]), pin, plan };
  });
  placeNames();
}

/** The name of a place on the board stands in the middle of the biggest lot that is still that place, and is gone with it. */
export function placeNames() {
  for (const n of app.names.filter((m) => m.plan)) {
    const c = app.P.filter((b) => b.cell && b.into === undefined && placeOf(b) === n.el.textContent).reduce((m, b) => (!m || area(b.foot) > area(m.foot) ? b : m), null);
    n.gone = !c;
    if (!c) continue;
    const [x0, y0, x1, y1] = bounds(c.foot),
      [x, z] = onMap([(x0 + x1) / 2, (y0 + y1) / 2]);
    n.q.set(x, n.q.y, z);
  }
}
const area = (polys) => polys.reduce((a, p) => a + polyArea(p), 0);

export function frame() {
  // the export has the canvas to itself
  if (app.exporting) return;
  if (!app.street) app.ctl.update();
  tickBackground();
  life.tick();
  pops();
  if (app.look) look.draw();
  else {
    if (finer(app.designTrees, life.scaleNow())) renderer.shadowMap.needsUpdate = true;
    app.cam.layers.enable(life.LAYER);
    renderer.render(scene, app.cam);
  }
  for (const n of app.names) {
    v.copy(onBoard() ? n.q : n.p).project(app.cam);
    // the names of lots go with the colors of the zones
    n.el.hidden = v.z > 1 || v.z < -1 || (n.plan && (n.gone || !(onBoard() && app.S.colors && !app.S.uses))) || (!n.pin && !app.S.names);
    n.el.style.left = ((v.x + 1) / 2) * app.VW + 'px';
    n.el.style.top = ((1 - v.y) / 2) * app.VH + 'px';
  }
  for (const f of app.frames) f();
}

export function init() {
  (function loop() {
    requestAnimationFrame(loop);
    frame();
  })();
}

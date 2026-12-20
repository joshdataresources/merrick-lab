// Read-only views for the automated tests. Changes nothing.
import THREE from './three-global.js';
import { app, onDesign } from './app.js';
import { ground } from './scene/geometry.js';
import { toMap } from './layout/lots.js';
import { onMap } from './scene/design.js';
import { renderer } from './scene/renderer.js';

function onScreen(x, y, z) {
  app.cam.updateMatrixWorld(); // the camera may have moved since the last picture
  const v = new THREE.Vector3(x, y, z).project(app.cam),
    c = renderer.domElement.getBoundingClientRect();
  return { x: c.left + ((v.x + 1) / 2) * c.width, y: c.top + ((1 - v.y) / 2) * c.height };
}

export function init() {
  window.__merrick = {
    get S() {
      return app.S;
    },
    get B() {
      return app.B;
    },
    get P() {
      return app.P;
    },
    get rules() {
      return app.rules;
    },
    get tool() {
      return app.tool;
    },
    /** A point in the design's axes, in ft, to the screen. */
    at: ([x, y], h = 0) => {
      const [X, Z] = onMap([x, y]);
      return onScreen(X, h, Z);
    },
    get sel() {
      return app.sel;
    },
    info: () => ({ ...renderer.info.render }),
    cam: () => ({ iso: app.cam.isOrthographicCamera === true, pos: app.cam.position.toArray(), target: app.ctl.target.toArray(), zoom: app.cam.zoom }),
    /** The colors a building is drawn in. */
    fills: (id) => app.pick.filter((m) => m.material.visible && m.userData.own.includes(id)).map((m) => `#${m.material.color.getHexString()}`),
    /** Screen point on the roof of a lot's building. */
    roof(id) {
      if (onDesign()) {
        const b = app.P[id],
          l = b.cell ? { polys: app.S.view === 'design' && b.free.length ? b.free : b.foot, y1: 1 } : b.lot ? { polys: b.foot, y1: 1 } : b.layers.filter((s) => s.roof).pop(),
          r = l.polys[0][0],
          [x, z] = onMap([0, 1].map((k) => r.reduce((a, p) => a + p[k], 0) / r.length));
        return onScreen(x, l.y1 + (b.up || 0), z);
      }
      const b = app.B[id],
        s = b.shapes[b.shapes.length - 1],
        r = s.p[0],
        m = [0, 1].map((k) => r.reduce((a, p) => a + p[k], 0) / r.length),
        [x, z] = ground(toMap(b.lot, m));
      return onScreen(x, s.y1, z);
    },
  };
}

// Read-only views for the automated tests. Changes nothing.
import THREE from './three-global.js';
import { app } from './app.js';
import { ground } from './scene/geometry.js';
import { toMap } from './layout/lots.js';
import { renderer } from './scene/renderer.js';

export function init() {
  window.__merrick = {
    get S() {
      return app.S;
    },
    get B() {
      return app.B;
    },
    get sel() {
      return app.sel;
    },
    info: () => ({ ...renderer.info.render }),
    cam: () => ({ iso: app.cam.isOrthographicCamera === true, pos: app.cam.position.toArray(), target: app.ctl.target.toArray(), zoom: app.cam.zoom }),
    /** Screen point on the roof of a lot's building. */
    roof(id) {
      const b = app.B[id],
        s = b.shapes[b.shapes.length - 1],
        r = s.p[0],
        m = [0, 1].map((k) => r.reduce((a, p) => a + p[k], 0) / r.length),
        [x, z] = ground(toMap(b.lot, m)),
        v = new THREE.Vector3(x, s.y1, z).project(app.cam),
        c = renderer.domElement.getBoundingClientRect();
      return { x: c.left + ((v.x + 1) / 2) * c.width, y: c.top + ((1 - v.y) / 2) * c.height };
    },
  };
}

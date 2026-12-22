// While one picks where to stand: the streets and sidewalks light up, and a target shows the place under the pointer.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { pairs } from '../layout/clip.js';
import { scaleNow } from '../life/life.js';
import { mark, onMap, placed, ROAD_Y, tint, WALK_Y } from '../scene/design.js';
import { C } from '../scene/materials.js';
import { footing } from './street.js';

const SIZE = 19; // px, from the middle of the target to its edge

/** Everything one can stand on, filled in. Buildings and trees still stand in front of it. */
function streets() {
  const g = new THREE.Group();
  for (const [keys, y] of [[['road', 'bike'], ROAD_Y], [['walk', 'brick'], WALK_Y]])
    for (const k of keys) {
      const T = tint(app.design.land[k].map((p) => p.map(pairs)), C.meas, 0.42, y + 0.3);
      T.traverse((o) => o.material && Object.assign(o.material, { depthTest: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      g.add(T);
    }
  return g;
}

/** A ring with a dot and four ticks, white around the edges so it shows on any ground. 1 across from the middle. */
function rings() {
  const g = placed(),
    flat = (s, color, order) => {
      const m = new THREE.Mesh(s.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, depthWrite: false }));
      m.renderOrder = order;
      g.add(m);
    };
  for (const [wide, color, order] of [[0.09, '#ffffff', 8], [0, C.meas, 9]]) {
    flat(new THREE.RingGeometry(0.6 - wide, 0.76 + wide, 40), color, order);
    flat(new THREE.CircleGeometry(0.16 + wide, 20), color, order);
    for (let i = 0; i < 4; i++) flat(new THREE.PlaneGeometry(0.28 + 2 * wide, 0.12 + 2 * wide).translate(0.9, 0, 0).rotateZ((i * Math.PI) / 2), color, order);
  }
  return g;
}

/** Lights up the streets, or lets them go dark again. */
export function lightStreets(on) {
  if (!!app.marks?.streets === on) return;
  mark('streets', on ? streets() : null);
  if (!on) aimAt(null);
}
/** Puts the target on a point of the board, in the design's axes. It is away where one can't stand. Returns whether it shows. */
export function aimAt(at) {
  const h = at && footing(at);
  if (h == null) {
    if (app.marks?.target) mark('target', null);
    return false;
  }
  if (!app.marks?.target) mark('target', rings());
  const g = app.marks.target,
    [x, z] = onMap(at);
  g.position.set(x, h + 0.6, z);
  g.scale.setScalar(SIZE / scaleNow());
  return true;
}

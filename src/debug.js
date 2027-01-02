// Read-only views for the automated tests. Changes nothing.
import { garageNow, gateNow, lineNow, rampNow } from './scene/decks.js';
import THREE from './three-global.js';
import { app } from './app.js';
import { onMap } from './scene/design.js';
import { lawnIn, planOf } from './scene/garden.js';
import { minus, polyArea } from './layout/clip.js';
import { groundOf, inside } from './layout/edits.js';
import { renderer, scene, sun } from './scene/renderer.js';
import { night } from './look/night.js';
import { progress } from './look/render.js';
import { facing, underfoot } from './view/street.js';
import { heading } from './scene/cameras.js';
import { driving, lampsNow, stats } from './life/life.js';
import { voices } from './life/sound.js';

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
    /** The names the user put on the board: { id, text, at }. */
    get labels() {
      return app.labels;
    },
    /** Whether something is drawn over the model now, such as 'target' or 'streets'. */
    mark: (name) => !!app.marks?.[name],
    /** The cars and the people. */
    life: stats,
    /** The light of every lamp in the Render look: [x, y, the ground under it, its kind]. */
    lamps: lampsNow,
    /** Where every car is: { id, at: [x, y, and the way it goes], v in ft in a second, long, big }. */
    cars: driving,
    /** The cars that are heard now, how loud and on which side. */
    voices,
    /** Where one stands on the street, in the design's axes. */
    get here() {
      return app.street?.at;
    },
    /** How high the ground is that one can stand on at a point, in ft, or nothing. */
    ground: underfoot,
    /** The lens, in degrees from top to bottom. */
    lens: () => app.cam.fov,
    get detail() {
      return app.detail;
    },
    /** How far the still picture of the Render look is, 0 to 1. */
    still: progress,
    info: () => ({ ...renderer.info.render }),
    /** What shows past the edge of the board: its houses, and its trees. */
    around: () => ({ homes: app.suburb.visible, trees: app.suburb.visible && app.suburbTrees.visible }),
    /** The time that is set, how dark it is, and the sun on the map: how strong, and the way to it. */
    light: () => ({ day: app.S.day, hour: app.S.hour, night: night.value, sun: sun.intensity, toSun: sun.position.clone().normalize().toArray() }),
    /** What is up on the map, or ahead on the street, in degrees clockwise from true north. */
    heading: () => (app.street ? facing() : heading()),
    cam: () => ({ iso: app.cam.isOrthographicCamera === true, pos: app.cam.position.toArray(), target: app.ctl.target.toArray(), zoom: app.cam.zoom, eye: app.street ? app.cam.position.y - underfoot(app.street.at) : null }),
    /** The colors a building is drawn in. */
    fills: (id) => app.pick.filter((m) => m.material.visible && m.userData.own.includes(id)).map((m) => `#${m.material.color.getHexString()}`),
    /** The names of the surfaces a building is drawn with, such as face common 2 or glass office. */
    skins: (id) => [...new Set(app.pick.filter((m) => m.material.visible && m.userData.own.includes(id)).map((m) => m.name))],
    /** The same for the facade of a parking deck and the lines of its spaces, which are not there to be tapped. */
    trim(id) {
      const names = new Set();
      scene.traverse((m) => m.userData.rim && m.userData.own?.includes(id) && names.add(m.name));
      return [...names].sort();
    },
    /** The opening of a building or a deck where cars drive in, or nothing. */
    gate: (id) => gateNow(garageNow(app.P[id]) ?? app.P[id]),
    ramp: (id) => ((r) => r && { on: r.on, line: r.line })(rampNow(app.P[id])),
    /** The parking under a park: { floors, top: how high the lawn is, steps: { from, to, wide, street } or nothing }, or nothing. */
    garage(id) {
      const g = garageNow(app.P[id]);
      return g && { floors: g.floors, top: g.top, deep: lineNow(app.P[id])?.deep, whole: lineNow(app.P[id])?.whole, steps: g.steps && { from: g.steps.at(0, -2), to: g.steps.at(0, g.steps.deep + 2), wide: g.steps.wide, street: g.steps.street } };
    },
    /** The trees on the board: [x, y, ground height, crown radius, height]. */
    get trees() {
      return app.treesNow;
    },
    /** The fountains on the board: { id, at, s, h, own }. */
    get fountains() {
      return app.fountains;
    },
    /** How a park is laid out: { fountain, gazebo, hub, beds, paths, benches }. */
    plan: (id) => planOf(app.P[id]),
    /** The trees on a lot, as [x, y, height of the ground]. */
    treesAt: (id) => app.treesNow.filter(([x, y]) => app.P[id].foot.some((p) => inside(p, [x, y]))).map((t) => t.slice(0, 3)),
    /** How many trees stand on a lot. */
    treesOn: (id) => app.treesNow.filter(([x, y]) => app.P[id].foot.some((p) => inside(p, [x, y]))).length,
    get lot() {
      return app.lot;
    },
    /** Sq ft of a block that is past the street edge. */
    off: (id) => minus(groundOf(app.P[id]), app.board.blocks, true).reduce((a, p) => a + polyArea(p), 0),
    /** Screen point on the roof of a block, or on the open ground of a lot. */
    roof(id) {
      const b = app.P[id],
        l = b.cell ? { polys: b.free.length ? b.free : b.foot, lawn: lawnIn(b) } : b.lot ? { polys: b.foot, y1: 1 } : b.layers.filter((s) => s.roof).pop(),
        r = l.polys[0][0],
        mid = [0, 1].map((k) => r.reduce((a, p) => a + p[k], 0) / r.length),
        [x, z] = onMap(mid);
      return onScreen(x, l.lawn ? Math.max(1, l.lawn(mid)) : l.y1 + (b.up || 0), z);
    },
  };
}

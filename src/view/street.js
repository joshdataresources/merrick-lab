// Standing on the street: where one can stand, looking around from there, and going back up. One starts on a sidewalk or a
// crosswalk, and can walk into the road from there. The cars stop.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { pairs } from '../layout/clip.js';
import { inside } from '../layout/edits.js';
import { carAt } from '../life/life.js';
import { ground as area } from '../life/roads.js';
import { size } from '../scene/cameras.js';
import { LEVEL, onMap, rampAt } from '../scene/design.js';
import { parkGround } from '../scene/garden.js';
import { pcam, stage } from '../scene/renderer.js';
import { crosswalks, offRoad } from './curb.js';
import { headUp } from './front.js';
import { headingOf, stepTo } from './north.js';

const KEY = 'merrick-lab-eye',
  NEAR = [20, 1], // ft in front of the camera where the view starts, from above and on the street
  UP = 1.2, // radians that one can look up or down
  TURN = (5 * Math.PI) / 180, // for each press of an arrow key
  STEP = 5, // ft, the same
  ROOM = 30, // ft around a tap to look for a place beside a car
  CLIMB = 5; // ft up or down that one step can go. Stairs are less, and the wall of the main park is more

/** ft. The user's eye height for everyone (2026-12-20). A height typed on the Display tab is kept in that browser. */
export const EYE = 5.5;
/** The eye height in ft: the one typed in this browser, or the one for everyone. */
export function eye() {
  try {
    return parseFloat(localStorage.getItem(KEY)) || EYE;
  } catch {
    return app.eye || EYE;
  }
}
export function setEye(ft) {
  app.eye = ft;
  try {
    if (ft) localStorage.setItem(KEY, ft);
    else localStorage.removeItem(KEY);
  } catch {
    // it works until the page closes
  }
  if (app.street && ft) place(app.street.at);
}

let ground, // [[polygon, box, height, what it is], …]
  safe; // whether a point is on a sidewalk or a crosswalk
function under([x, y]) {
  ground = ground || ['brick', 'walk', 'ramp', 'bike', 'road'].flatMap((k) =>
    app.design.land[k].map((p) => p.map(pairs)).map((p) => [p, [0, 1].flatMap((i) => [Math.min(...p[0].map((c) => c[i])), Math.max(...p[0].map((c) => c[i]))]), LEVEL[k], k]));
  return ground.find(([p, b]) => x >= b[0] && x <= b[1] && y >= b[2] && y <= b[3] && inside(p, [x, y]));
}
/** How high the sidewalk or the street is at a point of the board, or nothing where there is neither. */
export function footing(at) {
  const on = under(at);
  return on ? ((on[3] === 'ramp' ? rampAt(at) : null) ?? on[2]) : null;
}
/** The same, and the ground of a park: once on the street, one can walk into it. */
export const underfoot = (at) => footing(at) ?? parkGround(at);

/** Whether one can stand where a tap hit something y ft up: not on the floor under a park, whose lawn is far over it. */
export const holds = (at, y) => Math.abs((underfoot(at) ?? Infinity) - y) <= CLIMB;

/** Where one starts from a point of the board: there, or on the nearest sidewalk or crosswalk when it is in the road. */
export function start(at) {
  if (!safe) {
    const walks = area(['brick', 'walk', 'ramp'].flatMap((k) => app.design.land[k].map((p) => p.map(pairs)))),
      crossing = crosswalks(app.design.paint.white);
    safe = (p) => walks(p) || crossing(p);
  }
  return ['road', 'bike'].includes(under(at)?.[3]) ? offRoad(at, safe) : at;
}

/** The closest place to a point where no car is, or nothing. */
function clear(at) {
  if (!carAt(at)) return at;
  for (let d = 1; d <= ROOM; d++)
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * 2 * Math.PI,
        to = [at[0] + Math.cos(a) * d, at[1] + Math.sin(a) * d];
      if (underfoot(to) !== null && !carAt(to)) return to;
    }
  return null;
}
/** Puts the camera at a point, at eye height. False when one can't stand there. */
function place(at) {
  const h = underfoot(at);
  if (h === null) return false;
  const [x, z] = onMap(at);
  app.street.at = at;
  pcam.position.set(x, h + eye(), z);
  turn(0, 0);
  return true;
}
/** Turns the head, in radians: to the right and up. */
function turn(right, up) {
  const s = app.street;
  s.way -= right;
  s.up = Math.max(-UP, Math.min(UP, s.up + up));
  pcam.rotation.set(s.up, s.way, 0, 'YXZ');
  pcam.updateMatrixWorld();
}

/** Stands at a point of the board, in the design's axes. The way to look is the way the view from above looked. */
export function stand(at) {
  at = underfoot(at) === null ? null : clear(at);
  if (!at) return false;
  if (!app.street) {
    const cam = app.cam,
      d = cam.getWorldDirection(new THREE.Vector3());
    // straight down, the top of the screen is ahead
    if (d.y < -0.99) d.set(0, 1, 0).applyQuaternion(cam.quaternion);
    app.street = { at, way: Math.atan2(-d.x, -d.z), up: 0, render: true, from: { cam, pos: cam.position.clone(), zoom: cam.zoom, quat: cam.quaternion.clone(), persp: pcam.position.clone() } };
    app.ctl.enabled = false;
    app.cam = pcam;
    pcam.near = NEAR[1];
    size();
  }
  return place(at);
}

/** Looks at something: [x, y] in the design's axes. h: how high its top is, and foot the ground it stands on. */
export function look([x, y], h, foot = 0) {
  const [X, Z] = onMap([x, y]),
    [dx, dz] = [X - pcam.position.x, Z - pcam.position.z],
    up = (y) => (Math.atan2(y - pcam.position.y, Math.hypot(dx, dz)) * 180) / Math.PI;
  app.street.way = Math.atan2(-dx, -dz);
  app.street.up = (headUp(up(h), up(foot), pcam.fov) * Math.PI) / 180;
  turn(0, 0);
}
/** The way one looks, in degrees clockwise from true north. */
export const facing = () => headingOf([-Math.sin(app.street.way), -Math.cos(app.street.way)]);
/** Turns one to a heading. How far up or down one looks stays. */
export function face(heading) {
  const [x, z] = stepTo(heading);
  app.street.way = Math.atan2(-x, -z);
  turn(0, 0);
}
/** Going up ends at another view than the one it started from. */
export function returnTo({ pos, at, zoom }) {
  app.street.from.pos.copy(pos);
  app.street.from.zoom = zoom;
  app.ctl.target.copy(at);
}

/** Back to the view from before. */
export function leave() {
  if (!app.street) return;
  const { cam, pos, zoom, quat, persp } = app.street.from;
  app.street = null;
  pcam.near = NEAR[0];
  pcam.position.copy(persp);
  app.cam = cam;
  cam.position.copy(pos);
  cam.quaternion.copy(quat);
  cam.zoom = zoom;
  app.ctl.enabled = true;
  size();
  app.ctl.update();
}

let held = null;
export function down(e) {
  held = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
}
/** What is under the pointer stays under it. */
export function move(e) {
  if (!held || e.pointerId !== held.id) return;
  const k = (2 * Math.tan((pcam.fov * Math.PI) / 360)) / stage.clientHeight;
  turn(Math.atan((held.x - e.clientX) * k), Math.atan((e.clientY - held.y) * k));
  held.x = e.clientX;
  held.y = e.clientY;
}
/** True when it was a tap. */
export function up(e, slop) {
  const tap = held && e.pointerId === held.id && Math.hypot(e.clientX - held.x0, e.clientY - held.y0) <= slop;
  held = null;
  return tap;
}
export function key(k) {
  const s = app.street;
  if (k === 'ArrowLeft' || k === 'ArrowRight') turn(k === 'ArrowRight' ? TURN : -TURN, 0);
  else if (k === 'ArrowUp' || k === 'ArrowDown') {
    const { a } = app.design.turn,
      n = k === 'ArrowUp' ? STEP : -STEP,
      [e, f] = [-Math.sin(s.way) * n, Math.cos(s.way) * n]; // east and north
    const to = [s.at[0] + Math.cos(a) * e + Math.sin(a) * f, s.at[1] - Math.sin(a) * e + Math.cos(a) * f];
    if (!carAt(to) && Math.abs((underfoot(to) ?? Infinity) - underfoot(s.at)) <= CLIMB) place(to);
  } else return false;
  return true;
}

import THREE from '../three-global.js';
import { app, onBoard } from '../app.js';
import { onMap } from './design.js';
import { lensFor } from '../view/front.js';
import { apart, headingOf, stepTo } from '../view/north.js';
import { ocam, pcam, renderer, stage } from './renderer.js';

const LENS = pcam.fov, // degrees from top to bottom, from above. The street has its own
  TAN = Math.tan((LENS / 2) * (Math.PI / 180));
/** From the south and 30 degrees down, so true north is up. The station is in front, downtown behind it. */
export const FROM = new THREE.Vector3(0, 0.577, 1).normalize();
/** The middle of the design, in its own axes. The long buildings along the tracks run far past it. */
const CORE = 760;
const UNDER = 1.35; // how much wider than the room between the columns downtown opens
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Screen width the two columns cover, the card of what is picked on the left and the panel on the right, so the view centers between them. */
export const covered = () => (app.VW > 1100 ? [344, 344] : app.VW > 760 ? [312, 312] : [0, 0]);

/** Screen height that is covered: by Hide UI and the compass at the top and the colors' key at the bottom, or on a phone by the key at the top and the tools. */
function bars() {
  const bar = document.getElementById('blocks').getBoundingClientRect(),
    v = stage.getBoundingClientRect(),
    [card, key] = ['around', 'legend'].map((id) => document.getElementById(id).getBoundingClientRect());
  // the tools are as high, or in the column on the left. Without them there is one building to shape, or the street
  if (app.VW > 760) return [bar.height && card.bottom - v.top, key.height && v.bottom - key.top];
  if (!bar.height) return [0, 0];
  return [key.bottom - v.top, v.bottom - bar.top];
}
let [over, under] = [0, 0];

function controls() {
  const t = app.ctl ? app.ctl.target.clone() : new THREE.Vector3();
  if (app.ctl) app.ctl.dispose();
  const c = (app.ctl = new THREE.OrbitControls(app.cam, renderer.domElement));
  c.enableDamping = true;
  c.screenSpacePanning = true;
  c.maxPolarAngle = Math.PI * 0.47;
  c.minZoom = 0.3;
  c.maxZoom = 40;
  c.minDistance = 150;
  c.maxDistance = 16000;
  c.target.copy(t);
  hands();
}

/** What a drag does by itself, with Orbit and with everything else: it turns the view, or it slides it, which pointer.js does. The right button does the other one. */
export function hands() {
  const turns = app.tool === 'orbit' && !app.hand,
    { MOUSE, TOUCH } = THREE;
  app.ctl.mouseButtons = { LEFT: turns ? MOUSE.ROTATE : null, MIDDLE: MOUSE.DOLLY, RIGHT: turns ? null : MOUSE.ROTATE };
  app.ctl.touches = { ONE: turns ? TOUCH.ROTATE : null, TWO: turns ? TOUCH.DOLLY_PAN : TOUCH.DOLLY_ROTATE };
}

/** Slides the view over the ground, by so many ft in the scene. */
export function slideBy(x, z) {
  for (const p of [app.cam.position, app.ctl.target]) {
    p.x += x;
    p.z += z;
  }
  app.cam.updateMatrixWorld(); // for the next look under the pointer, which can come before the next picture
}

/** Stops the view from gliding on after a turn, right where it is. */
export function settle() {
  const c = app.ctl,
    p = app.cam.position.clone(),
    t = c.target.clone();
  c.enableDamping = false;
  c.update(); // without damping, this forgets what was left of the turn
  app.cam.position.copy(p);
  c.target.copy(t);
  c.enableDamping = true;
  c.update();
}

export function size() {
  const w = (app.VW = stage.clientWidth),
    h = (app.VH = Math.max(1, stage.clientHeight)),
    [l, r] = covered();
  renderer.setSize(w, h, false);
  const f = app.f || 1000;
  ocam.left = (-f * w) / h;
  ocam.right = (f * w) / h;
  ocam.top = f;
  ocam.bottom = -f;
  pcam.aspect = w / h;
  pcam.fov = app.street ? lensFor(w / h) : LENS;
  for (const c of [ocam, pcam]) {
    c.setViewOffset(w, h, (r - l) / 2, (under - over) / 2, w, h);
    c.updateProjectionMatrix();
  }
  if (app.selG) app.selG.traverse((o) => o.material && o.material.resolution && o.material.resolution.set(w, h));
}

/** 'downtown' frames the new buildings and the station, 'all' the whole model. */
export function fit(what) {
  arrive();
  settle();
  [over, under] = bars();
  const H = app.half,
    way = isTop() ? DOWN : FROM, // looking straight down stays that way
    [l, r] = covered(),
    // downtown is what counts, and its ends may run on under the columns
    free = Math.max(200, l && 0.42 * app.VW, (app.VW - l - r) * (what === 'downtown' && l ? UNDER : 1)) / app.VH,
    high = Math.max(200, app.VH - over - under) / app.VH,
    right = new THREE.Vector3(0, 1, 0).cross(way).normalize(),
    up = way.clone().cross(right),
    ends = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 },
    // room around a point, in ft: side to side, and above it
    add = ([x, z], side, above) => {
      const p = new THREE.Vector3(x, 0, z),
        px = p.dot(right),
        py = p.dot(up);
      ends.x0 = Math.min(ends.x0, px - side);
      ends.x1 = Math.max(ends.x1, px + side);
      ends.y0 = Math.min(ends.y0, py - 40);
      ends.y1 = Math.max(ends.y1, py + above);
    };
  if (what === 'downtown') {
    // the same frame for the board and for today, so the two can be compared
    for (const b of app.plan.filter((p) => p.layers.length))
      for (const p of b.layers[0].polys)
        for (const c of p[0]) if (Math.abs(c[0]) < CORE) add(onMap(c), 60, b.H);
    // the station's label is about 130 px wide, so leave room for it at this size of screen
    for (let i = 0; i < 2; i++) add(app.station, (70 * (ends.x1 - ends.x0)) / (free * app.VH), 120);
  } else if (onBoard()) {
    const [x0, y0, x1, y1] = app.design.base.map((v) => v / 10);
    for (const x of [x0, x1]) for (const y of [y0, y1]) add(onMap([x, y]), 80, 80);
  } else for (const x of [-H, H]) for (const z of [-H, H]) add([x, z], 80, 80);
  app.f = Math.max((ends.x1 - ends.x0) / 2 / free, (ends.y1 - ends.y0) / 2 / high) * 1.04;
  // the ground point in the middle of the view
  const cx = (ends.x0 + ends.x1) / 2,
    cy = (ends.y0 + ends.y1) / 2,
    mid = right.clone().multiplyScalar(cx).addScaledVector(up, cy);
  mid.addScaledVector(way, -mid.y / way.y);
  ocam.zoom = 1;
  app.ctl.target.copy(mid);
  app.cam.position.copy(mid).addScaledVector(way, app.cam === ocam ? 6000 : app.f / TAN);
  size();
  app.ctl.update();
}

// ---- Closer to one building, and back

let going = null; // a flight that is under way: { t0, ms, from, to }, and for a turn { spin: [heading, how far], at, flat, y }
const now_ = () => ({ pos: app.cam.position.clone(), at: app.ctl.target.clone(), zoom: app.cam.zoom });
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Moves the view there, in a moment, or at once where the device asks for less motion. */
function fly(to, ms = 650) {
  settle();
  if (still()) ms = 0;
  going = { t0: performance.now(), ms, from: now_(), to };
  if (!ms) flight();
}
function flight() {
  if (!going) return;
  const { t0, ms, from, to, spin } = going,
    k = ms ? Math.min(1, (performance.now() - t0) / ms) : 1,
    e = k * k * (3 - 2 * k);
  if (spin) {
    const [x, z] = stepTo(spin[0] + spin[1] * e);
    app.cam.position.copy(app.ctl.target).add(new THREE.Vector3(-x * going.flat, going.y, -z * going.flat));
    app.ctl.update();
    if (k === 1) going = null;
    return;
  }
  app.cam.position.lerpVectors(from.pos, to.pos, e);
  app.ctl.target.lerpVectors(from.at, to.at, e);
  app.cam.zoom = from.zoom * Math.pow(to.zoom / from.zoom, e);
  app.cam.updateProjectionMatrix();
  if (k === 1) going = null;
}
/** Turns the view around its middle until that heading is up. How far it looks down stays. */
export function turnTo(to) {
  arrive();
  settle();
  const v = app.cam.position.clone().sub(app.ctl.target),
    now = heading();
  going = { t0: performance.now(), ms: still() ? 0 : 450, spin: [now, apart(now, to)], flat: Math.hypot(v.x, v.z), y: v.y };
  if (!going.ms) flight();
}
/** Ends a flight right away, before a button moves the view on from there. */
function arrive() {
  if (!going) return;
  going.ms = 0;
  flight();
}
/** Stops a flight where it is, for a hand on the view. */
export const land = () => (going = null);
/** The view as it is, to come back to. */
export const viewNow = now_;
export const flyBack = (v) => fly(v);
/** Shows one shape from the angle of the view, from the side a little when it looked straight down. High is its height in ft. */
export function closeUp(polys, high) {
  const pts = polys.flatMap((p) => p[0]).map(onMap),
    [x0, x1, z0, z1] = [0, 1].flatMap((k) => [Math.min(...pts.map((p) => p[k])), Math.max(...pts.map((p) => p[k]))]),
    at = new THREE.Vector3((x0 + x1) / 2, high * 0.42, (z0 + z1) / 2),
    r = Math.hypot(x1 - x0, z1 - z0, high) / 2,
    [l, rt] = covered(),
    free = Math.max(200, app.VW - l - rt) / app.VH,
    need = (r * 1.18) / Math.min(1, free),
    way = isTop() ? FROM.clone() : app.cam.position.clone().sub(app.ctl.target).normalize();
  if (app.cam === ocam) fly({ pos: at.clone().addScaledVector(way, 6000), at, zoom: clamp(app.f / need, 0.3, 40) });
  else fly({ pos: at.clone().addScaledVector(way, Math.max(170, need / TAN)), at, zoom: 1 });
}

/** Switches between isometric and perspective and keeps what is on screen about the same size. */
export function toggleCamera() {
  arrive();
  const t = app.ctl.target,
    dir = app.cam.position.clone().sub(t).normalize();
  if (app.cam === ocam) {
    pcam.position.copy(t).addScaledVector(dir, app.f / ocam.zoom / TAN);
    app.cam = pcam;
  } else {
    ocam.zoom = clamp(app.f / (pcam.position.distanceTo(t) * TAN), 0.3, 40);
    ocam.position.copy(t).addScaledVector(dir, 6000);
    app.cam = ocam;
  }
  controls();
  size();
  app.ctl.update();
}

export function zoomBy(k) {
  arrive();
  if (app.cam === ocam) {
    ocam.zoom = clamp(ocam.zoom * k, 0.3, 40);
    ocam.updateProjectionMatrix();
  } else {
    const t = app.ctl.target,
      v = app.cam.position.clone().sub(t);
    app.cam.position.copy(t).add(v.setLength(clamp(v.length() / k, 150, 16000)));
  }
  app.ctl.update();
}

export const isIso = () => app.cam === ocam;

let from = null; // the way the view looked before it went straight down
/** Straight down, a hair from the south so true north is up. */
const DOWN = new THREE.Vector3(0, 1, 0.001).normalize();
/** What is up in the view from above, in degrees clockwise from true north. */
export const heading = () => headingOf([app.ctl.target.x - app.cam.position.x, app.ctl.target.z - app.cam.position.z]);
export const isTop = () => app.cam.position.clone().sub(app.ctl.target).normalize().y > 0.999;
/** Looks straight down with true north up, or goes back to the view from before. */
export function lookDown(on) {
  arrive();
  if (on === isTop()) return;
  settle();
  const t = app.ctl.target,
    v = app.cam.position.clone().sub(t);
  if (on) from = v.clone().normalize();
  const dir = on ? DOWN : from || FROM;
  app.cam.position.copy(t).addScaledVector(dir, v.length());
  app.ctl.update();
}

export function init() {
  app.frames.push(flight);
  stage.addEventListener('pointerdown', land, true);
  stage.addEventListener('wheel', land, { capture: true, passive: true });
  app.cam = ocam;
  ocam.position.copy(FROM); // not straight down, which framing would keep
  app.VW = stage.clientWidth;
  app.VH = Math.max(1, stage.clientHeight);
  controls();
  fit('downtown');
  let w = app.VW,
    h = app.VH;
  new ResizeObserver(() => {
    if (stage.clientWidth === w && stage.clientHeight === h) return;
    w = stage.clientWidth;
    h = stage.clientHeight;
    size();
  }).observe(stage);
}

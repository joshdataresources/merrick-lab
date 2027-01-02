// The fronts of the buildings in the usual view: painted windows and shops in friendly colors, like a model town. They are
// drawn by the graphics card on the plain blocks, so no height and no footprint moves. The settings of the windows are the
// ones of the Render look, in facade.js. The white look and the zone colors stay plain massing.
import THREE from '../three-global.js';
import { frontKind, shopStyle, STYLES, styleOf } from './facade.js';
import { GRAIN, grain } from '../scene/grain.js';
import { night } from './night.js';
import { PANES, PATTERNS } from './panes.js';
import { TOWN } from './palette.js';
import { FILL, SCREENS } from './screens.js';

const lin = (c) => new THREE.Color(c);

const HEAD = `
varying vec2 vFloor;
varying vec2 vBay;
varying vec3 vAt;
uniform float uNight;
#define uFill uPark.x
uniform vec4 uWin; // width, sill and height of a window, and how many stand on one house front
uniform vec4 uShop; // the windows of one shop, the ledge, the top of its openings and the wall between two
uniform vec3 uWall[5];
uniform float uCount;
uniform float uSeed;
uniform float uDoor; // 1 when its shops have doors, and 2 for one store, with fewer of them
uniform float uKind; // 0 a wall with windows, 1 bands of glass, 2 shops, 3 shops all of glass, 4 parking
uniform vec3 uRoof;
uniform vec3 uTrim;
uniform vec3 uPane;
uniform vec3 uTint[3]; // the closed panes of a mosaic
${GRAIN}
#define WALL_ (0.16 * specks(w_) + 0.1 * clouds(w_ * 3.1))
float rnd(vec2 p) { p = fract(mod(p, 289.0) * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float within(float x, float a, float b, float soft) { return clamp((min(x + soft * 0.5, b) - max(x - soft * 0.5, a)) / soft, 0.0, 1.0); }
${SCREENS}
${PANES}`;

const BODY = `
  vec3 lit = vec3(0.0);
  if (vBay.x == 0.0) {
    vec2 g = onStreets(vAt);
    diffuseColor.rgb = uRoof * (1.0 + FLAT);
  } else {
    vec2 soft = max(fwidth(vFloor * vBay), vec2(1e-4));
    vec2 at = vec2((fract(vFloor.x) - 0.5) * vBay.x, vFloor.y * vBay.y);
    float n = floor(vFloor.x), high = vBay.y;
    // every house front has its own color. Without fronts the whole building has one
    float k = mod(floor(n / uWin.w) * 3.0 + uSeed, uCount);
    vec3 wall = uWall[0];
    for (int i = 1; i < 5; i++) if (abs(k - float(i)) < 0.5) wall = uWall[i];
    vec2 g = onStreets(vAt), w_ = vec2(along(g), vAt.y);
    wall *= 1.0 + WALL_;
    // far away, a wall gets the mix of its windows and the wall between them
    float blur = smoothstep(0.35, 0.9, soft.x / vBay.x);
    vec2 which = vec2(n + uSeed * 17.0, floor(vAt.y - vFloor.y * vBay.y + 0.5) + floor(vAt.x * 0.01) * 5.0);
    float a = rnd(which + 0.5), b = rnd(which + 7.7);
    vec3 pane = uPane * (0.82 + 0.3 * a) + 0.1 * smoothstep(0.0, 1.0, (at.x + at.y * 0.7) / 8.0);
    float on = step(0.45, b) * uNight;
    float w = min(uWin.x, vBay.x - 0.6) * 0.5, lo = uWin.y, hi = min(uWin.y + uWin.z, high - 1.0);
    vec3 c = wall;
    float hole;
    if (vBay.x < 0.0) {
      // a wall with nothing in it, around the opening for cars
      hole = 0.0;
      if (uFill > 2.5) c = mix(c, uTrim, 0.4);
    } else if (uKind > 3.5) {
      bool band = uFill > 2.5; // of frosted glass, between mullions
      float low = max(lo, uPark.w), edge_ = band ? vBay.x * 0.5 - 0.22 : w;
      if (band) c = mix(c, uTrim, 0.4);
      else c *= 1.0 - 0.13 * within(at.y, 0.0, 0.5, soft.y);
      if (!band) c = mix(c, uTrim, mix(within(at.x, -w - 0.45, w + 0.45, soft.x), 2.0 * w / vBay.x, blur) * within(at.y, lo - 0.45, hi + 0.45, soft.y));
      hole = mix(within(at.x, -edge_, edge_, soft.x), (band ? 0.95 : 1.7 * w / vBay.x), blur) * within(at.y, lo, band ? high - 0.7 : hi, soft.y);
      // the townhouses keep the bar in the middle of their windows
      if (uFill > 0.5 && uFill < 1.5) hole *= mix(1.0 - 0.8 * within(abs(at.x), -0.1, 0.16, soft.x), 0.95, blur);
      pane = mix(filling(vec2(at.x, at.y - low), soft), uBars * (band ? 0.6 : 0.8), within(at.y, -1.0, low, soft.y));
      on = 0.0;
    } else if (uKind < 0.5) {
      c *= 1.0 - 0.13 * within(at.y, 0.0, 0.5, soft.y);
      float frame = mix(within(at.x, -w - 0.45, w + 0.45, soft.x), 2.0 * w / vBay.x, blur) * within(at.y, lo - 0.45, hi + 0.45, soft.y);
      hole = mix(within(at.x, -w, w, soft.x) * (1.0 - 0.8 * within(abs(at.x), -0.1, 0.16, soft.x)), 0.85 * 2.0 * w / vBay.x, blur) * within(at.y, lo, hi, soft.y);
      c = mix(c, uTrim, frame);
    } else if (uKind < 1.5) {
      hole = mix(1.0 - within(abs(at.x), vBay.x * 0.5 - 0.22, 1e3, soft.x), 0.95, blur) * within(at.y, lo, high - 0.7, soft.y);
      if (uPanes < 0.5) c = mix(c, uTrim, 0.4);
      else {
        vec4 p = panes(at, vBay, n, vAt.y - at.y, soft);
        hole = within(at.y, lo, high - 0.7, soft.y) * (1.0 - p.x);
        // between the fins the edges of the floors are dark
        if (uPanes > 1.5 && uPanes < 2.5) c *= mix(0.5, 1.0, p.x);
        pane = mix(uPane * (0.84 + 0.32 * p.w) + 0.1 * smoothstep(0.0, 1.0, (at.x + at.y * 0.7) / 8.0), p.z < 0.5 ? uTint[0] : p.z < 1.5 ? uTint[1] : uTint[2], p.y);
        on *= 1.0 - p.y;
      }
    } else {
      // the ground floor: shop windows with a ledge under them, and a door in the middle of each shop
      float s = uDoor > 1.5 ? mod(n, 12.0) : mod(n, uShop.x), door = min(1.0, uDoor) * (1.0 - step(0.5, abs(s - floor(uShop.x * 0.5))));
      float half_ = vBay.x * 0.5 - uShop.w * 0.5, low = mix(uShop.y, 0.0, door);
      hole = mix(within(at.x, -half_, half_, soft.x), 2.0 * half_ / vBay.x, blur) * within(at.y, low, high - uShop.z, soft.y);
      float bar = mix(1.0 - within(abs(at.x), -0.1, 0.18, soft.x), 0.95, blur) * (1.0 - within(at.y, 8.1, 8.5, soft.y));
      vec3 front = mix(wall * 0.72, vec3(0.93, 0.9, 0.84), step(0.5, rnd(vec2(uDoor > 1.5 ? 1.0 : floor(n / uShop.x), uSeed))));
      c = uKind > 2.5 ? mix(wall, uTrim, 0.4) : front;
      c = mix(c, uTrim * 0.55, hole);
      hole *= bar;
      pane = mix(pane * 0.8, vec3(0.98, 0.86, 0.62), 0.28 * (1.0 - door));
      on = uNight * 0.9;
    }
    c = mix(c, pane, hole);
    // warm light from inside, at night
    lit = vec3(1.0, 0.78, 0.45) * hole * on * 0.85;
    diffuseColor.rgb = c;
  }
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.44, 0.55), uNight);
  // walls in shade stay friendly
  totalEmissiveRadiance += lit + diffuseColor.rgb * (vBay.x == 0.0 ? 0.04 : 0.17) * (1.0 - uNight);`;

function build(kind, style, seed) {
  const shop = /^(shops|single|store)$/.test(kind),
    parking = kind === 'park',
    s = shop ? shopStyle(style) : STYLES[style],
    w = s.window,
    walls = TOWN[s.colors],
    list = Array.isArray(walls) ? walls : [walls],
    glassy = !!s.pattern,
    fronts = s.colors === 'fronts',
    // buildings take turns with the colors, and rows of house fronts change along the wall
    first = fronts ? list : [list[seed % list.length]],
    m = new THREE.MeshLambertMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const own = {
    ...grain,
    uNight: night, // at night the walls go dim and windows light up
    uWin: { value: new THREE.Vector4(w.w, w.sill, w.h, fronts ? w.pair || 1 : 1e4) },
    uDoor: { value: { shops: 1, single: 2 }[kind] || 0 },
    uShop: { value: shop ? new THREE.Vector4(s.shop.every, s.shop.seat, s.shop.head, s.shop.pier) : new THREE.Vector4() },
    uWall: { value: Array.from({ length: 5 }, (_, i) => lin(first[i % first.length])) },
    uCount: { value: first.length },
    uSeed: { value: fronts ? seed : 0 },
    uKind: { value: parking ? 4 : shop ? (glassy ? 3 : 2) : glassy ? 1 : 0 },
    uRoof: { value: lin(TOWN.roofs[seed % TOWN.roofs.length]) },
    uTrim: { value: lin(s.dark ? TOWN.darkTrim : TOWN.trim) },
    uPanes: { value: glassy && !parking ? PATTERNS.indexOf(s.pattern) : 0 },
    uTint: { value: TOWN.mosaic.map(lin) },
    uPane: { value: lin(TOWN.pane) },
    uPark: { value: new THREE.Vector4(parking || glassy ? FILL[s.park.fill] : 0, s.park.every, s.park.wide, STYLES.common.deck.base) },
    uBars: { value: lin(TOWN.screens[s.park.fill]) },
    uDark: { value: lin(TOWN.screens.dark) },
  };
  m.customProgramCacheKey = () => 'merrick town';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, own);
    sh.vertexShader = `attribute vec2 bay;\nvarying vec2 vFloor;\nvarying vec2 vBay;\nvarying vec3 vAt;\n${sh.vertexShader}`.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvFloor = uv;\nvBay = bay;\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    );
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <color_fragment>', `#include <color_fragment>\n${BODY}`);
  };
  m.userData.keep = true; // shared, so it outlives the shapes it is on
  return m;
}

const made = new Map();
/** The material of a floor by its name, "front common 2", "shops common 2", "single common 2" for one store, "store common 2" for shops without doors, or "park common 2" for parking. */
export function town(name) {
  if (!made.has(name)) {
    const [kind, style, seed] = name.split(' ');
    made.set(name, build(kind, style, +seed));
  }
  return made.get(name);
}
/** The name of the material of a floor. Buildings take turns with the colors. */
export const frontOf = (b, l) => `${{ shops: b.single ? 'single' : 'shops', store: 'store' }[frontKind(b, l)] || 'front'} ${styleOf(b, l)} ${b.id % 8}`;
/** The same for a parking floor that looks like the building of that number. */
export const parkFront = ({ style, seed }) => `park ${style} ${seed % 8}`;

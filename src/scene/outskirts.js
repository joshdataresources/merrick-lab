// The suburb past the edge of the board, faded into what is behind it. What goes where is in layout/suburb.js. It is only to look
// at: nothing in it can be tapped, and no number counts it. Its shapes are made once, and only its materials change with the look. On
// the map its houses and streets have thin lines around them, which fade with it.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { FADE, openParts, suburb } from '../layout/suburb.js';
import { edge, EDGE, fadeFor, setEdge } from '../look/edge.js';
import { skin } from '../look/skins.js';
import { leafyTrees } from '../look/trees.js';
import { night } from '../look/night.js';
import { HOUSES, placed, ROAD_Y, ROOFS } from './design.js';
import { acc, ground, mesh, pushFace, pushFlat, pushPrism } from './geometry.js';
import { C, follow, surface } from './materials.js';
import { scene } from './renderer.js';
import { shared } from './shared.js';
import { textured } from './grain.js';
import { darker, mapTrees } from './trees.js';

const NEAR = 700, // ft from the edge that have trees with leaves in the Render look
  EAVES = 1.4, // ft that a roof goes past the walls
  LINES = 0.6, // how dark the lines around the houses and the streets are right at the edge. Further out they fade
  PIERS = 90; // ft between two of them under the tracks

let outline, // the lines around the houses and the streets
  parts, // { m: a mesh, name: of its surface, o: options, cast: whether it has a shadow in the Render look, seen: how much of it the map draws }
  crowns, // the trees: { map, look }, where look is made when the Render look is first on
  leafy;
const both = { side: THREE.DoubleSide },
  SEEN = 1800; // ft from the edge. On the map less than a twentieth is left of the houses and trees further out, so they are not drawn

const flat = (p) => [p.map(ground)],
  /** A strip along a line, from so many ft to one side of it to so many to the other. */
  strip = ({ a, d: [u, v], l }, from, to) => flat([[0, from], [l, from], [l, to], [0, to]].map(([s, t]) => [a[0] + u * s - v * t, a[1] + v * s + u * t]));

/** A house like the ones on the board: four walls and a gable roof along the longer side. */
function house(walls, roof, { p, d, h: [wide, deep, eave, top] }, line) {
  const at = (s, t, z) => [p[0] + d[0] * s - d[1] * t, p[1] + d[1] * s + d[0] * t, z],
    [a, b] = [wide / 2, deep / 2],
    [e, f] = [a + EAVES, b + EAVES],
    low = eave - 0.8,
    c = [at(-e, -f, low), at(e, -f, low), at(e, f, low), at(-e, f, low)],
    along = wide >= deep,
    [r, s] = along ? [at(-e, 0, top), at(e, 0, top)] : [at(0, -f, top), at(0, f, top)];
  pushPrism(walls, flat([at(-a, -b), at(a, -b), at(a, b), at(-a, b)]), 0, eave, { roof: false });
  for (const q of along ? [[c[0], c[1], s, r], [c[2], c[3], r, s]] : [[c[1], c[2], s, r], [c[3], c[0], r, s]]) pushFace(roof, q, true);
  for (const q of along ? [[c[3], c[0], r], [c[1], c[2], s]] : [[c[0], c[1], r], [c[2], c[3], s]]) pushFace(walls, q, false);
  if (!line) return;
  // around the roof, along its ridge, and down the corners
  for (const [A, B] of [[c[0], c[1]], [c[1], c[2]], [c[2], c[3]], [c[3], c[0]], [r, s], ...(along ? [[c[3], r], [c[0], r], [c[1], s], [c[2], s]] : [[c[0], r], [c[1], r], [c[2], s], [c[3], s]])]) line(A, B);
  for (const [x, y] of [[-a, -b], [a, -b], [a, b], [-a, b]]) line(at(x, y, 0), at(x, y, low));
}

/** Thin lines that fade like what they are around. list: [x, y, z] of both ends of each, in the scene. */
function thin(list) {
  const g = new THREE.BufferGeometry(),
    m = new THREE.ShaderMaterial({
      uniforms: { ...edge, uInk: { value: new THREE.Color() }, uDark: { value: LINES } },
      vertexShader: `
        varying vec2 vAt;
        void main() {
          vec4 at = modelMatrix * vec4(position, 1.0);
          vAt = at.xz;
          gl_Position = projectionMatrix * viewMatrix * at;
        }`,
      fragmentShader: `
        uniform vec3 uInk;
        uniform float uDark;
        varying vec2 vAt;
        ${EDGE}
        void main() { gl_FragColor = vec4(uInk, uDark * (1.0 - goneAt(vAt)) / uFade.x); }`,
      transparent: true,
      depthWrite: false,
    });
  g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
  follow(m, (v) => v.uniforms.uInk.value.copy(C.edge));
  return new THREE.LineSegments(g, m);
}

/** The plainest crown there is, with one light side and one dark side, for what is far away in the Render look. */
function plainCrown() {
  const all = new THREE.IcosahedronGeometry(1, 0).attributes.position,
    corners = Array.from({ length: all.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(all, i)),
    // nobody sees them from below
    kept = corners.filter((_, i) => { const t = i - (i % 3); return corners.slice(t, t + 3).some((v) => v.y > -0.5); }); // prettier-ignore
  return shared({ position: [3, kept.flatMap((v) => v.toArray())], normal: [3, kept.flatMap((v) => v.clone().setY(v.y + 0.12).normalize().toArray())] });
}
/** Trees of one crown each, all of the same shape. There are thousands, and none is close. tint(color, a, b): sets the green of one by two numbers of its own. */
function light(list, shape, material, tint, tilt = 0) {
  const m = new THREE.InstancedMesh(shape, material, list.length),
    o = new THREE.Object3D(),
    c = new THREE.Color();
  list.forEach(([x, y, z, r, t], i) => {
    o.position.set(x, z + t * 0.6, -y);
    o.rotation.set(i * tilt, i * 2.4, 0);
    o.scale.setScalar(r * 1.04);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, tint(c, (i * 0.618034) % 1, (i * 0.754877) % 1));
  });
  return m;
}

function build() {
  const D = app.design,
    frame = D.base.map((v) => v / 10),
    [x0, y0, x1, y1] = frame,
    out = FADE.reach + 400,
    made = suburb(D),
    G = (app.suburb = placed()),
    trees = (app.suburbTrees = new THREE.Group()),
    [land, walk, road, rail] = [acc(), acc(), acc(), acc()],
    walls = HOUSES.map(acc),
    roofs = ROOFS.map(acc),
    off = ([x, y]) => Math.hypot(Math.max(x0 - x, x - x1, 0), Math.max(y0 - y, y - y1, 0)),
    byWay = (list, at) => list.map((v) => [off(at(v)), v]).sort((p, q) => p[0] - q[0]),
    // the closest come first, so the map can leave out the rest
    homes = byWay(made.homes, (h) => h.p),
    grown = byWay(made.trees, (t) => t),
    seen = new Map();
  setEdge(frame, D.turn);
  // a hair lower than on the board, where a street runs a little way in under its edge
  pushFlat(land, [[[x0 - out, y0 - out], [x1 + out, y0 - out], [x1 + out, y1 + out], [x0 - out, y1 + out]], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]].map((r) => r.map(ground)), -0.05, -1);
  const ink = [],
    line = (...ends) => ends.forEach(([x, y, z]) => ink.push(x, z, -y));
  for (const s of made.streets) {
    pushFlat(walk, strip(s, -s.side, s.side), 0.12, -1);
    pushFlat(road, strip(s, -s.w / 2, s.w / 2), ROAD_Y - 0.02, -1);
    // along the curbs and behind the sidewalks, open where another street crosses
    for (const wide of [(m) => m.w / 2, (m) => m.side])
      for (const t of [wide(s), -wide(s)]) for (const [from, to] of openParts(s, t, made.streets, wide)) line(...[from, to].map((e) => [s.a[0] + s.d[0] * e - s.d[1] * t, s.a[1] + s.d[1] * e + s.d[0] * t, ROAD_Y + 0.05]));
  }
  for (const t of made.tracks) {
    const way = t.d[0]; // it runs along the board's own axis
    for (const [from, to, low, high] of t.decks) {
      const p = strip(t, from * way, to * way);
      pushPrism(rail, p, low, high, { under: true });
      for (let s = PIERS; s < t.l; s += PIERS) pushPrism(rail, strip({ ...t, a: [t.a[0] + way * (s - 2.5), t.a[1]], l: 5 }, from * way + 2 * way, to * way - 2 * way), 0, low, { roof: false });
    }
  }
  homes.forEach(([ft, h], i) => {
    const [A, B] = [walls[(i * 7) % walls.length], roofs[(i * 5) % roofs.length]];
    house(A, B, h, ft < SEEN && line);
    if (ft < SEEN) for (const x of [A, B]) seen.set(x, x.ix.length);
  });
  // what covers the most is drawn last, so what is hidden costs nothing
  const add = (A, name, order, o, cast) => {
    const m = mesh(A, null, { cast, order });
    G.add(m);
    return { m, name, o, cast, seen: seen.get(A) ?? Infinity };
  };
  parts = [
    ...walls.map((A, i) => add(A, HOUSES[i], 2, undefined, true)),
    ...roofs.map((A, i) => add(A, ROOFS[i], 2, both, true)),
    add(rail, 'rail3d', 2, both, true),
    add(road, 'road', 3),
    add(walk, 'paving', 4),
    add(land, 'grass', 5),
  ];
  G.add((outline = thin(ink)));
  const upTo = (ft) => grown.filter(([d]) => d < ft).map(([, t]) => t);
  crowns = { map: new THREE.Group() };
  crowns.map.add(...mapTrees(upTo(SEEN), { material: textured(follow(new THREE.MeshLambertMaterial({ vertexColors: true }), darker), 'crown', true), detail: 0 }).children);
  for (const m of crowns.map.children) m.castShadow = m.receiveShadow = false; // it is faint, and shadows take the most time
  leafy = () => {
    const near = upTo(NEAR),
      g = leafyTrees(near);
    g.add(light(grown.slice(near.length).map(([, t]) => t), plainCrown(), skin('far'), (c, a, b) => c.setScalar(0.8 + 0.45 * b), 1));
    trees.add(g);
    return g;
  };
  trees.add(crowns.map);
  G.add(trees);
  scene.add(G);
}

const kept = new Map();
/** The materials of the map for past the edge. They stay, like the shapes, so switching the look is quick. */
function faded(name, o) {
  if (!kept.has(name)) kept.set(name, surface(name, { ...o, past: true }));
  const m = kept.get(name);
  m.userData.follow(m, night.value);
  return m;
}

/** Puts it there, in the materials of the look that is on. */
export function buildSuburb() {
  if (app.drawing) return; // the lines and the depth are of the board
  if (!parts) build();
  const look = !!app.look;
  for (const { m, name, o, cast, seen } of parts) {
    m.material = look ? skin(name, o) : faded(name, o);
    m.castShadow = look && !!cast;
    m.receiveShadow = look; // on the map it is faint, and shadows take the most time
    m.geometry.setDrawRange(0, look ? Infinity : seen);
  }
  if (look) crowns.look = crowns.look || leafy();
  else {
    for (const { material: m } of crowns.map.children) {
      m.userData.follow(m, night.value);
      fadeFor('map'); // render.js sets it for the Render look
    }
  }
  outline.visible = !look;
  if (!look) outline.material.userData.follow(outline.material, night.value);
  crowns.map.visible = !look;
  if (crowns.look) crowns.look.visible = look;
  app.suburb.updateMatrixWorld(true);
}
/** Whether it shows: only around the board, and not in a line drawing. Its trees go with the ones on the board. */
export function showSuburb(on, trees = on) {
  app.suburb.visible = on;
  app.suburbTrees.visible = trees;
}

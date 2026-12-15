// Everything that stays: land, streets, houses with pitched roofs, trees, the station.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { pairs } from '../layout/clip.js';
import { acc, clearGroup, ground, lines, mesh, pushFace, pushFlat, pushPrism, pushRibbon } from './geometry.js';
import { C } from './materials.js';
import { scene } from './renderer.js';

const lambert = (color, o) => new THREE.MeshLambertMaterial({ color, ...o });
const polyOf = (rings) => rings.map((r) => pairs(r).map(ground));
const triples = (flat) => {
  const out = [];
  for (let i = 0; i < flat.length; i += 3) out.push([flat[i] / 10, flat[i + 1] / 10, flat[i + 2] / 10]);
  return out;
};

export function buildContext() {
  const D = app.data,
    H = app.half;
  if (app.context) {
    clearGroup(app.context);
    scene.remove(app.context);
  }
  const G = (app.context = new THREE.Group());
  scene.add(G);

  // The land sits on a base like a physical model. Its depth is a look, not a measurement.
  const square = [[[-H, -H], [H, -H], [H, H], [-H, H]]],
    side = acc(),
    land = acc();
  pushPrism(side, square, -H * 0.03, -0.5);
  pushFlat(land, square, 0, -1);
  G.add(mesh(side, lambert(C.side)), mesh(land, lambert(C.land)));

  // flat layers, each a little above the last so they never flicker
  for (const [key, color, y] of [
    ['green', 'grass', 0.4],
    ['water', 'water', 0.8],
    ['parking', 'lots', 1.2],
    ['sidewalks', 'paving', 1.6],
    ['streets', 'road', 2],
  ]) {
    const A = acc();
    for (const rings of D[key]) pushFlat(A, polyOf(rings), y, -1);
    G.add(mesh(A, lambert(C[color])));
  }
  const creek = [];
  for (const l of D.waterway) {
    const p = pairs(l).map(ground);
    for (let i = 0; i < p.length - 1; i++) creek.push(p[i][0], 1, p[i][1], p[i + 1][0], 1, p[i + 1][1]);
  }
  G.add(lines(creek, C.water, 1));

  // houses: walls to the eaves, then the gable roof from the model
  const walls = acc(),
    roofs = acc();
  for (const h of D.houses) {
    const eave = h.h / 10;
    for (const rings of h.p) pushPrism(walls, polyOf(rings), 0, eave);
    const [a, b, c, d, r0, r1] = pairs(h.r).map((p, i) => [...p, i < 4 ? eave : h.z / 10]);
    pushFace(roofs, [a, b, r1, r0], true);
    pushFace(roofs, [c, d, r0, r1], true);
    pushFace(roofs, [d, a, r0]);
    pushFace(roofs, [b, c, r1]);
  }
  G.add(mesh(walls, lambert(C.house), { cast: true }));
  G.add(mesh(roofs, lambert(C.roof, { side: THREE.DoubleSide }), { cast: true }));

  // other buildings that stay
  const stay = acc(),
    edges = [];
  for (const o of D.others) if (o.lot < 0) for (const rings of o.p) pushPrism(stay, polyOf(rings), 0, o.h / 10, { E: edges });
  G.add(mesh(stay, lambert(C.now), { cast: true }), lines(edges, C.edge, 0.25));

  // the station: viaduct, platform, canopy, head houses and track, and the rails beyond it
  const st = acc();
  for (const part of Object.values(D.station3d)) for (const face of part) pushFace(st, triples(face));
  for (const l of D.rail) pushRibbon(st, pairs(l).map(ground), 4, 2.4);
  G.add(mesh(st, lambert(C.rail3d, { side: THREE.DoubleSide }), { cast: true }));

  // trees, placed and sized as in the model
  const n = D.trees.length / 4,
    crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), lambert(C.crown), n),
    trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5), lambert(C.trunk), n),
    o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const [x, y, s, h] = D.trees.slice(i * 4, i * 4 + 4),
      r = s / 10,
      t = h / 10;
    // in the model a crown fills 0.38 to 1.02 of the height and 0.975 of the width
    o.position.set(x, t * 0.7, -y);
    o.scale.set(r * 0.975, t * 0.32, r * 0.975);
    o.updateMatrix();
    crowns.setMatrixAt(i, o.matrix);
    o.position.set(x, t * 0.26, -y);
    o.scale.set(r * 0.1, t * 0.52, r * 0.1);
    o.updateMatrix();
    trunks.setMatrixAt(i, o.matrix);
  }
  crowns.castShadow = crowns.receiveShadow = true;
  app.treeG = new THREE.Group();
  app.treeG.add(crowns, trunks);
  G.add(app.treeG);

  // the walk from the station along the streets
  app.ringG = new THREE.Group();
  for (const [key, color] of [['walk10', 'w10'], ['walk5', 'w5']]) {
    const A = acc();
    for (const l of D[key]) pushRibbon(A, pairs(l).map(ground), 7, key === 'walk5' ? 3.2 : 2.8);
    app.ringG.add(mesh(A, new THREE.MeshBasicMaterial({ color: C[color], transparent: true, opacity: key === 'walk5' ? 0.6 : 0.35 }), { receive: false }));
  }
  G.add(app.ringG);
}

// The part that changes: today's downtown buildings, hub massing on their lots, or the proposed design.
import THREE from '../three-global.js';
import { app, onDesign } from '../app.js';
import { pairs } from '../layout/clip.js';
import { neighbors } from '../layout/board.js';
import { buildDowntown, toMap } from '../layout/lots.js';
import { acc, clearGroup, fatLines, ground, lines, mesh, pushPrism } from './geometry.js';
import { C, floorTex, PTS_GLASS } from './materials.js';
import { buildDesignScene, designOutline } from './design.js';
import { renderer, scene } from './renderer.js';

const inScene = (lot, poly) => poly.map((r) => r.map((p) => ground(toMap(lot, p))));

export function buildDowntownScene() {
  app.B = buildDowntown(app.S, app.lots);
  if (app.town) {
    clearGroup(app.town);
    scene.remove(app.town);
  }
  const G = (app.town = new THREE.Group());
  scene.add(G);
  app.pick = [];
  const edges = [];
  if (onDesign()) buildDesignScene(G);
  else if (app.S.view === 'now') {
    const A = acc();
    for (const o of app.data.others)
      if (o.lot >= 0)
        for (const rings of o.p)
          pushPrism(A, rings.map((r) => pairs(r).map(ground)), 0, o.h / 10, { id: o.lot, E: edges });
    app.pick.push(mesh(A, new THREE.MeshLambertMaterial({ color: C.now }), { cast: true }));
  } else {
    const by = { g0: acc(), pts: acc() };
    for (const b of app.B)
      for (const s of b.shapes)
        pushPrism(by[s.kind === 'pts' ? 'pts' : 'g0'], inScene(b.lot, s.p), s.y0, s.y1, {
          fh: s.fh,
          id: b.lot.id,
          E: edges,
        });
    for (const k in by) {
      if (!by[k].ix.length) continue;
      const glass = k === 'pts' ? { transparent: true, opacity: PTS_GLASS } : {};
      // glass floors cast no shadow, or they would darken the roof seen through them
      app.pick.push(mesh(by[k], new THREE.MeshLambertMaterial({ color: C[k], map: floorTex, ...glass }), { cast: k !== 'pts', receive: k !== 'pts' }));
    }
  }
  if (!onDesign()) G.add(...app.pick, lines(edges, C.edge, 0.45));
  drawSelection();
  renderer.shadowMap.needsUpdate = true;
}

export function drawSelection() {
  if (app.selG) {
    clearGroup(app.selG);
    scene.remove(app.selG);
    app.selG = null;
  }
  if (app.sel == null) return;
  if (onDesign()) {
    app.selG = designOutline(app.P[app.sel], { under: !app.joining && app.held == null });
    if (app.joining) for (const i of neighbors(app.state, app.sel)) if (app.S.view === 'design' || app.P[i].cell) app.selG.add(...designOutline(app.P[i], { color: C.com, px: 3 }).children);
    scene.add(app.selG);
    return;
  }
  const b = app.B[app.sel],
    E = [],
    A = acc();
  if (app.S.view === 'now') pushPrism(A, inScene(b.lot, b.lot.poly), 0, b.lot.was, { E });
  else for (const s of b.shapes) pushPrism(A, inScene(b.lot, s.p), s.y0, s.y1, { E });
  app.selG = new THREE.Group();
  app.selG.add(fatLines(E, C.meas, 2));
  scene.add(app.selG);
}

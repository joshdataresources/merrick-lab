// The part of the model that changes: what is on the board, or today's downtown buildings.
import THREE from '../three-global.js';
import { app, onBoard } from '../app.js';
import { pairs } from '../layout/clip.js';
import { neighbors } from '../layout/board.js';
import { acc, clearGroup, ground, lines, mesh, pushPrism } from './geometry.js';
import { C, surface } from './materials.js';
import { buildContext } from './context.js';
import { buildDesignContext, buildDesignScene, designOutline, tint } from './design.js';
import { lawnsOf } from './garden.js';
import { textures } from './grain.js';
import { buildSuburb } from './outskirts.js';
import { renderer, scene } from './renderer.js';
import * as life from '../life/life.js';

/** Draws all of it again: what stays and what changes, with the materials of the look that is on. */
export function redraw() {
  buildContext();
  buildDesignContext();
  buildSuburb();
  buildDowntownScene();
  life.rebuild();
}

export function buildDowntownScene() {
  if (app.town) {
    clearGroup(app.town);
    scene.remove(app.town);
  }
  const G = (app.town = new THREE.Group());
  scene.add(G);
  textures();
  app.pick = [];
  if (onBoard()) buildDesignScene(G);
  else {
    const A = acc(),
      edges = [];
    for (const o of app.data.others)
      if (o.lot >= 0)
        for (const rings of o.p)
          pushPrism(A, rings.map((r) => pairs(r).map(ground)), 0, o.h / 10, { E: edges });
    G.add(mesh(A, surface('now'), { cast: true }));
    if (!app.look) G.add(lines(edges, C.edge, 0.45));
  }
  drawSelection();
  renderer.shadowMap.needsUpdate = true;
}

/** Outlines what is picked, and the neighbors it can be merged with while one is being chosen. */
export function drawSelection() {
  if (app.selG) {
    clearGroup(app.selG);
    scene.remove(app.selG);
    app.selG = null;
  }
  // a building that is shaped has its floors marked instead
  if (app.sel == null || !onBoard() || app.detail) return;
  app.selG = designOutline(app.P[app.sel], { under: !app.joining && app.held == null });
  if (app.P[app.sel].cell && !app.joining) for (const { foot, y } of lawnsOf(app.P[app.sel])) app.selG.add(...tint(foot, C.lots3d, 0.16, y + 0.55).children);
  // buildings merge with buildings, and lots with lots
  if (app.joining) for (const i of neighbors(app.state, app.sel)) if (!!app.P[i].cell === !!app.P[app.sel].cell) app.selG.add(...designOutline(app.P[i], { color: C.join, px: 4 }).children);
  scene.add(app.selG);
}

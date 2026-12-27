// Export view: the same view as a render, as lines and as depth, with the camera's place on the real map. For an image model
// that paints over the massing, so heights and footprints have to stay exactly where they are.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { finish, lightNow, setLook } from '../look/render.js';
import { pass } from '../look/pass.js';
import { night } from '../look/night.js';
import { clock } from '../look/sun.js';
import { show as showLife } from '../life/life.js';
import { even } from '../scene/background.js';
import { buildDowntownScene, drawSelection, redraw } from '../scene/downtown.js';
import { C, fade } from '../scene/materials.js';
import { showSuburb } from '../scene/outskirts.js';
import { pcam, renderer, scene } from '../scene/renderer.js';
import { say, setTool } from '../ui/blocks.js';
import { clear } from '../ui/pointer.js';
import { cameraText } from './place.js';
import { eye } from './street.js';
import { zip } from './zip.js';

const FINER = 2, // the lines are drawn this much larger, then made smaller, so they come out smooth
  PEN = { angle: 0.35, step: 0.012 }; // where an edge shows: how far a face turns, and how big a step in distance is, as a share of it. A look

/** Where an edge is: the face turns, something stands in front of something else, or one surface ends and another starts. */
const ink = pass(
  { tKind: { value: null }, tFace: { value: null }, tDepth: { value: null }, tLine: { value: null }, one: { value: new THREE.Vector2() }, Pi: { value: new THREE.Matrix4() }, flat_: { value: 0 } },
  `
  uniform sampler2D tKind, tFace, tDepth, tLine;
  uniform vec2 one;
  uniform mat4 Pi;
  uniform float flat_;
  varying vec2 vUv;
  float far(vec2 uv) { vec4 p = Pi * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0); return -p.z / p.w; }
  float edge(vec2 vUv) {
    vec3 k = texture2D(tKind, vUv).rgb;
    float e = 0.0, f = far(vUv);
    for (int i = 0; i < 2; i++) {
      vec2 d = i == 0 ? vec2(one.x, 0.0) : vec2(0.0, one.y);
      vec4 a = texture2D(tKind, vUv + d);
      e = max(e, step(0.004, distance(a.rgb, k)));
      // trees are one shape each. Only their outline shows
      float tree = step(0.99, k.g) * step(0.99, a.g);
      e = max(e, step(${PEN.angle.toFixed(3)}, distance(texture2D(tFace, vUv + d).rgb, texture2D(tFace, vUv).rgb)) * (1.0 - tree));
      // a step in distance that the slope of the surface does not explain
      float g = far(vUv + d), h = far(vUv - d);
      e = max(e, step(${PEN.step.toFixed(4)} * min(f, flat_ > 0.5 ? 300.0 : f), abs(g + h - 2.0 * f)) * step(f, g + 0.001));
    }
    return max(e, 1.0 - texture2D(tLine, vUv).r);
  }
  void main() {
    // two points wide, which is one in the picture
    float e = max(edge(vUv), max(edge(vUv - vec2(one.x, 0.0)), max(edge(vUv - vec2(0.0, one.y)), edge(vUv - one))));
    gl_FragColor = vec4(vec3(1.0 - 0.9 * e), 1.0);
  }`,
);
/** Near is white and far is black. With a lens the steps get wider with distance, as eyes see them. */
const gray = pass(
  { tDepth: { value: null }, Pi: { value: new THREE.Matrix4() }, ends: { value: new THREE.Vector2() }, flat_: { value: 0 }, raw: { value: 0 } },
  `
  uniform sampler2D tDepth;
  uniform mat4 Pi;
  uniform vec2 ends;
  uniform float flat_, raw;
  varying vec2 vUv;
  void main() {
    float z = texture2D(tDepth, vUv).r;
    vec4 p = Pi * vec4(vec3(vUv, z) * 2.0 - 1.0, 1.0);
    float d = -p.z / p.w;
    if (raw > 0.5) { gl_FragColor = vec4(d, z < 1.0 ? 1.0 : 0.0, 0.0, 1.0); return; }
    float v = flat_ > 0.5 ? (ends.y - d) / (ends.y - ends.x) : (1.0 / d - 1.0 / ends.y) / (1.0 / ends.x - 1.0 / ends.y);
    gl_FragColor = vec4(vec3(z < 1.0 ? clamp(v, 0.0, 1.0) : 0.0), 1.0);
  }`,
);

const bytes = (canvas) => new Promise((ok, no) => canvas.toBlob((b) => (b ? b.arrayBuffer().then((a) => ok(new Uint8Array(a))) : no(new Error('no picture'))), 'image/png'));
/** Takes what is on the screen's canvas now, at the size of the pictures. */
function copy(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  g.drawImage(renderer.domElement, 0, 0, w, h);
  return c;
}

/** Draws the scene with other materials for as long as it takes. of: gives the material of an object, or null to leave it out. */
function dressed(of, draw) {
  const was = [];
  scene.traverse((o) => {
    if (!o.material) return;
    was.push([o, o.material, o.visible]);
    const m = of(o);
    if (m) o.material = m;
    else o.visible = false;
  });
  draw();
  for (const [o, m, v] of was) ((o.material = m), (o.visible = v));
}

/** The lines and the depth. The scene is the plain one here, with round trees, so both show clean shapes. */
function linesAndDepth(w, h) {
  const cam = app.cam,
    persp = cam === pcam,
    ratio = renderer.getPixelRatio(),
    fine = Math.min(ratio * FINER, 8000 / Math.max(app.VW, app.VH)),
    W = Math.round(app.VW * fine),
    H = Math.round(app.VH * fine),
    near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter },
    t = () => new THREE.WebGLRenderTarget(W, H, near),
    [kind, face, line] = [t(), t(), t()],
    made = [],
    solid = (o) => o.isMesh && !o.isLineSegments2 && o.material.visible !== false && !o.material.isShaderMaterial,
    inLines = (o) => solid(o) && !o.userData.mass, // a deck with a facade has its plain slabs in the depth only
    // every material gets a color of its own. Crowns of trees are the ones with full green
    flat = new Map(),
    one = (m) => ((made.push(m), m)),
    kindOf = (o) => {
      const tree = o.isInstancedMesh,
        key = tree ? o.geometry.type : o.material.color.getHexString();
      if (!flat.has(key)) {
        const n = flat.size + 1;
        flat.set(key, one(new THREE.MeshBasicMaterial({ color: new THREE.Color(((n * 53) % 251) / 255, tree ? 1 : ((n * 97) % 239) / 255, ((n * 29) % 233) / 255), side: THREE.DoubleSide })));
      }
      return flat.get(key);
    },
    blank = one(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })),
    pen = one(new THREE.LineBasicMaterial({ color: 0x000000 })),
    normal = one(new THREE.MeshNormalMaterial({ side: THREE.DoubleSide })),
    shot = (to, of) => {
      renderer.setRenderTarget(to);
      renderer.setClearColor(0xffffff, 1);
      dressed(of, () => renderer.render(scene, cam));
      renderer.setClearColor(0x000000, 0);
    };
  kind.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
  cam.updateMatrixWorld();
  shot(kind, (o) => (inLines(o) ? kindOf(o) : null));
  shot(face, (o) => (inLines(o) ? normal : null));
  shot(line, (o) => (inLines(o) ? blank : o.isLineSegments && !o.isMesh ? pen : null));
  renderer.setPixelRatio(fine);
  renderer.setSize(app.VW, app.VH, false);
  const u = ink.u;
  Object.assign(u.tKind, { value: kind.texture });
  Object.assign(u.tFace, { value: face.texture });
  Object.assign(u.tLine, { value: line.texture });
  u.tDepth.value = gray.u.tDepth.value = kind.depthTexture;
  u.one.value.set(1 / W, 1 / H);
  u.Pi.value.copy(cam.projectionMatrixInverse);
  gray.u.Pi.value.copy(cam.projectionMatrixInverse);
  u.flat_.value = gray.u.flat_.value = persp ? 0 : 1;
  ink.draw(null);
  const drawing = copy(w, h);
  // the nearest and the farthest thing in the view
  const small = new THREE.WebGLRenderTarget(256, 160, { ...near, type: THREE.FloatType }),
    px = new Float32Array(256 * 160 * 4),
    ends = [Infinity, -Infinity];
  // the depth is of the massing alone, without the facades of the parking decks
  shot(kind, (o) => (solid(o) && !o.userData.rim ? kindOf(o) : null));
  gray.u.raw.value = 1;
  gray.draw(small);
  renderer.readRenderTargetPixels(small, 0, 0, 256, 160, px);
  for (let i = 0; i < px.length; i += 4) if (px[i + 1] > 0.5) ((ends[0] = Math.min(ends[0], px[i])), (ends[1] = Math.max(ends[1], px[i])));
  gray.u.raw.value = 0;
  gray.u.ends.value.set(...ends);
  gray.draw(null);
  const depth = copy(w, h);
  renderer.setPixelRatio(ratio);
  renderer.setSize(app.VW, app.VH, false);
  for (const x of [kind, face, line, small, kind.depthTexture, ...made]) x.dispose();
  return { drawing, depth, ends };
}

/** The camera, worked out from the picture itself, so the space under the panel counts too. */
function camera() {
  const cam = app.cam,
    persp = cam === pcam,
    at = (x, y, z) => new THREE.Vector3(x, y, z).unproject(cam),
    ray = (x, y) => at(x, y, 1).sub(at(x, y, -1)).normalize(),
    mid = ray(0, 0),
    angle = (a, b) => (a.angleTo(b) * 180) / Math.PI,
    tilt = (Math.asin(mid.y) * 180) / Math.PI,
    // straight down, the direction is the one at the top of the picture
    ahead = tilt < -89 ? at(0, 1, -1).sub(at(0, -1, -1)) : mid;
  return {
    at: [cam.position.x, -cam.position.z],
    height: app.street ? eye() : cam.position.y,
    way: [ahead.x, -ahead.z],
    tilt,
    lens: persp ? { high: angle(ray(0, 1), ray(0, -1)), wide: angle(ray(-1, 0), ray(1, 0)) } : null,
    perPixel: persp ? undefined : at(1, 0, 0).distanceTo(at(-1, 0, 0)) / Math.round(app.VW * renderer.getPixelRatio()),
  };
}

let busy = false;
/** Makes the pictures and the text, and saves them as one zip file. */
export async function exportView() {
  if (busy) return;
  busy = true;
  const button = document.getElementById('export'),
    had = { sel: app.sel, colors: app.S.colors, uses: app.S.uses, look: app.look };
  if (button) button.disabled = true;
  say('Making the pictures. This takes a few seconds.');
  if (app.tool === 'stand') setTool('select'); // no lit streets in the pictures
  clear();
  app.exporting = true;
  try {
    await new Promise((r) => setTimeout(r, 30));
    // nothing but the massing: no outline, no lines on the ground, no colors of zones or uses
    app.sel = null;
    app.S.colors = app.S.uses = false;
    app.clean = true;
    showLife(); // no cars and no people either
    buildDowntownScene();
    const [w, h] = [renderer.domElement.width, renderer.domElement.height],
      cam = camera(),
      now = new Date();
    let render;
    if (app.look) {
      const result = await finish();
      result();
      render = copy(w, h);
    } else {
      // one even color in place of the waves, and the suburb fades into that
      even(new THREE.Color('#fff').lerp(C['wave-a'], night.value));
      renderer.setRenderTarget(null);
      renderer.render(scene, app.cam);
      render = copy(w, h);
    }
    const light = lightNow();
    app.drawing = app.look ? 'slim' : 'round'; // the trees as they are in the render
    setLook(false);
    fade(0); // the lines go by the colors of the day, so they are the same at any time
    redraw();
    app.context.visible = app.S.today;
    app.designG.visible = !app.S.today;
    showSuburb(false); // the lines and the depth are of the board
    app.treeG.visible = app.designTrees.visible = app.S.trees;
    const { drawing, depth, ends } = linesAndDepth(w, h),
      two = (n) => String(n).padStart(2, '0'),
      day = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`,
      text = cameraText({ ...cam, made: `${day} ${two(now.getHours())}:${two(now.getMinutes())}`, size: [w, h], depth: ends, light: { ...light, time: clock(app.S.hour) } }),
      files = { 'render.png': await bytes(render), 'lines.png': await bytes(drawing), 'depth.png': await bytes(depth), 'camera.txt': new TextEncoder().encode(text) },
      a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([zip(files, now)], { type: 'application/zip' }));
    a.download = `merrick-view-${day}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    say('Saved. The zip file has the render, the lines, the depth and the camera.');
  } catch (e) {
    say('The pictures could not be made in this browser.');
    console.warn(e);
  } finally {
    app.drawing = app.clean = app.exporting = false;
    app.sel = had.sel;
    app.S.colors = had.colors;
    app.S.uses = had.uses;
    renderer.setRenderTarget(null);
    setLook(had.look);
    fade(night.value);
    redraw();
    app.after?.();
    drawSelection();
    if (button) button.disabled = false;
    busy = false;
  }
}

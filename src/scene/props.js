// What makes a block look lived in: balconies, awnings, shop signs and what stands on a roof. All of it is a look. It is only
// drawn on real or painted fronts, never on plain massing, in a line drawing or in a depth picture, so no height and no
// footprint in the model or in an export changes.
import THREE from '../three-global.js';
import { dice } from './dice.js';
import { app } from '../app.js';
import { ringArea } from '../layout/clip.js';
import { groundOf, inside } from '../layout/edits.js';
import { bounds, inset } from '../layout/shape.js';
import { balconiesOf, frontKind, shopStyle, stretchOf, styleOf, wallsWith } from '../look/facade.js';
import { TOWN } from '../look/palette.js';
import { flatRoofs, panelsIn, planted, SOLAR } from '../look/roofs.js';
import { DEALT, roomOf, signOf, SIGNS } from '../look/stores.js';
import { mirrors, skin } from '../look/skins.js';
import { lamplit } from '../look/lamplit.js';
import { glow, night, NIGHT } from '../look/night.js';
import { GATE } from '../layout/gate.js';
import { garagesNow, gateNow } from './decks.js';
import { acc, ground, mesh, pushFace, pushFlat, pushPrism } from './geometry.js';
import { bushes } from './bushes.js';
import { textured } from './grain.js';
import { C, follow } from './materials.js';

const RAIL = 3.4, // ft, the railing of a balcony, and along a drop
  POST = 0.12, // half as wide as the posts of the one along a drop
  AWNING = { out: 3.8, drop: 1.7, edge: 0.7 },
  SHOPS = ['T5', 'mix', 'T4', 'commercial']; // the zones whose ground floors get signs and awnings. A floor that is set to shops has them in any zone

// ---- One picture with every sign and awning

const COLS = 4,
  CELL = [256, 64],
  ROWS = Math.ceil(SIGNS.length / COLS),
  STRIPES = 8, // awnings, in a row under the signs
  SIZE = [COLS * CELL[0], ROWS * CELL[1] + 128];
let sheet;
function atlas() {
  if (sheet) return sheet;
  const c = document.createElement('canvas');
  [c.width, c.height] = SIZE;
  const g = c.getContext('2d');
  SIGNS.forEach(([name], i) => {
    const [x, y] = [(i % COLS) * CELL[0], Math.floor(i / COLS) * CELL[1]];
    g.fillStyle = TOWN.signs[i % TOWN.signs.length];
    g.fillRect(x, y, ...CELL);
    g.strokeStyle = 'rgba(255,244,220,.55)';
    g.lineWidth = 3;
    g.strokeRect(x + 6, y + 6, CELL[0] - 12, CELL[1] - 12);
    g.fillStyle = '#fff4dc';
    g.font = `${i % 3 === 1 ? 'italic ' : ''}600 34px ${i % 2 ? 'Georgia, serif' : 'Inter, system-ui, sans-serif'}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(name, x + CELL[0] / 2, y + CELL[1] / 2 + 2, CELL[0] - 30);
  });
  for (let i = 0; i < STRIPES; i++) {
    const w = SIZE[0] / STRIPES,
      y = ROWS * CELL[1];
    g.fillStyle = TOWN.awnings[i % TOWN.awnings.length];
    g.fillRect(i * w, y, w, 128);
    // most have stripes and some are plain
    if (i % 4 !== 3) for (let k = 0; k < 4; k++) ((g.fillStyle = '#fbf4e6'), g.fillRect(i * w + ((k + 0.5) * w) / 4 - w / 16, y, w / 8, 128));
  }
  sheet = new THREE.CanvasTexture(c);
  sheet.anisotropy = 8;
  return sheet;
}
const signUv = (i) => {
  const [x, y] = [(i % COLS) * CELL[0], Math.floor(i / COLS) * CELL[1]];
  return [x / SIZE[0], 1 - (y + CELL[1]) / SIZE[1], (x + CELL[0]) / SIZE[0], 1 - y / SIZE[1]];
};
const awningUv = (i) => [(i + 0.01) / STRIPES, 0.002, (i + 0.99) / STRIPES, 126 / SIZE[1]];

let bars;
/** The bars of a railing, with the gaps between them clear. */
function railing() {
  if (bars) return bars;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 128, 6);
  g.fillRect(0, 56, 128, 5);
  for (let i = 0; i <= 16; i++) g.fillRect(i * 7.9, 0, 2.4, 64);
  bars = new THREE.CanvasTexture(c);
  bars.anisotropy = 8;
  return bars;
}

const own = new Map();
/** The materials of the usual view and of the Render look. */
function dressed(name) {
  const key = `${name} ${!!app.look}`;
  if (own.has(key)) {
    const m = own.get(key);
    // it may have been off the board while it got dark
    m.userData.follow?.(m, night.value);
    return m;
  }
  let m;
  if (app.look) {
    if (name === 'signs') {
      const map = atlas().clone();
      map.encoding = THREE.sRGBEncoding;
      map.needsUpdate = true;
      m = follow(Object.assign(new THREE.MeshStandardMaterial({ map, roughness: 0.75, emissiveMap: map }), { onBeforeCompile: lamplit }), (s) => s.emissive.setScalar(NIGHT.sign * glow.value));
    } else if (name === 'solar') {
      const map = solarCells().clone();
      map.encoding = THREE.sRGBEncoding;
      map.needsUpdate = true;
      m = mirrors(new THREE.MeshStandardMaterial({ map, roughness: 0.22, metalness: 0.15 }));
    } else if (name === 'rail') m = Object.assign(skin('rail', { side: THREE.DoubleSide }), { alphaMap: railing(), alphaTest: 0.4 });
    else m = skin(name === 'rail-post' ? 'rail' : name);
  } else {
    const color = (c) => new THREE.Color(c),
      lambert = (c, o) => follow(new THREE.MeshLambertMaterial(o), (l, n) => l.color.set(c).multiplyScalar(1 - 0.5 * n)),
      lit = color('#8a7650');
    m =
      name === 'signs'
        ? follow(new THREE.MeshLambertMaterial({ map: atlas(), emissiveMap: atlas() }), (l, n) => (l.color.setScalar(1 - 0.5 * n), l.emissive.copy(lit).multiplyScalar(n)))
        : name === 'solar'
          ? follow(new THREE.MeshLambertMaterial({ map: solarCells() }), (l, n) => l.color.setScalar(1.15 - 0.6 * n))
        : name === 'rail'
          ? lambert('#4a4f55', { alphaMap: railing(), alphaTest: 0.35, side: THREE.DoubleSide })
          : name === 'grass'
            ? textured(follow(new THREE.MeshLambertMaterial(), (l) => l.color.copy(C.grass)), 'grass')
            : name === 'rail-post' ? lambert('#4a4f55') : name === 'unit' ? textured(lambert('#a9adb0'), 'civic-unit') : lambert(TOWN.trim);
  }
  m.userData.keep = true;
  own.set(key, m);
  return m;
}

// ---- Where they go

const boxes = new WeakMap();
const boxOf = (poly) => {
  if (!boxes.has(poly)) boxes.set(poly, bounds([poly]));
  return boxes.get(poly);
};
const holds = (poly, [x, y]) => {
  const b = boxOf(poly);
  return x > b[0] && x < b[2] && y > b[1] && y < b[3] && inside(poly, [x, y]);
};
/** Whether a point is on a street or a sidewalk, and not on a lot. */
const onStreet = (p) => !app.board.blocks.some((b) => holds(b, p));

/** Collects what one building has: { balconies: [[x, y, z, angle, wide, deep]], quads: signs and awnings, units: machines, green: outlines, panels: [[x, y, height, the way it looks down]], bushes: as in bushes.js }. gate: where cars drive in, where no sign and no awning is. */
function plan(b, near, gate) {
  const out = { balconies: [], quads: [], units: [], green: [], panels: [], bushes: [] },
    up = b.up || 0,
    r = dice(b.id * 7 + 3),
    // out of the scene's axes again
    clear = ([x, z], y) => !near.some((m) => (m.up || 0) + m.H > y + 1 && groundOf(m).some((p) => holds(p, [x, -z])));
  for (const l of b.layers) {
    const style = shopStyle(styleOf(b, l)),
      every = balconiesOf(b, l),
      shops = frontKind(b, l) === 'shops' && (l.use === 'shops' || SHOPS.includes(b.zone));
    for (const poly of l.polys)
      poly.forEach((ring, h) => {
        if (!every && !shops) return;
        const s = ring.map(ground),
          turned = ringArea(s) > 0 === (h === 0) ? s : [...s].reverse();
        for (const w of wallsWith(turned, style)) {
          const [a, c] = [w.at(w.l / 2, 0), w.at(w.l / 2, -1)],
            n = [c[0] - a[0], c[1] - a[1]];
          if (every) {
            const first = Math.floor(((w.count % every) + every) / 2) % every;
            for (let i = first; i < w.count; i += every) {
              const at = w.at((i + 0.5) * w.ft, 0),
                deep = style.balcony.deep;
              // not at a corner, and not against the building next door
              if (w.ft < 6 || !clear([at[0] + n[0] * (deep + 1), at[1] + n[1] * (deep + 1)], up + l.y0)) continue;
              out.balconies.push([at[0], up + l.y0, at[1], Math.atan2(n[0], n[1]), Math.min(w.ft - 1.4, 11), deep]);
            }
          }
          if (shops && w.count > 1) {
            const { every: some, head } = style.shop,
              count = b.single ? 1 : Math.max(1, Math.round(w.count / some)),
              top = l.y1 - head,
              way = gate && stretchOf(w, gate.line.map(ground), GATE.jamb + 1);
            for (let k = 0; k < count; k++) {
              let [from, to] = [(k * w.l) / count, ((k + 1) * w.l) / count];
              if (way && way[0] < to && way[1] > from) {
                // the larger part that the opening leaves of a shop
                if (way[0] - from > to - way[1]) to = way[0];
                else from = way[1];
                if (to - from < 9) continue;
              }
              const mid = (from + to) / 2,
                at = w.at(mid, 0);
              if (!onStreet([at[0] + n[0] * 7, -(at[1] + n[1] * 7)])) continue;
              const sign = signOf(roomOf(b, h, w.sides[0], k), ((n) => (b.single ? b.id % DEALT : n))(Math.floor(r() * DEALT))),
                high = Math.min(b.single ? 2.5 : 1.9, head - (b.single ? 0.3 : 0.5)),
                wide = Math.min(high * 4, to - from - 2),
                y = l.y1 - 0.25;
              const quad = (p, q, y0, y1, d0, d1, uv, both) => {
                const [a0, a1, a2, a3] = [w.at(p, -d0), w.at(q, -d0), w.at(q, -d1), w.at(p, -d1)];
                out.quads.push({ at: [[a0[0], y0, a0[1]], [a1[0], y0, a1[1]], [a2[0], y1, a2[1]], [a3[0], y1, a3[1]]], uv, both });
              };
              quad(mid - wide / 2, mid + wide / 2, y - high, y, 0.3, 0.3, signUv(sign));
              // a small one that hangs over the sidewalk, for whoever walks along the wall
              if (to - from > 14) {
                const p = from + 1.2,
                  [i0, i1] = [w.at(p, -0.6), w.at(p, -3.8)];
                out.quads.push({ at: [[i0[0], top - 1.6, i0[1]], [i1[0], top - 1.6, i1[1]], [i1[0], top - 0.7, i1[1]], [i0[0], top - 0.7, i0[1]]], uv: signUv(sign), both: true });
              }
              if (b.single ? b.id % 2 && style.shop.seat : r() < 0.6 && style.shop.seat) {
                const uv = awningUv(b.single ? b.id % STRIPES : Math.floor(r() * STRIPES)),
                  parts = Math.max(1, Math.round((to - from - 3) / 8));
                for (let j = 0; j < parts; j++) {
                  const [p, q] = [from + 1.5 + ((to - from - 3) * j) / parts, from + 1.5 + ((to - from - 3) * (j + 1)) / parts];
                  quad(p, q, top + 0.1 - AWNING.drop, top + 0.1, AWNING.out, 0.05, uv, true);
                  quad(p, q, top + 0.1 - AWNING.drop - AWNING.edge, top + 0.1 - AWNING.drop, AWNING.out, AWNING.out, uv, true);
                }
              }
            }
          }
        }
      });
    // the roof: machines and a stair house, and now and then a garden where nobody picked what is there
    if (l.roof && !b.home && l.y1 > b.H - 0.5)
      for (const poly of l.polys) {
        const [x0, y0, x1, y1] = boxOf(poly);
        if ((x1 - x0) * (y1 - y0) < 1500) continue;
        const garden = r() < 0.16 && !b.roofing ? inset(poly, 7) : [];
        out.green.push(...garden.filter((g) => g !== poly).map((g) => [g, up + l.y1]));
        const all = Math.min(9, 2 + Math.floor(((x1 - x0) * (y1 - y0)) / 5000)),
          n = b.roofing === 'solar' ? Math.ceil(all / 2) : all; // they leave room for the panels
        for (let i = 0, had = 0; i < 40 && had < n; i++) {
          const big = had === 0,
            [w, d, t] = big ? [11, 15, 8.5] : [4 + 4 * r(), 4 + 3 * r(), 3 + 1.5 * r()],
            [x, y] = [x0 + 8 + r() * (x1 - x0 - 16), y0 + 8 + r() * (y1 - y0 - 16)],
            box = [[x - w / 2, y - d / 2], [x + w / 2, y - d / 2], [x + w / 2, y + d / 2], [x - w / 2, y + d / 2]];
          if (![...box, [x - w, y], [x + w, y], [x, y - d], [x, y + d]].every((p) => holds(poly, p)) || out.units.some((u) => Math.hypot(u.x - x, u.y - y) < 14)) continue;
          out.units.push({ x, y, box, y0: up + l.y1, y1: up + l.y1 + t });
          had++;
        }
      }
  }
  if (b.roofing === 'green' || b.roofing === 'solar')
    for (const { poly, y } of flatRoofs(b)) {
      const units = out.units.filter((u) => holds(poly, [u.x, u.y])).map((u) => u.box);
      if (b.roofing === 'solar') out.panels.push(...panelsIn(poly, units).map(([px, py, ...way]) => [px, py, up + y, ...way]));
      else
        for (const g of planted(poly)) {
          out.green.push([g, up + y]);
          const free = (q, size) => holds(g, q) && !units.some((u) => Math.abs(q[0] - (u[0][0] + u[2][0]) / 2) < (u[2][0] - u[0][0]) / 2 + size && Math.abs(q[1] - (u[0][1] + u[2][1]) / 2) < (u[2][1] - u[0][1]) / 2 + size),
            put = (q, size) => free(q, size) && out.bushes.push([...q, up + y + 0.3, size, size * (1.2 + 0.5 * r())]),
            [x0, y0, x1, y1] = bounds([g]);
          // beds of plants here and there, and a loose row of them along the edge
          for (let i = Math.min(26, Math.ceil(((x1 - x0) * (y1 - y0)) / 800)); i > 0; i--) {
            const [x, z, n] = [x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), 4 + Math.floor(5 * r())];
            for (let k = 0; k < n; k++) put([x + (r() - 0.5) * 15, z + (r() - 0.5) * 9], 1.4 + 1.6 * r());
          }
          g[0].forEach(([px, py], i) => {
            const [qx, qy] = g[0][(i + 1) % g[0].length],
              l = Math.hypot(qx - px, qy - py);
            for (let s = 3 * r(); s < l && out.bushes.length < 400; s += 3.4 + 5 * r() ** 2) {
              const at = (way) => [px + ((qx - px) * s - (qy - py) * way) / l, py + ((qy - py) * s + (qx - px) * way) / l];
              put(holds(g, at(1.9)) ? at(1.9) : at(-1.9), 1.2 + 1.1 * r());
            }
          });
        }
    }
  return out;
}

const known = new WeakMap(); // by the floors of a building. A change to one leaves the others as they are
/** Every mass that something on a building can be in the way of. */
export const everything = () => [...app.P.filter((b) => b.into === undefined && !b.cell), ...garagesNow().filter((g) => !g.drawn)];
/** What one building has, worked out once. near: every mass on the board, with how far it reaches. */
function planOf(b, near) {
  const box = bounds(b.layers.flatMap((l) => l.polys)),
    by = near.filter(([m, c]) => m.id !== b.id && c[0] < box[2] + 8 && c[2] > box[0] - 8 && c[1] < box[3] + 8 && c[3] > box[1] - 8).map(([m]) => m),
    gate = b.drive ? gateNow(b) : null,
    key = `${gate ? gate.line : ''} ${b.style} ${b.single} ${b.zone} ${b.up || 0} ${b.at || ''} ${b.roofing} ${by.map((m) => `${m.id}:${m.H}:${m.at || ''}`)}`,
    k = known.get(b.layers);
  if (k && k.key === key && !k.by.some((x, i) => x !== by[i].layers)) return k.plan;
  const made = plan(b, by, gate);
  known.set(b.layers, { key, by: by.map((m) => m.layers), plan: made });
  return made;
}
const reaches = (all) => all.map((m) => [m, bounds(groundOf(m))]);
/** What is on the roof of a building now, as one of ROOFS. One that nobody picked anything for can have a garden. */
export const roofNow = (b) => b.roofing ?? (planOf(b, reaches(everything())).green.length ? 'green' : 'plain');

let shapes;
/** A balcony 1 ft wide and 1 ft deep: the slab, and the railing around three sides. */
function balcony() {
  if (shapes) return shapes;
  const slab = new THREE.BoxGeometry(1, 0.55, 1).translate(0, -0.1, 0.5),
    p = [],
    n = [],
    uv = [],
    ix = [],
    side = (a, b, N) => {
      const k = p.length / 3;
      p.push(a[0], 0.15, a[1], b[0], 0.15, b[1], b[0], RAIL, b[1], a[0], RAIL, a[1]);
      for (let i = 0; i < 4; i++) n.push(...N);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
  side([-0.49, 0.97], [0.49, 0.97], [0, 0, 1]);
  side([-0.49, 0], [-0.49, 0.97], [-1, 0, 0]);
  side([0.49, 0.97], [0.49, 0], [1, 0, 0]);
  const rail = new THREE.BufferGeometry();
  rail.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  rail.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  rail.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  rail.setIndex(ix);
  shapes = { slab, rail, shade: Object.assign(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaMap: railing(), alphaTest: 0.4, side: THREE.DoubleSide }), { userData: { keep: true } }) };
  return shapes;
}

/** One solar panel, as in SOLAR: its low edge is at z above 0, and it stands on two legs at the back. Cells only show on its top. */
function panel() {
  const { wide, long, tilt, low, gap } = SOLAR,
    a = (tilt * Math.PI) / 180,
    rise = Math.sin(a) * long,
    flat = new THREE.BoxGeometry(wide - gap, 0.14, long).toNonIndexed(),
    uv = flat.attributes.uv,
    parts = [flat];
  // the third side of a box is its top
  for (let i = 0; i < uv.count; i++) if (i < 12 || i > 17) uv.setXY(i, 0.004, 0.002);
  flat.rotateX(a).translate(0, low + rise / 2, 0);
  for (const s of [-1, 1]) {
    const leg = new THREE.BoxGeometry(0.12, low + rise, 0.12).toNonIndexed(),
      at = leg.attributes.uv;
    for (let i = 0; i < at.count; i++) at.setXY(i, 0.004, 0.002);
    parts.push(leg.translate(s * (wide / 2 - 0.4), (low + rise) / 2, -Math.cos(a) * (long / 2) + 0.3));
  }
  const g = new THREE.BufferGeometry();
  for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(parts.flatMap((p) => [...p.attributes[k].array]), n));
  return g;
}
let cells;
/** The dark cells of a solar panel with thin lines between them, in a light frame. */
function solarCells() {
  if (cells) return cells;
  const c = document.createElement('canvas'),
    [w, h] = [(c.width = 128), (c.height = 256)],
    g = c.getContext('2d');
  g.fillStyle = '#aeb6bd';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#17243d';
  g.fillRect(5, 5, w - 10, h - 10);
  g.fillStyle = '#3c5578';
  for (let i = 1; i < 6; i++) g.fillRect(5 + ((w - 10) * i) / 6 - 0.7, 5, 1.4, h - 10);
  for (let i = 1; i < 12; i++) g.fillRect(5, 5 + ((h - 10) * i) / 12 - 0.7, w - 10, 1.4);
  cells = new THREE.CanvasTexture(c);
  cells.anisotropy = 8;
  return cells;
}

/** Railings along some lines on the ground, as [[x, y, z], …], with a post at each point. */
export function fence(lines) {
  const bars = acc(),
    posts = acc();
  for (const line of lines) {
    line.forEach(([x, y, z], i) => {
      pushPrism(posts, [[[x - POST, y - POST], [x + POST, y - POST], [x + POST, y + POST], [x - POST, y + POST]].map(ground)], z, z + RAIL + 0.1);
      if (!i) return;
      const [a, b, c] = line[i - 1];
      pushFace(bars, [[a, b, c + 0.15], [x, y, z + 0.15], [x, y, z + RAIL], [a, b, c + RAIL]]);
    });
  }
  // one picture of the bars for each piece. A face is two triangles, with the corners one after another
  const t = bars.uv.length / 8,
    m = mesh({ ...bars, uv: Array.from({ length: t }, () => [0, 0, 1, 0, 1, 1, 0, 1]).flat() }, dressed('rail'), { cast: !!app.look }),
    G = new THREE.Group();
  m.customDepthMaterial = balcony().shade;
  G.add(m, mesh(posts, dressed('rail-post'), { cast: !!app.look }));
  G.traverse((o) => (o.userData.rim = true));
  return G;
}

/** Everything on some buildings, as one group in the design's axes. all: every mass on the board, so a balcony keeps clear of a neighbor. */
export function props(list, all) {
  const G = new THREE.Group(),
    near = reaches(all),
    plans = list.filter((b) => !b.deck && !b.lot).map((b) => planOf(b, near));
  const balconies = plans.flatMap((p) => p.balconies);
  if (balconies.length) {
    const { slab, rail, shade } = balcony(),
      o = new THREE.Object3D(),
      meshes = [[slab, 'stone'], [rail, 'rail']].map(([g, name]) => new THREE.InstancedMesh(g.clone(), dressed(name), balconies.length));
    o.rotation.order = 'YXZ';
    balconies.forEach(([x, y, z, a, w, d], i) => {
      o.position.set(x, y, z);
      o.rotation.y = a;
      o.scale.set(w, 1, d);
      o.updateMatrix();
      for (const m of meshes) m.setMatrixAt(i, o.matrix);
    });
    // from above the shade of a railing is too fine to see
    for (const m of meshes) ((m.castShadow = m === meshes[0] || !!app.look), (m.receiveShadow = true), G.add(m));
    meshes[1].customDepthMaterial = shade;
  }
  const quads = plans.flatMap((p) => p.quads);
  if (quads.length) {
    const p = [],
      n = [],
      uv = [],
      ix = [],
      [u, v, w] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const add = (at, [u0, v0, u1, v1]) => {
      const k = p.length / 3;
      u.set(...at[1]).sub(w.set(...at[0]));
      v.set(...at[3]).sub(w);
      u.cross(v).normalize();
      for (const c of at) (p.push(...c), n.push(u.x, u.y, u.z));
      uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
      ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    // outlines run the other way round in the scene, so a face that looks out of a wall starts at its far end
    for (const { at: [a, b, c, d], uv: t, both } of quads) {
      add([b, a, d, c], t);
      // words read the right way on the other side too, and an awning shows from under it
      if (both) add([a, b, c, d], t);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(ix);
    const m = new THREE.Mesh(g, dressed('signs'));
    m.castShadow = m.receiveShadow = true;
    G.add(m);
  }
  const units = acc(),
    green = acc();
  for (const p of plans) {
    for (const { box, y0, y1 } of p.units) pushPrism(units, [box.map(ground)], y0, y1);
    for (const [g, y] of p.green) pushFlat(green, g.map((r) => r.map(ground)), y + 0.35, -1);
  }
  if (units.ix.length) G.add(mesh(units, dressed('unit'), { cast: true }));
  if (green.ix.length) G.add(mesh(green, dressed('grass')));
  const grown = plans.flatMap((p) => p.bushes),
    solar = plans.flatMap((p) => p.panels);
  if (grown.length) G.add(bushes(grown));
  if (solar.length) {
    const m = new THREE.InstancedMesh(panel(), dressed('solar'), solar.length),
      o = new THREE.Object3D();
    solar.forEach(([x, y, h, dx, dy], i) => {
      o.position.set(x, h, -y);
      o.rotation.set(0, Math.atan2(dx, -dy), 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.castShadow = m.receiveShadow = true;
    G.add(m);
  }
  G.traverse((o) => (o.userData.rim = true));
  return G;
}

// What makes a block look lived in: balconies, awnings, shop signs and what stands on a roof. All of it is a look. It is only
// drawn on real or painted fronts, never on plain massing, in a line drawing or in a depth picture, so no height and no
// footprint in the model or in an export changes.
import THREE from '../three-global.js';
import { dice } from './dice.js';
import { app } from '../app.js';
import { ringArea } from '../layout/clip.js';
import { groundOf, inside } from '../layout/edits.js';
import { bounds, inset } from '../layout/shape.js';
import { balconiesOf, frontKind, shopStyle, styleOf, wallsWith } from '../look/facade.js';
import { TOWN } from '../look/palette.js';
import { skin } from '../look/skins.js';
import { lamplit } from '../look/lamplit.js';
import { glow, night, NIGHT } from '../look/night.js';
import { acc, ground, mesh, pushFace, pushFlat, pushPrism } from './geometry.js';
import { textured } from './grain.js';
import { C, follow } from './materials.js';

const RAIL = 3.4, // ft, the railing of a balcony, and along a drop
  POST = 0.12, // half as wide as the posts of the one along a drop
  AWNING = { out: 3.8, drop: 1.7, edge: 0.7 },
  SHOPS = ['T5', 'mix', 'T4', 'commercial']; // the zones whose ground floors get signs and awnings. A floor that is set to shops has them in any zone
/** What the shops sell. Made up and plain, no real names. */
const SELLS = ['Bakery', 'Coffee', 'Books', 'Flowers', 'Pizza', 'Deli', 'Barber', 'Toys', 'Pharmacy', 'Shoes', 'Yoga', 'Records', 'Tacos', 'Ice cream', 'Hardware', 'Gallery', 'Noodles', 'Bikes', 'Dentist', 'Tailor', 'Plants', 'Cheese', 'Bagels', 'Market', 'Optician', 'Pets', 'Tea room', 'Laundry', 'Fish', 'Art supply', 'Diner', 'Candy']; // prettier-ignore

// ---- One picture with every sign and awning

const COLS = 4,
  CELL = [256, 64],
  ROWS = Math.ceil(SELLS.length / COLS),
  STRIPES = 8, // awnings, in a row under the signs
  SIZE = [COLS * CELL[0], ROWS * CELL[1] + 128];
let sheet;
function atlas() {
  if (sheet) return sheet;
  const c = document.createElement('canvas');
  [c.width, c.height] = SIZE;
  const g = c.getContext('2d');
  SELLS.forEach((name, i) => {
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
    } else if (name === 'rail') m = Object.assign(skin('rail', { side: THREE.DoubleSide }), { alphaMap: railing(), alphaTest: 0.4 });
    else m = skin(name === 'rail-post' ? 'rail' : name);
  } else {
    const color = (c) => new THREE.Color(c),
      lambert = (c, o) => follow(new THREE.MeshLambertMaterial(o), (l, n) => l.color.set(c).multiplyScalar(1 - 0.5 * n)),
      lit = color('#8a7650');
    m =
      name === 'signs'
        ? follow(new THREE.MeshLambertMaterial({ map: atlas(), emissiveMap: atlas() }), (l, n) => (l.color.setScalar(1 - 0.5 * n), l.emissive.copy(lit).multiplyScalar(n)))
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

/** Collects what one building has: { balconies: [[x, y, z, angle, wide, deep]], signs: quads, units: boxes, green: outlines }. */
function plan(b, near) {
  const out = { balconies: [], quads: [], units: [], green: [] },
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
              count = Math.max(1, Math.round(w.count / some)),
              top = l.y1 - head;
            for (let k = 0; k < count; k++) {
              const from = (k * w.l) / count,
                to = ((k + 1) * w.l) / count,
                mid = (from + to) / 2,
                at = w.at(mid, 0);
              if (!onStreet([at[0] + n[0] * 7, -(at[1] + n[1] * 7)])) continue;
              const sign = Math.floor(r() * SELLS.length),
                high = Math.min(1.9, head - 0.5),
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
              if (r() < 0.6 && style.shop.seat) {
                const uv = awningUv(Math.floor(r() * STRIPES)),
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
    // the roof: machines and a stair house, and now and then a garden
    if (l.roof && l.y1 > b.H - 0.5)
      for (const poly of l.polys) {
        const [x0, y0, x1, y1] = boxOf(poly);
        if ((x1 - x0) * (y1 - y0) < 1500) continue;
        const garden = r() < 0.16 ? inset(poly, 7) : [];
        out.green.push(...garden.filter((g) => g !== poly).map((g) => [g, up + l.y1]));
        const n = Math.min(9, 2 + Math.floor(((x1 - x0) * (y1 - y0)) / 5000));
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
  return out;
}

const known = new WeakMap(); // by the floors of a building. A change to one leaves the others as they are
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
    near = all.map((m) => [m, bounds(groundOf(m))]),
    plans = [];
  for (const b of list) {
    if (b.deck || b.lot) continue;
    const box = bounds(b.layers.flatMap((l) => l.polys)),
      by = near.filter(([m, c]) => m.id !== b.id && c[0] < box[2] + 8 && c[2] > box[0] - 8 && c[1] < box[3] + 8 && c[3] > box[1] - 8).map(([m]) => m),
      key = `${b.style} ${b.zone} ${b.up || 0} ${b.at || ''} ${by.map((m) => `${m.id}:${m.H}:${m.at || ''}`)}`;
    let k = known.get(b.layers);
    if (!k || k.key !== key || k.by.some((x, i) => x !== by[i].layers)) known.set(b.layers, (k = { key, by: by.map((m) => m.layers), plan: plan(b, by) }));
    plans.push(k.plan);
  }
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
  G.traverse((o) => (o.userData.rim = true));
  return G;
}

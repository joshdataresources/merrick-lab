/* Pure: every input is passed in. cfg is the board settings (app.S or a draft of it). */
import { floorsFor, sumH } from './floors.js';
import { clamp } from '../util.js';

/**
 * The setback slope, ft up per ft back: twice the street wall multiple. The line runs from the street's
 * centerline at the ground through the top of the wall, a multiple of the street width high, half the
 * width away.
 */
export const slopeOf = (cfg, r, wide) => 2 * (wide ? cfg.mW : cfg.mN)[r];

/** The street wall a building may build: swA the allowed height, mw the ring's minimum wall, m the multiple. */
export function wallOf(cfg, b) {
  const r = b.r,
    m = b.wide ? cfg.mW[r] : cfg.mN[r];
  return {
    m,
    swA: cfg.swMode === 'fixed' ? (b.wide ? cfg.swFW : cfg.swFN)[r] : clamp(b.W, 60, 100) * m,
    mw: cfg.minWallR[r],
  };
}

/**
 * One street wall for a row: the new buildings on one frontage build their walls to one height.
 * fr is the row's share of the allowed wall. The height is that share of the lowest allowed wall in the
 * row, at least the highest minimum wall, never above the lowest allowed wall. Each building builds the
 * floors that fit under it, and a building shorter than the wall rises to meet it while its height limit
 * allows. Buildings with the same floors match exactly. A different floor stack (a manufacturing floor,
 * or a row across two rings) can sit up to one floor under the wall, never above it.
 */
export function alignRow(cfg, bs, fr) {
  if (!bs.length) return;
  const ws = bs.map((b) => wallOf(cfg, b)),
    hi = Math.min(...ws.map((w) => w.swA)),
    lo = Math.max(...ws.map((w) => Math.min(w.mw, w.swA))),
    h = Math.min(hi, Math.max(lo, fr * hi));
  for (const b of bs) {
    b.swRow = h;
    massing(cfg, b);
  }
}

export function massing(cfg, b) {
  const r = b.r,
    { m, swA, mw } = wallOf(cfg, b),
    Ld = cfg.lotD,
    w = b.u1 - b.u0,
    area = w * Ld;
  const cap = (b.wide ? cfg.capW : cfg.capN)[r],
    slope = Math.max(0.1, slopeOf(cfg, r, b.wide)),
    stp = cfg.stepMinR[r];
  const small = cfg.minAreaUp > 0 && area < cfg.minAreaUp,
    pts = b.pts && !small,
    cu = (b.endA || b.endB) && !small ? cfg.cornerUp : 0,
    lim = small ? Math.min(swA, cap) : cap + (pts ? cfg.pts * 10 : 0) + cu;
  const fF = (n) => floorsFor(cfg, b.type, r, n, b.wide),
    tgt = Math.min(lim, Math.max(Math.min(mw, lim), lim * b.frac) + cu),
    // swRow: the row's shared street wall, set by alignRow
    row = b.swRow != null,
    swT = row ? b.swRow : Math.max(Math.min(mw, swA), swA * (b.swFrac || 1));
  let n = 0;
  while (n < 300 && sumH(fF(n + 1)) <= tgt + 0.01) n++;
  while (n < 300 && sumH(fF(n)) < mw - 0.01 && sumH(fF(n + 1)) <= lim + 0.01) n++;
  // in a row with one street wall, every building rises at least to the wall
  if (row) while (n < 300 && sumH(fF(n + 1)) <= Math.min(swT, lim) + 0.01) n++;
  const cRear = cfg.cornerRear === 'none' && (b.endA || b.endB),
    rear = cRear ? 0 : Math.min(cfg.rearR[r], Ld - 15);
  // Floors above the cap (points, corner extra) and the setback slope:
  // 'ignore' they stack on the floors below at the same setback, through the slope.
  // 'single' the whole mass above the street wall sets back far enough that the top meets the slope.
  // 'layered' the mass below the cap keeps its setback, the floors above it step back again to meet
  // the slope, at least the smallest setback further.
  const pm = cfg.ptsSetback === 'single' || cfg.ptsSetback === 'layered' ? cfg.ptsSetback : 'ignore';
  let fl,
    np,
    H,
    d,
    d2,
    cut = false;
  for (;;) {
    fl = fF(n);
    let y = 0;
    np = 0;
    for (const f of fl) {
      if (y + f[0] <= swT + 0.01) {
        y += f[0];
        np++;
      } else break;
    }
    if (!np && n) np = 1;
    H = sumH(fl);
    const base = cfg.slopeFrom === 'built' ? sumH(fl.slice(0, np)) : swA,
      over = n > np && H > cap + 0.01;
    d = n > np ? Math.max(((pm === 'single' && over ? H : Math.min(H, cap)) - base) / slope, stp) : 0;
    d2 = pm === 'layered' && over ? Math.max((H - base) / slope, d + stp) : d;
    if (n > np && (Ld - rear - d2 < 15 || w - (b.endA ? d2 : 0) - (b.endB ? d2 : 0) < 15)) {
      n--;
      cut = true;
      continue;
    }
    break;
  }
  const nBase = fl.filter((f) => f[1] !== 'res').length,
    // floors from the ground that fill the whole lot: the number set for the ring, at most the commercial floors, at least 1
    full = Math.min(Math.max(1, Math.round(+cfg.rearFromR[r]) || 1), Math.max(1, nBase));
  const bx = [];
  let y = 0;
  fl.forEach((f, j) => {
    const up = j >= np,
      top = y + f[0],
      kind = top > cap + 0.01 ? 'pts' : f[1],
      dd = up ? (kind === 'pts' ? d2 : d) : 0;
    const v0 = dd,
      v1 = !up && j < full ? Ld : Ld - rear,
      a0 = b.u0 + (up && b.endA ? dd : 0),
      a1 = b.u1 - (up && b.endB ? dd : 0),
      l = bx[bx.length - 1];
    if (l && l.kind === kind && l.v0 === v0 && l.v1 === v1 && l.a0 === a0 && l.a1 === a1 && l.fh === f[0]) l.y1 = top;
    else
      bx.push({
        a0,
        a1,
        v0,
        v1,
        y0: y,
        y1: top,
        kind,
        fh: f[0],
      });
    y = top;
  });
  let tH = 0;
  const towerOK = b.tower && !small && area >= cfg.towerArea;
  if (towerOK) {
    const ta = (cfg.towerPct / 100) * area,
      A0 = b.u0 + (n > np && b.endA ? d2 : 0),
      A1 = b.u1 - (n > np && b.endB ? d2 : 0),
      V0 = n > np ? d2 : 0,
      V1 = Ld - rear;
    const tw = Math.min(A1 - A0, Math.sqrt(ta)),
      td = Math.min(V1 - V0, ta / Math.max(tw, 1));
    if (tw >= 15 && td >= 15 && cfg.towerFl > 0) {
      const cu = (A0 + A1) / 2,
        cv = (V0 + V1) / 2;
      tH = cfg.towerFl * cfg.resH;
      bx.push({
        a0: cu - tw / 2,
        a1: cu + tw / 2,
        v0: cv - td / 2,
        v1: cv + td / 2,
        y0: H,
        y1: H + tH,
        kind: 'tower',
        fh: cfg.resH,
      });
    }
  }
  let gfa = 0;
  for (const q of bx) gfa += (q.a1 - q.a0) * (q.v1 - q.v0) * Math.round((q.y1 - q.y0) / q.fh);
  const cnt = (k) => fl.filter((f) => f[1] === k).length,
    bays = Math.max(1, Math.floor(w / cfg.bayW + 1e-6)),
    gCom = fl[0] && fl[0][1] === 'com';
  Object.assign(b, {
    m,
    swA,
    swT,
    cap,
    slope,
    lim,
    area,
    small,
    ptsUsed: pts,
    towerBlocked: b.tower && !towerOK,
    fl,
    nf: n,
    np,
    H,
    Hall: H + tH,
    tH,
    d,
    // setback of the floors above the cap: d unless the points setback is layered
    d2,
    rear,
    full,
    swBuilt: sumH(fl.slice(0, np)),
    gfa,
    boxes: bx,
    nCom: cnt('com'),
    nOff: cnt('off'),
    nRes: cnt('res'),
    nMfg: cnt('mfg'),
    nPts: fl.reduce((a, f, j) => a + (sumH(fl.slice(0, j + 1)) > cap + 0.01 ? 1 : 0), 0),
    cut,
    bays,
    storefronts: gCom ? bays : 0,
    upperCom: Math.max(0, cnt('com') - (gCom ? 1 : 0)) * bays,
  });
}

/* ---------- selection ---------- */

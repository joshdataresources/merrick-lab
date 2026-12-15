/* Pure: every input is passed in. cfg is the board settings (app.S or a draft of it). */

export function floorsFor(cfg, type, r, n, wide) {
  const out = [];
  let nb = 0,
    bh = cfg.comH,
    bk = 'com';
  if (type === 'office') {
    nb = n;
    bk = 'off';
  } else if (type === 'mfg') {
    nb = Math.min(n, cfg.mfgFl);
    bh = cfg.mfgH;
    bk = 'mfg';
  } else if (type === 'mixed' && !(cfg.comWhere === 'wide' && !wide))
    nb = Math.min(n, cfg.comMode === 'pct' ? Math.round((cfg.comPct[r] / 100) * n) : cfg.comFl[r]);
  for (let j = 0; j < n; j++) out.push(j < nb ? [bh, bk] : [cfg.resH, 'res']);
  return out;
}

export const sumH = (fl) => fl.reduce((a, f) => a + f[0], 0);

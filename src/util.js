export const $ = (id) => document.getElementById(id);

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const fmt = (n) => Math.round(n).toLocaleString('en-US');

export const copy = (o) => JSON.parse(JSON.stringify(o));

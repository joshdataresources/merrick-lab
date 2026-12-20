/**
 * Pure: the way a flat face points, as [x, y, z] with length 1, or zeros when the face has no size. It goes by the whole
 * outline, because the first three corners of a cut face can lie in one line.
 */
export function facing(pts) {
  const n = [0, 0, 0],
    o = pts[0];
  for (let k = 1; k < pts.length - 1; k++) {
    const [a, b] = [pts[k], pts[k + 1]].map((p) => p.map((v, i) => v - o[i]));
    n[0] += a[1] * b[2] - a[2] * b[1];
    n[1] += a[2] * b[0] - a[0] * b[2];
    n[2] += a[0] * b[1] - a[1] * b[0];
  }
  const l = Math.hypot(...n);
  return l > 1e-9 ? n.map((v) => v / l) : [0, 0, 0];
}

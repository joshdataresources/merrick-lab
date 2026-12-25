/* Pure: where one starts on the street. In ft, in the design's own axes. */

const BAR = [3, 10.7], // ft: one painted bar of a crosswalk in the design
  GROW = 2, // ft around a bar, so what is between two of them counts too
  SEE = 120; // ft to look for a sidewalk

/** Whether a point is on a painted crosswalk. white: the white paint of the design, as outlines [x, y, …] in tenths. */
export function crosswalks(white) {
  const bars = white.flatMap((p) => {
    const r = p[0];
    if (r.length !== 8) return [];
    const at = (k) => [r[(2 * k) % 8] / 10, r[(2 * k + 1) % 8] / 10],
      [a, b, c] = [at(0), at(1), at(2)],
      len = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]),
      [u, v] = [len(a, b), len(b, c)];
    if (Math.abs(Math.min(u, v) - BAR[0]) > 0.3 || Math.abs(Math.max(u, v) - BAR[1]) > 0.5) return [];
    return [{ mid: [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], way: [(b[0] - a[0]) / u, (b[1] - a[1]) / u], u: u / 2 + GROW, v: v / 2 + GROW }];
  });
  return ([x, y]) =>
    bars.some(({ mid, way, u, v }) => {
      const [dx, dy] = [x - mid[0], y - mid[1]];
      return Math.abs(dx * way[0] + dy * way[1]) <= u && Math.abs(dx * way[1] - dy * way[0]) <= v;
    });
}

/** The nearest place off the road to a point: a sidewalk or a crosswalk. good(p): whether a point is on one. */
export function offRoad(at, good) {
  if (good(at)) return at;
  for (let d = 1; d <= SEE; d++)
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * 2 * Math.PI,
        to = (far) => [at[0] + Math.cos(a) * far, at[1] + Math.sin(a) * far];
      // a step or two in from the curb, where there is room for it
      if (good(to(d))) return [2.5, 1].map((k) => to(d + k)).find(good) || to(d);
    }
  return at;
}

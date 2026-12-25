// What is in the openings of a parking floor that looks like its building, where the floors over it have glass: a grille, a
// fine screen, louvers or frosted panes. Painted by the graphics card, for the Render look and the usual view alike.
export const FILL = { grille: 0, screen: 1, louvers: 2, glass: 3 };

export const SCREENS = `
uniform vec4 uPark; // which one, ft from one bar to the next, how wide one is, and the top of the solid base
uniform vec3 uBars;
uniform vec3 uDark; // what is behind them
// how much of a pixel is on a bar. From far away it is their share
float bars(float x, float soft) {
  float d = abs(fract(x / uPark.y + 0.5) - 0.5) * uPark.y;
  return mix(clamp((uPark.z * 0.5 - d) / soft + 0.5, 0.0, 1.0), uPark.z / uPark.y, smoothstep(0.3, 0.7, soft / uPark.y));
}
/** p: ft from the middle of the opening, and up from the edge of the solid base. */
vec3 filling(vec2 p, vec2 soft) {
  float far = smoothstep(0.3, 0.7, soft.y / uPark.y), t = fract(p.y / uPark.y);
  if (uPark.x < 1.5) return mix(uDark, uBars, 1.0 - (1.0 - bars(p.x, soft.x)) * (1.0 - bars(p.y, soft.y)));
  // each blade is light at its outer edge, which is low, and in the shade of the next one further up
  if (uPark.x < 2.5) return uBars * mix(1.12 - 0.95 * smoothstep(0.1, 1.0, t), 0.62, far);
  // a pane, and over it a part of the one that stands further in
  float in_ = clamp((t - uPark.z / uPark.y) * uPark.y / soft.y + 0.5, 0.0, 1.0);
  return uBars * mix(mix(1.0, 0.62 - 0.3 * t, in_), 0.8, far);
}`;

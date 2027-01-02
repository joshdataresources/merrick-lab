// The patterns of glass fronts: how the bars between the panes run. Painted by the graphics card on a plain wall, for the
// Render look and the usual view alike, so no height and no footprint moves. bands is the plain one, with a strip at each floor.
export const PATTERNS = ['bands', 'grid', 'fins', 'diagonal', 'mosaic'];

/** Needs within() and soft. panes() gives x: how much of a pixel is bar, y: how much is a closed panel, z: which color that has, w: a number for each pane. */
export const PANES = `
uniform float uPanes;
// how much of a pixel is on a strip, from 0 to wide, that comes back every so many ft. Right from far away too
float stripIn(float x, float every, float wide) { return floor(x / every) * wide + min(mod(x, every), wide); }
float strips(float x, float every, float wide, float soft) { return clamp((stripIn(x + soft * 0.5, every, wide) - stripIn(x - soft * 0.5, every, wide)) / soft, 0.0, 1.0); }
float pick(vec2 p) { p = fract(mod(p, 289.0) * vec2(127.1, 311.7)); p += dot(p, p + 34.19); return fract(p.x * p.y); }
/** at: ft from the middle of a bay, and up from its floor. size: of a bay and its floor. n: which bay. base: how high its floor is. */
vec4 panes(vec2 at, vec2 size, float n, float base, vec2 soft) {
  vec4 r = vec4(0.0);
  float x = at.x + size.x * 0.5, far = smoothstep(0.25, 0.8, soft.x / size.x);
  if (uPanes < 0.5) return r;
  if (uPanes < 1.5) {
    // squares, three in each bay
    float s = size.x / 3.0, h = size.y / floor(size.y / s + 0.5);
    r.x = 1.0 - (1.0 - strips(x + 0.17, s, 0.34, soft.x)) * (1.0 - strips(at.y + 0.17, h, 0.34, soft.y));
    r.w = pick(vec2(n * 3.0 + floor(x / s), floor((base + at.y) / h)));
  } else if (uPanes < 2.5) {
    // slim fins from the ground to the roof
    r.x = strips(x + 0.24, size.x / 5.0, 0.48, soft.x);
    r.w = pick(vec2(n, floor(base)));
  } else if (uPanes < 3.5) {
    // big diamonds, one bay wide and two floors high, with thin bars at the floors
    float h = size.y, row = mod(floor(base / h + 0.5), 2.0), y = at.y + row * h;
    float off = abs(abs(at.x) - abs(y - h) * size.x / (2.0 * h)) * 2.0 * h / length(vec2(2.0 * h, size.x));
    float s = max(soft.x, soft.y), big = mix(clamp((0.48 - off) / s + 0.5, 0.0, 1.0), 0.19, far);
    r.x = max(big, 0.75 * strips(at.y + 0.12, h, 0.24, soft.y));
    r.w = pick(vec2(n * 2.0 + step(0.0, at.x), floor(base)));
  } else {
    // panes of three widths that move on every half floor, and some of them closed in a color
    float h = size.y * 0.5, row = floor(at.y / h) + floor(base / h + 0.5), t = mod(x + row * size.x * 0.37, size.x) / size.x;
    float part = t < 0.28 ? 0.0 : t < 0.55 ? 1.0 : 2.0, a = part < 0.5 ? 0.0 : part < 1.5 ? 0.28 : 0.55, b = part < 0.5 ? 0.28 : part < 1.5 ? 0.55 : 1.0;
    float cell = floor(n + (x + row * size.x * 0.37) / size.x - t + 0.5), d = min(t - a, b - t) * size.x;
    r.w = pick(vec2(cell * 3.0 + part, row));
    r.x = 1.0 - (1.0 - mix(clamp((0.11 - d) / soft.x + 0.5, 0.0, 1.0), 0.06, far)) * (1.0 - strips(at.y + 0.11, h, 0.22, soft.y));
    r.y = mix(step(0.66, r.w), 0.34, far) * (1.0 - r.x);
    r.z = mix(floor(fract(r.w * 29.0) * 3.0), 1.0, step(0.5, far));
  }
  return r;
}`;

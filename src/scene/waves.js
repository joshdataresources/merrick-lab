// The soft blue waves behind the board, as a color for each place of the picture. background.js draws them, and the suburb past
// the edge of the board fades into them.
import THREE from '../three-global.js';

/** The time in seconds, wide against high, the two blues, and the picture in pixels. */
export const waves = {
  uWaveT: { value: 0 },
  uWaveWide: { value: 1 },
  uWaveA: { value: new THREE.Color() },
  uWaveB: { value: new THREE.Color() },
  uPicture: { value: new THREE.Vector2(1, 1) },
};
/** waveAt(v): the color at v, 0 to 1 across and up. Layered sine waves blend the two blues. */
export const WAVES = `
uniform float uWaveT, uWaveWide;
uniform vec3 uWaveA, uWaveB;
uniform vec2 uPicture;
vec3 waveAt(vec2 v) {
  vec2 p = vec2(v.x * uWaveWide, v.y);
  float s = uWaveT * 0.06;
  float w = sin(p.x * 2.2 + s + 1.3 * sin(p.y * 2.7 - s * 0.8))
          + 0.7 * sin(p.y * 3.4 - s * 1.1 + 1.6 * sin(p.x * 1.6 + s * 0.6))
          + 0.4 * sin((p.x + p.y) * 4.1 + s * 1.4);
  return mix(uWaveA, uWaveB, smoothstep(-1.8, 1.8, w));
}`;

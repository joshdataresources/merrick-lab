// How the suburb past the edge of the board fades, for the shaders of both looks. Where that is and how much, is in layout/suburb.js.
import THREE from '../three-global.js';
import { FADE } from '../layout/suburb.js';

/** uEdge: the board as [x0, y0, x1, y1] in its own axes. uAxes: how these are turned and where they start in the scene. uFade: see FADE. */
export const edge = {
  uEdge: { value: new THREE.Vector4(-1e6, -1e6, 1e6, 1e6) },
  uAxes: { value: new THREE.Vector4(1, 0, 0, 0) },
  uFade: { value: new THREE.Vector3(1, 0, 1) },
};
export function setEdge([x0, y0, x1, y1], { a, x, y }) {
  edge.uEdge.value.set(x0, y0, x1, y1);
  edge.uAxes.value.set(Math.cos(a), Math.sin(a), x, -y);
}
/** view: 'map', 'above' or 'street', or nothing for the real streets of today, which are larger than the board and do not fade. */
export function fadeFor(view) {
  const { share, from, over } = FADE[view] || { share: 1, from: 1e6, over: 2e6 };
  edge.uFade.value.set(share, from, over);
}

/** goneAt(p): how much of what is at x and z in the scene is gone, 0 to 1. Nothing on the board. The same as gone() in layout/suburb.js. */
export const EDGE = `
uniform vec4 uEdge, uAxes;
uniform vec3 uFade;
float goneAt(vec2 p) {
  p -= uAxes.zw;
  p = vec2(p.x * uAxes.x - p.y * uAxes.y, -p.x * uAxes.y - p.y * uAxes.x);
  float off = length(max(max(uEdge.xy - p, p - uEdge.zw), 0.0));
  return off > 0.0 ? 1.0 - uFade.x * (1.0 - smoothstep(uFade.y, uFade.z, off)) : 0.0;
}`;

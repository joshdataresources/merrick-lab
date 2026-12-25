// The round holes in the metal panels of a parking deck. They are cut out by the graphics card, so one can see through them,
// and from far away, where they would only flicker, the panel gets darker by as much.
import { FACADES } from './facade.js';

const { every, size, more } = FACADES.panels.hole,
  num = (v) => v.toFixed(4);
/** Changes the color c, or leaves nothing where a hole is. vFloor: ft from the corner of the panel. vBay: how wide and high it is. px: ft in a pixel. */
export const HOLES = `
    vec2 cell = vFloor / ${num(every)};
    cell.x += mod(floor(cell.y), 2.0) * 0.5;
    // bigger and smaller in slow waves, which go on from one panel to the next
    float wave = 0.5 * (sin(vAt.x * 0.11 + vAt.z * 0.13 + vAt.y * 0.17) + sin(vAt.x * 0.043 - vAt.z * 0.037 - vAt.y * 0.29));
    float hole_ = ${num(size)} + ${num(more)} * wave;
    // far away they shrink, and what they no longer let through makes the panel darker
    float open_ = hole_ * sqrt(1.0 - smoothstep(0.08, 0.26, px));
    vec2 rim_ = min(vFloor, vBay - vFloor);
    if (min(rim_.x, rim_.y) > 0.22 && length(fract(cell) - 0.5) < open_) discard;
    c *= 1.0 - 0.8 * 3.1416 * (hole_ * hole_ - open_ * open_);`;

/** The same for the usual view, on its plain material. */
export function punched(m) {
  m.customProgramCacheKey = () => 'merrick holes';
  m.onBeforeCompile = (s) => {
    s.vertexShader = `attribute vec2 bay;\nvarying vec2 vFloor;\nvarying vec2 vBay;\nvarying vec3 vAt;\n${s.vertexShader}`.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvFloor = uv;\nvBay = bay;\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFloor;\nvarying vec2 vBay;\nvarying vec3 vAt;')
      .replace('#include <color_fragment>', `#include <color_fragment>\n{\nfloat px = length(fwidth(vAt)) * 0.6;\nvec3 c = diffuseColor.rgb;\n${HOLES}\ndiffuseColor.rgb = c;\n}`);
  };
  return m;
}

// The slots in the metal panels of a parking deck. They are cut out by the graphics card, so light and air get through, and from
// far away, where they would only flicker, the panel gets darker by as much. The two sheets of a panel have them at other heights.
import { FACADES } from './facade.js';

const { every, open, rim } = FACADES.panels.slot,
  num = (v) => v.toFixed(4);
/** Changes the color c, or leaves nothing where a slot is. vFloor: ft along the panel, and up from where its slots are counted. vBay: how wide it is. px: ft in a pixel. */
export const HOLES = `
    float row_ = abs(fract(vFloor.y / ${num(every)}) - 0.5) * 2.0;
    // far away they get narrower, and what they no longer let through makes the panel darker
    float open_ = ${num(open)} * (1.0 - smoothstep(0.1, 0.3, px));
    if (min(vFloor.x, vBay.x - vFloor.x) > ${num(rim)} && row_ < open_) discard;
    c *= 1.0 - 0.75 * (${num(open)} - open_);
    // the metal under each slot is bent, so it catches the light
    c *= 1.0 + 0.1 * smoothstep(0.75, 0.55, row_) * (1.0 - smoothstep(0.05, 0.2, px));`;

/** The same for the usual view, on top of the texture its material has. */
export function punched(m) {
  const { onBeforeCompile: before } = m;
  m.customProgramCacheKey = () => 'merrick holes';
  m.onBeforeCompile = (s) => {
    before(s);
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

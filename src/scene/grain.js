// Soft textures on the surfaces of the map: grass, asphalt, the slabs of a sidewalk, shingles. They are read from one small
// pattern that is made here in code, by where a point is, so they keep their real size and even out far away. Also lets what is
// past the edge of the board fade into the waves behind it. No height and no footprint changes.
import THREE from '../three-global.js';
import { app } from '../app.js';
import { edge, EDGE } from '../look/edge.js';
import { COVERS, pattern, SIDE } from '../look/pattern.js';
import { renderer } from './renderer.js';
import { waves, WAVES } from './waves.js';

const KIND = { grass: 'grass', land: 'grass', road: 'road', bike: 'road', lots: 'road', paving: 'slabs', brick: 'pavers', open: 'earth', infield: 'earth', roof: 'shingle', 'roof-b': 'shingle', house: 'siding', 'house-b': 'siding', 'house-c': 'siding', 'house-d': 'siding', now: 'flat' };

/** How strong each is, where 0.1 is a tenth lighter or darker. All of it is a look. at: the point in ft. g: along the streets. */
const LOOKS = {
  grass: `
    float soft_ = clouds(g);
    k += 0.24 * soft_ + 0.24 * specks(g);
    c = mix(vec3(1.0), vec3(1.05, 1.0, 0.88), smoothstep(0.0, 0.5, soft_) * 0.7 * uGrain);`,
  road: 'k += 0.12 * clouds(g * 1.7) + 0.2 * specks(g * 1.3);',
  slabs: 'k += 0.26 * slabs(g, 5.0) + 0.06 * clouds(g * 2.3);',
  pavers: 'k += 0.24 * bond(g / vec2(4.0, 2.0));',
  earth: 'k += 0.18 * clouds(g * 1.9) + 0.16 * specks(g);',
  shingle: 'k += 0.24 * bond(vec2((g.x + g.y * 0.63) / 2.4, at.y / 1.1)) + 0.1 * clouds(g * 2.1);',
  siding: 'if (up < 0.5) k += 0.12 * bond(vec2(0.5, at.y / 1.4));',
  flat: 'if (up > 0.6) k += FLAT;',
};
/** Gravel with the faint seams of a flat roof, 14 ft apart. The buildings of town.js have it too. */
const FLAT = '0.16 * specks(g * 0.8) + 0.07 * slabs(g, 14.0)';

/** Lets a shader read the pattern, each part from -1 to 1. g: ft along the streets of the design. */
export const GRAIN = `
uniform sampler2D uPattern;
uniform float uGrain;
uniform vec4 uAxes;
#define FLAT ${FLAT}
vec4 patternAt(vec2 v) { return (texture2D(uPattern, v) * 2.0 - 1.0) * uGrain; }
float clouds(vec2 g) { return patternAt(g / ${COVERS.clouds.toFixed(1)}).r; }
float specks(vec2 g) { return patternAt(g / ${COVERS.specks.toFixed(1)}).g; }
float slabs(vec2 g, float size) { return patternAt(g / (size * 8.0)).b; }
float bond(vec2 stone) { return patternAt(stone / vec2(8.0, 16.0)).a; }
vec2 onStreets(vec3 at) { return vec2(at.x * uAxes.x - at.z * uAxes.y, -at.x * uAxes.y - at.z * uAxes.x); }`;

/** on: 0 for plain massing, where nothing has a texture. */
const on = { value: 1 };
export const grain = { uPattern: { value: null }, uGrain: on, uAxes: edge.uAxes };
/** White buildings, zone colors and floors by use are for reading, and a building is shaped among see-through ones, so everything is plain then. */
export function textures() {
  const { white, colors, uses } = app.S;
  on.value = white || colors || uses || app.detail ? 0 : 1;
  if (grain.uPattern.value) return;
  const t = new THREE.DataTexture(pattern(), SIDE, SIDE, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = Math.min(2, renderer.capabilities.getMaxAnisotropy()); // the map is never seen very flat
  t.needsUpdate = true;
  grain.uPattern.value = t;
}

/** Gives a material of the map the texture that goes with its name. past: it stands past the edge of the board, and fades. */
export function textured(m, name, past) {
  const kind = KIND[name];
  if (!kind && !past) return m;
  m.customProgramCacheKey = () => `map ${kind || 'plain'}${past ? ' past the edge' : ''}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, grain, past && { ...edge, ...waves });
    s.vertexShader = `varying vec4 vMap;\n${s.vertexShader}`.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec4 mapAt = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        mapAt = instanceMatrix * mapAt;
      #endif
      vMap = vec4((modelMatrix * mapAt).xyz, abs(normal.y));`,
    );
    // the edge has the axes too
    const head = `varying vec4 vMap;\n${past ? `${EDGE}\n${WAVES}` : ''}\n${kind ? (past ? GRAIN.replace('uniform vec4 uAxes;', '') : GRAIN) : ''}`;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${head}`);
    if (kind)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 at = vMap.xyz, c = vec3(1.0);
          float up = vMap.w, k = 1.0;
          vec2 g = onStreets(at);
          ${LOOKS[kind]}
          diffuseColor.rgb *= k * c;
        }`,
      );
    if (past)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        float gone = goneAt(vMap.xz);
        if (gone > 0.0) gl_FragColor.rgb = mix(gl_FragColor.rgb, waveAt(gl_FragCoord.xy / uPicture), gone);`,
      );
  };
  return m;
}

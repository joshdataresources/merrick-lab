// Designing one park: with or without trees, paths and the fountain. A tap on the park moves the fountain.
import { app } from '../app.js';
import { change } from '../changes.js';
import { polyArea } from '../layout/clip.js';
import { inside } from '../layout/edits.js';
import { bounds } from '../layout/shape.js';
import { C } from '../scene/materials.js';
import { around, mark } from '../scene/design.js';
import { fitsAt, fountainIn, hasOwnPaths } from '../scene/garden.js';
import { underfoot } from '../view/street.js';
import { say } from './blocks.js';
import { row } from './tip.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const now = () => app.P[app.detail.id];
const treesIn = (c) => app.treesNow.filter(([x, y]) => c.foot.some((p) => inside(p, [x, y]))).length;

/** The park outlined, from above. */
export const marks = (c) => mark('envelope', app.street ? null : around(c.foot, C.lots3d, { px: 2 }));

/** head: the top of the card. foot: the buttons under it. */
export function panel(el, c, head, foot) {
  const n = treesIn(c),
    stands = fountainIn(c),
    room = stands || fountainIn(c, true),
    box = (id, on, off) => `<input type="checkbox" id="${id}" data-key="${id}" ${on ? 'checked' : ''} ${off ? 'disabled' : ''} />`;
  el.innerHTML = `${head}<section><h3>Park features</h3>
    ${row('parkTrees', 'Trees', '', box('parkTrees', c.trees !== false))}
    ${app.S.trees ? '' : '<p class="note">Trees are switched off for the whole board on the Display tab.</p>'}
    ${row('parkPaths', 'Paths', hasOwnPaths(c) ? 'This park has the paths from your Blender design.' : 'Paths that cross the park and meet at the fountain, or in the most open place.', box('parkPaths', hasOwnPaths(c) || c.paths, hasOwnPaths(c)))}
    ${row('parkFountain', 'Fountain', 'The fountain from your Blender design, in the square west of the station. A small park gets a smaller one.', box('parkFountain', !!stands, !room))}
    ${!room ? '<p class="note">There is no room for a fountain here.</p>' : stands && !app.street ? '<p class="note">Tap the park to move the fountain.</p>' : ''}</section>
    <section><h3>Specifications</h3><dl>
      <dt>Size</dt><dd>${fmt(c.foot.reduce((a, p) => a + polyArea(p), 0))} sq ft</dd>
      <dt>Trees</dt><dd>${c.trees === false ? 'None' : fmt(n)}</dd>
      ${stands ? `<dt>Fountain</dt><dd>${fmt(2 * app.board.fountain.r * stands.s)} ft across</dd>` : ''}
    </dl>
    ${foot}</section>`;
}

/** What to look at from inside the park, and the ground there: the fountain, or the most open place. */
export function middle(c) {
  const f = fountainIn(c),
    [x, y] = (f || fountainIn(c, true))?.at ?? bounds(c.foot).reduce((m, v, i) => ((m[i % 2] += v / 2), m), [0, 0]),
    r = f ? app.board.fountain.r * f.s + 1 : 8;
  return { foot: [[[[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]]]], H: f ? 14 * f.s : 10, ground: f ? f.h : (underfoot([x, y]) ?? 0) };
}

/** A switch was flipped. */
export function changed(e) {
  const { id } = app.detail;
  if (e.target.id === 'parkTrees') change({ do: 'garden', id, trees: e.target.checked });
  if (e.target.id === 'parkPaths') change({ do: 'garden', id, paths: e.target.checked });
  if (e.target.id === 'parkFountain') change({ do: 'garden', id, fountain: e.target.checked });
}

/** A tap on the park puts the fountain there. */
export function tap({ at }) {
  const c = now();
  if (!at || !c.fountain || !c.foot.some((p) => inside(p, at))) return;
  if (!fitsAt(c, at)) return say('The fountain does not fit there. Tap a flat place with more room.');
  change({ do: 'garden', id: c.id, fountain: at });
  $('parkFountain')?.focus({ preventScroll: true });
}

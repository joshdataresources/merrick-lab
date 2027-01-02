// Designing one park: what is in it, and where. What there is comes from its type, and a click puts all of it in other places.
// A tap on the park moves the fountain.
import { app } from '../app.js';
import { change } from '../changes.js';
import { polyArea } from '../layout/clip.js';
import { inside } from '../layout/edits.js';
import { GAZEBO, PARKS } from '../layout/parks.js';
import { NEXT } from '../layout/square.js';
import { C } from '../scene/materials.js';
import { allOf, around, mark } from '../scene/design.js';
import { fitsAt, fountainIn, hasOwnPaths, lawnsOf, planOf, roomFor } from '../scene/garden.js';
import { underfoot } from '../view/street.js';
import { say } from './blocks.js';
import { help } from './tip.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const now = () => app.P[app.detail.id];
const treesIn = (c) => app.treesNow.filter(([x, y]) => c.foot.some((p) => inside(p, [x, y]))).length;
const kindOf = (c) => PARKS[c.kind] ?? PARKS.park;
/** What kind of park it is, in the middle of a line. */
export const called = (c) => kindOf(c).name.toLowerCase();

/** The park outlined, from above. */
export const marks = (c) => mark('envelope', app.street ? null : allOf(lawnsOf(c).map(({ foot, y }) => around(foot, C.lots3d, { px: 2, y: y + 0.6 }))));

/** Each thing a park can have: its box, its name, and what it is called in a change. */
const FEATURES = [['parkTrees', 'Trees', 'trees'], ['parkBushes', 'Bushes', 'bushes'], ['parkPaths', 'Paths', 'paths'], ['parkBenches', 'Benches', 'benches'], ['parkFountain', 'Fountain', 'fountain'], ['parkGazebo', 'Gazebo', 'gazebo']];

const KEEPS = 'This park has the layout from your Blender design, so it stays.';
/** What is on its card, part by part. */
export function panel(c) {
  const { fountain, gazebo, benches, bushes } = planOf(c),
    own = hasOwnPaths(c),
    paved = c.kind === 'plaza',
    on = { trees: c.trees !== false, bushes: !!c.bushes, paths: own || !!c.paths, benches: !!c.benches, fountain: !!fountain, gazebo: !!gazebo },
    // what there is no room for is off, and a drawn park keeps the paths it has
    no = { paths: own, fountain: !fountain && !roomFor(c, 'fountain'), gazebo: !gazebo && !roomFor(c, 'gazebo') },
    tight = [no.fountain && 'a fountain', no.gazebo && 'a gazebo'].filter(Boolean),
    box = ([id, name, k]) => `<label class="${no[k] ? 'off' : ''}"><input type="checkbox" id="${id}" data-key="${id}" ${on[k] ? 'checked' : ''} ${no[k] ? 'disabled' : ''} />${k === 'paths' && paved ? 'Paving' : name}</label>`,
    notes = [
      !app.S.trees && 'Trees are switched off for the whole board on the Display tab.',
      own && 'The paths are the ones from your Blender design.',
      tight.length && `There is no room for ${tight.join(' or ')} here.`,
      fountain && !app.street && 'Tap the park to move the fountain.',
    ].filter(Boolean);
  return [
    `<div><h3>Park features${help('What is in this park. All of it finds its own place, on open ground and off the buildings. The type on the card says which kind of park it is.', 'park features')}</h3>
      <div class="boxes many">${FEATURES.map(box).join('')}</div></div>
      <div><h3>Arrangement${help('Organic has winding paths, and trees here and there. Right angles has straight paths, and trees in rows. The next parks you make start the same way.', 'arrangement')}</h3>
      <div class="tabs" role="group" aria-label="Arrangement">${[['organic', 'Organic', !c.square], ['square', 'Right angles', !!c.square]].map(([k, l, is]) => `<button data-do="${k}" data-key="${k}" aria-pressed="${is && !own}" ${own ? `disabled data-tip="${KEEPS}"` : ''}>${l}</button>`).join('')}</div></div>
      <button class="btn" data-do="shuffle" data-key="shuffle" data-tip="${own ? KEEPS : 'Puts the paths, trees, bushes, benches, fountain and gazebo in other places.'}" ${own ? 'disabled' : ''}>Shuffle the layout</button>
      ${notes.map((t) => `<p class="note">${t}</p>`).join('')}`,
    `<h3>Specifications</h3><dl>${[
      ['Type', kindOf(c).name],
      ['Size', `${fmt(c.foot.reduce((a, p) => a + polyArea(p), 0))} sq ft`],
      ['Trees', c.trees === false ? 'None' : fmt(treesIn(c))],
      ...(bushes.length ? [['Bushes', fmt(bushes.length)]] : []),
      ...(benches.length ? [['Benches', benches.length]] : []),
      ...(fountain ? [['Fountain', `${fmt(2 * app.board.fountain.r * fountain.s)} ft across`]] : []),
      ...(gazebo ? [['Gazebo', `${fmt(2 * GAZEBO.r * gazebo.s)} ft across`]] : []),
    ]
      .map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`)
      .join('')}</dl>`,
  ];
}

/** What to look at from inside the park, and the ground there: the fountain, the gazebo, or the most open place. */
export function middle(c) {
  const { fountain: f, gazebo: g, hub } = planOf(c),
    [x, y] = f?.at ?? g?.at ?? hub,
    r = f ? app.board.fountain.r * f.s + 1 : g ? GAZEBO.r * g.s + 1 : 8;
  return { foot: [[[[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]]]], H: f ? 14 * f.s : g ? 15 : 10, ground: (f ?? g)?.h ?? underfoot([x, y]) ?? 0 };
}

/** Another arrangement. seed: the number it comes from. */
const other = (c) => (c.seed ?? c.id + 1) + NEXT;
/** A switch was flipped. A park from before there were types gets the curved paths with the first thing that is added. */
export function changed(e) {
  const c = now(),
    what = FEATURES.find(([id]) => id === e.target.id)?.[2],
    on = e.target.checked;
  if (what) change({ do: 'garden', id: c.id, [what]: on, ...(on && !['trees', 'bushes'].includes(what) && !c.kind && !hasOwnPaths(c) && { seed: c.id + 1 }) });
}
/** Puts everything in other places, the fountain too when it was put somewhere by hand. */
export function shuffle() {
  const c = now();
  change({ do: 'garden', id: c.id, seed: other(c), ...(c.fountain && { fountain: true }) });
}

/** Winding paths, or straight ones at right angles. The next new park is like this one. The fountain finds its place again. */
export function arrange(square) {
  const c = now();
  app.S.square = square;
  if (!!c.square === square) return;
  change({ do: 'garden', id: c.id, square, ...(c.fountain && { fountain: true }) });
}

/** A tap on the park puts the fountain there. */
export function tap({ at }) {
  const c = now();
  if (!at || !c.fountain || !c.foot.some((p) => inside(p, at))) return;
  if (!fitsAt(c, at)) return say('The fountain does not fit there. Tap a flat place with more room.');
  change({ do: 'garden', id: c.id, fountain: at });
  $('parkFountain')?.focus({ preventScroll: true });
}

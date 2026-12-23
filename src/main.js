import './styles/index.css';
import './three-global.js';
import data from './data/merrick.json';
import design from './data/design.json';
import { app } from './app.js';
import { fresh } from './state.js';
import { pairs } from './layout/clip.js';
import { readBoard } from './layout/design.js';
import { NAMED } from './layout/streets.js';
import * as renderer from './scene/renderer.js';
import * as materials from './scene/materials.js';
import * as background from './scene/background.js';
import * as cameras from './scene/cameras.js';
import * as loop from './scene/loop.js';
import { ground } from './scene/geometry.js';
import { onMap } from './scene/design.js';
import { redraw } from './scene/downtown.js';
import * as look from './look/render.js';
import * as panel from './ui/panel.js';
import * as pointer from './ui/pointer.js';
import * as blocks from './ui/blocks.js';
import * as handles from './ui/handles.js';
import * as tag from './ui/tag.js';
import * as tip from './ui/tip.js';
import * as walls from './ui/walls.js';
import * as labels from './ui/labels.js';
import * as detail from './ui/detail.js';
import * as life from './life/life.js';
import { setNight } from './look/town.js';
import { forget as freshProps } from './scene/props.js';
import * as rail from './ui/rail.js';
import * as changes from './changes.js';
import * as debug from './debug.js';

const at = (flat) => ground(pairs(flat)[0]);
app.data = data;
app.S = fresh();
app.sel = null; // the mass that is picked
app.lot = null; // the lot that was tapped to pick it
app.held = null; // the one being dragged or stretched
app.riders = []; // what is dragged along with it
app.detail = null; // the building that is shaped floor by floor, or the park that is designed: { id, park, floor, scope, part, view }
app.turned = false; // cuts go square to the way they would go by themselves
app.asking = null; // the question on the card: 'park', whether to clear the main park
app.tool = 'select'; // what a tap or a drag on the model does: 'select', 'building', 'deck', 'park', 'label', 'cut', 'merge', 'erase', 'paint' or 'stand'
app.paint = 'T5'; // the zone to paint with
app.street = null; // where the camera stands on the street, when it does
app.look = false; // whether the Render look is on
app.frames = []; // called after each picture is drawn
app.half = data.half / 10;
app.design = design;
app.board = readBoard(design);
app.plan = app.board.plan;
app.station = at(data.station);
app.onSunrise = at(data.names.sunrise);
app.onMerrick = at(data.names.merrick);
// the same two names on the design's straight streets, in its own axes
const [merrick, sunrise] = NAMED.map(([, p]) => onMap(p));
app.designNames = { sunrise, merrick };
app.shadows = () => (renderer.renderer.shadowMap.needsUpdate = true);

const dark = matchMedia('(prefers-color-scheme: dark)');
setNight(dark.matches);

changes.init();
renderer.init();
materials.init();
cameras.init();
background.init();
redraw();
loop.initNames();
blocks.init();
panel.init();
panel.show();
rail.init();
cameras.fit('downtown'); // again, now that the bar with the tools is there
pointer.init();
handles.init();
walls.init();
detail.init();
labels.init();
tag.init();
tip.init();
life.init();
document.getElementById('load').hidden = true;
loop.init();
debug.init();

// light and dark follow the device
dark.addEventListener('change', () => {
  setNight(dark.matches);
  freshProps();
  materials.readColors();
  look.recolor();
  redraw();
  panel.show();
});

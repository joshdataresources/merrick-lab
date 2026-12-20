import './styles/index.css';
import './three-global.js';
import data from './data/merrick.json';
import design from './data/design.json';
import { app } from './app.js';
import { fresh } from './state.js';
import { pairs } from './layout/clip.js';
import { readBoard } from './layout/design.js';
import { readLots } from './layout/lots.js';
import * as renderer from './scene/renderer.js';
import * as materials from './scene/materials.js';
import * as background from './scene/background.js';
import * as cameras from './scene/cameras.js';
import * as loop from './scene/loop.js';
import { ground } from './scene/geometry.js';
import { buildContext } from './scene/context.js';
import { buildDesignContext, onMap } from './scene/design.js';
import { buildDowntownScene } from './scene/downtown.js';
import * as panel from './ui/panel.js';
import * as pointer from './ui/pointer.js';
import * as blocks from './ui/blocks.js';
import * as handles from './ui/handles.js';
import * as tag from './ui/tag.js';
import * as rail from './ui/rail.js';
import * as changes from './changes.js';
import * as debug from './debug.js';

const at = (flat) => ground(pairs(flat)[0]);
app.data = data;
app.S = fresh();
app.sel = null; // the mass that is picked
app.held = null; // the one being dragged or stretched
app.tool = 'select'; // what a tap or a drag on the model does: 'select', 'building', 'deck', 'cut', 'merge', 'erase' or 'paint'
app.paint = 'T5'; // the zone to paint with
app.frames = []; // called after each picture is drawn
app.half = data.half / 10;
app.lots = readLots(data);
app.design = design;
app.board = readBoard(design);
app.plan = app.board.plan;
app.station = at(data.station);
app.onSunrise = at(data.names.sunrise);
app.onMerrick = at(data.names.merrick);
// the same two names on the design's straight streets, in its own axes
app.designNames = { sunrise: onMap([-450, -490]), merrick: onMap([-23, 560]) };
app.shadows = () => (renderer.renderer.shadowMap.needsUpdate = true);

changes.init();
renderer.init();
materials.init();
cameras.init();
background.init();
buildContext();
buildDesignContext();
buildDowntownScene();
loop.initNames();
blocks.init();
panel.init();
panel.show();
rail.init();
cameras.fit('downtown'); // again, now that the bar with the tools is there
pointer.init();
handles.init();
tag.init();
document.getElementById('load').hidden = true;
loop.init();
debug.init();

// light and dark follow the device
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  materials.readColors();
  buildContext();
  buildDesignContext();
  buildDowntownScene();
  panel.show();
});

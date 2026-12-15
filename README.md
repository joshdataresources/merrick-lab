# Merrick Lab

A quieter sibling of Hub Massing Lab for downtown Merrick, Long Island, inside the single-family neighborhood around it. Three views share one map:

- **Design** (opens first): the proposed downtown from the Blender working model, with its parking decks, homes and straight streets. Each floor is colored by the height rules.
- **Hub massing**: today's downtown buildings replaced with hub massing on their own lots.
- **Today**: downtown as it is, from the Rhino model.

## Run it

- `npm install`, then `npm run dev`
- `npm run build` makes one shareable file: `dist/merrick-lab.html`
- `npm run check` builds, then runs the unit and smoke tests

## Where the numbers come from

| What | Value | Source |
| --- | --- | --- |
| Houses, roofs, trees, streets, station | as drawn | the Rhino model |
| Height cap | Ring 1 65 ft, Ring 2 45 ft | 6 and 4 floors, counted in the Merrick vision (joshua-butler.com/merrick-tod), confirmed by the user on 2026-12-15 |
| Points floors | Ring 1 up to 4, Ring 2 up to 2 | same: counted as 10 floors at the tallest, 6 up Merrick Ave. Also confirmed. The Blender model has 11 floors (128 ft to the roof) at the tallest, west of Merrick Ave by the tracks, on land that is not a lot in the hub massing view |
| Floor heights | shops 15 ft, homes 10 ft | Hub Massing Lab |
| Street wall | 1 times the street width, never above the cap | lowest multiple in Hub Massing Lab (Ring 3) |
| Setback slope | twice the street wall multiple | Hub Massing Lab |
| Smallest lot | Ring 1 6,000 sq ft, Ring 2 4,000 sq ft | Hub Massing Lab |
| Upper floors | up to 70 ft deep | a 100 ft Hub Massing Lab lot less its 30 ft rear yard |
| Merrick Ave width | 77 ft, building to building | measured in the model, picked by the user |
| Side streets | 60 ft | the least the Hub Massing Lab rule counts. The model draws them at 41 to 43 ft with sidewalks |
| Walking | 3 mph along the streets, from the station label | Hub Massing Lab speed, model streets |
| Buildings with points 20%, shortest building 55% | | Hub Massing Lab defaults |
| Design buildings, floors, decks, parking spaces, transect zones | as drawn | `Merrick-Working-Model.blend` |
| Where the design sits on the real map | turned 17.08 degrees, not stretched | best fit between its houses and the same houses in the Rhino model. 582 of 790 land within 15 ft |

## Choices made

- **Lots.** The model has no lot lines and Nassau County is not in the state's public parcel data. Each downtown building's outline is its lot. Small buildings side by side join until they reach the smallest lot area. The ones that can't stay as they are.
- **Downtown.** Flat-roofed buildings on and near Merrick Ave, north of the tracks. The school stays.
- **Points** go to the lots closest to the station on foot in each ring.
- **Design heights** are measured from each building's ground floor to its roof, without the parapet. A floor is judged by its top: under the cap, under the cap plus points floors of 10 ft each, or above both.
- **Design streets.** The Blender model has the main roads, drawn straight, with their paint. It has no streets between the houses. Those come from the Rhino model (26 ft wide, 41 ft with sidewalks), turned to fit and joined to the design's roads. They run through the gaps between the design's own houses. 143 yard trees that would stand in them are left out, and 7 of 790 houses touch one.
- **Design rings** use the walk along the real streets to each building's center, since the straight streets are a drawing choice.
- **Parking decks** keep one color. Tap one to see how it does against the cap. Ramps and ramp openings are left out of the decks on Merrick Ave's west side.
- **Units.** The Rhino file is labeled millimeters but drawn in meters. The app uses feet.

## How it fits together

- `tools/export_from_rhino.py` reads the open model into `data/merrick-rhino.json`. It never changes the model.
- `tools/export_from_blender.py` reads a copy of the Blender model into `data/merrick-design.json`. The command is at the top of the file. It never saves the model.
- `tools/build_design.py` turns that into `src/data/design.json`: the map fit, floors, rings and the ground. `npm run data` runs both data steps.
- `tools/build_data.py` (needs Python with shapely) turns the Rhino export into `src/data/merrick.json`: feet, walking times and downtown lots. Its choices are at the top of the file.
- `src/rules/` is copied from Hub Massing Lab at commit 345dc23. `src/layout/lots.js` applies it to each lot.
- `src/layout/design.js` checks each design floor against the rules. `src/scene/design.js` draws the design.
- `src/scene/context.js` draws what stays, `src/scene/downtown.js` what changes, `src/ui/panel.js` the rules.
- `src/state.js` holds the starting rules.

# Merrick Lab

A quieter sibling of Hub Massing Lab for downtown Merrick, Long Island. It shows today's downtown buildings replaced with hub massing, inside the single-family neighborhood around them. The model comes from a Rhino 8 file.

## Run it

- `npm install`, then `npm run dev`
- `npm run build` makes one shareable file: `dist/merrick-lab.html`
- `npm run check` builds, then runs the unit and smoke tests

## Where the numbers come from

| What | Value | Source |
| --- | --- | --- |
| Houses, roofs, trees, streets, station | as drawn | the Rhino model |
| Height cap | Ring 1 65 ft, Ring 2 45 ft | 6 and 4 floors, counted in the Merrick vision (joshua-butler.com/merrick-tod), confirmed by the user on 2026-12-15 |
| Points floors | Ring 1 up to 4, Ring 2 up to 2 | same: counted as 10 floors at the tallest, 6 up Merrick Ave. Also confirmed. The user's SketchUp model has 12 floors (131 ft) at the tallest, west of Merrick Ave by the tracks, on land that is not a lot here |
| Floor heights | shops 15 ft, homes 10 ft | Hub Massing Lab |
| Street wall | 1 times the street width, never above the cap | lowest multiple in Hub Massing Lab (Ring 3) |
| Setback slope | twice the street wall multiple | Hub Massing Lab |
| Smallest lot | Ring 1 6,000 sq ft, Ring 2 4,000 sq ft | Hub Massing Lab |
| Upper floors | up to 70 ft deep | a 100 ft Hub Massing Lab lot less its 30 ft rear yard |
| Merrick Ave width | 77 ft, building to building | measured in the model, picked by the user |
| Side streets | 60 ft | the least the Hub Massing Lab rule counts. The model draws them at 41 to 43 ft with sidewalks |
| Walking | 3 mph along the streets, from the station label | Hub Massing Lab speed, model streets |
| Buildings with points 20%, shortest building 55% | | Hub Massing Lab defaults |

## Choices made

- **Lots.** The model has no lot lines and Nassau County is not in the state's public parcel data. Each downtown building's outline is its lot. Small buildings side by side join until they reach the smallest lot area. The ones that can't stay as they are.
- **Downtown.** Flat-roofed buildings on and near Merrick Ave, north of the tracks. The school stays.
- **Points** go to the lots closest to the station on foot in each ring.
- **Units.** The Rhino file is labeled millimeters but drawn in meters. The app uses feet.

## How it fits together

- `tools/export_from_rhino.py` reads the open model into `data/merrick-rhino.json`. It never changes the model.
- `tools/build_data.py` (`npm run data`, needs Python with shapely) turns that into `src/data/merrick.json`: feet, walking times and downtown lots. Its choices are at the top of the file.
- `src/rules/` is copied from Hub Massing Lab at commit 345dc23. `src/layout/lots.js` applies it to each lot.
- `src/scene/context.js` draws what stays, `src/scene/downtown.js` what changes, `src/ui/panel.js` the rules.
- `src/state.js` holds the starting rules.

# Merrick Lab

A quieter sibling of Hub Massing Lab for downtown Merrick, Long Island, inside the single-family neighborhood around it. Three views share one map:

- **Design** (opens first): the proposed downtown from the Blender working model, with its parking decks, homes and straight streets. Its buildings are simple boxes at the heights in the model, with no height rules, over the original lots. Tap one to change it (below).
- **Hub massing**: today's downtown buildings replaced with hub massing on their own lots, under one set of rules.
- **Today**: downtown as it is, from the Rhino model.

## Change the design

In the Design view, tap a building, parking or an open lot (shaded):

- **Build on an open lot.** An open lot is an original lot with no new building on it. Add a building (one ground floor) or parking (one level). Either one covers the whole lot, and the houses and trees on it go. Clear the lot puts them back.
- **Floors.** Add or remove one at a time, down to one. The floor copied or removed is the highest full floor, so a stepped top keeps its shape. Removed floors come back exactly as they were.
- **Parking levels.** Parking works the same way, one level at a time, down to a surface lot and back up to a deck.
- **Combine lots.** Tap Combine with a neighbor, then a neighbor outlined in orange. The new building or deck fills the gap between the lots and gets the first one's use, number of floors and floor heights. A neighbor with another use is converted, and an open lot is built on.
- **Convert.** Parking becomes a building, or a building becomes parking, with the same outline, floors and height. What was built on an open lot gets the usual floor heights for its new use. A surface lot becomes a building with one ground floor. Trees that stood on parking go.

Undo steps back one change at a time, and can undo Start over too. Changes are kept in this browser and never reach the Blender file. They are dropped if the design data changes.

## Run it

- `npm install`, then `npm run dev`
- `npm run build` makes one shareable file: `dist/merrick-lab.html`
- `npm run check` builds, then runs the unit and smoke tests

## Where the numbers come from

| What | Value | Source |
| --- | --- | --- |
| Houses, roofs, trees, streets, station | as drawn | the Rhino model |
| Height cap | 65 ft | 6 floors, counted in the Merrick vision (joshua-butler.com/merrick-tod) and confirmed by the user on 2026-12-15 for the lots by the station. Now used for all of downtown |
| Points floors | up to 4 | same: counted as 10 floors at the tallest. The Blender model has 11 floors (128 ft to the roof) at the tallest, west of Merrick Ave by the tracks, on land that is not a lot in the hub massing view |
| Floor heights | shops 15 ft, homes 10 ft | Hub Massing Lab |
| Street wall | 1 times the street width, never above the cap | lowest multiple in Hub Massing Lab |
| Setback slope | twice the street wall multiple | Hub Massing Lab |
| Smallest lot | 4,000 sq ft | the lower of the two sizes in Hub Massing Lab |
| Upper floors | up to 70 ft deep | a 100 ft Hub Massing Lab lot less its 30 ft rear yard |
| Merrick Ave width | 77 ft, building to building | measured in the model, picked by the user |
| Side streets | 60 ft | the least the Hub Massing Lab rule counts. The model draws them at 41 to 43 ft with sidewalks |
| Walking | 3 mph along the streets, from the station label | Hub Massing Lab speed, model streets |
| Buildings with points 20%, shortest building 55% | | Hub Massing Lab defaults |
| Design buildings, floors, decks, parking spaces, transect zones | heights and floors as drawn, outlines as simple boxes | `Merrick-Working-Model.blend` |
| Original lots | 582 lots, traced | the user's Merrick Downtown Regulating Plan |
| Floors added on a one-floor building | 11.6 ft | the middle height of all upper floors in the Blender model. On taller buildings a new floor is as tall as the one it copies |
| Ground floor on an open lot or a converted surface lot | 14 ft | the middle height of all ground floors in the Blender model |
| Parking levels added | 11.4 ft | the middle height of all levels in the two four-level decks in the Blender model. On taller decks a new level is as tall as the one it copies |
| Parking area | outline times levels | measured on the boxes. The two-level deck counts its open roof |
| Parking spaces | 367 in the two-level deck | the Blender model. It gives no count for the other decks and lots, so the app says that |
| Where the design sits on the real map | turned 17.08 degrees, not stretched | best fit between its houses and the same houses in the Rhino model. 582 of 790 land within 15 ft |

## Choices made

- **Simple boxes.** Corner detail belongs in a dynamic massing tool (the user, 2026-12-15). So cut corners are squared, window bays and jogs up to 6 ft are drawn straight, and a building under 6,000 sq ft has the same floor all the way up. Four corner lots had a top cut on the diagonal, which is now full floors. Heights and floor counts did not change. Bigger buildings keep their steps in height. Decks are drawn without their ramp openings. The ground covered goes from 835,000 to 844,000 sq ft.
- **Original lots** are traced from the user's Merrick Downtown Regulating Plan (`data/regulating-plan.png`, one pixel is about 1.3 ft). They are a drawing, not a survey. The plan has the same straight streets as the design but slightly different widths: Merrick Ave is about 60 ft wider in the model. So all lots are stretched a little along each axis, fitted so each house sits on one lot and the downtown buildings sit on theirs. Half the houses are at least 98% on one lot. Lots cut off by the edge of the plan are left out.
- **Standing on a lot** means covering at least a fifth of it, or having at least a fifth of the building there.
- **Open lots** are the 65 original lots with no new building in the plan's denser zones: 48 T3, 6 T4, 1 T5, 8 commercial and 2 marked for parking decks. T2 lots, parks, public places and the church are not offered. Each one is trimmed back from streets, sidewalks and buildings that stay. Three are not offered for lack of room: two taken up by a building that stays and its paving, and a 777 sq ft corner.
- **A house stands on a lot** when at least a quarter of it does, so it goes when that lot is built on. Boxes fill the lot, with no yards, because neither the plan image nor the model gives a setback for these lots.
- **Zones.** A building's transect zone comes from the Blender model. The regulating plan sometimes says something else: the Boulevard lots are T4 in the model and T5 in the plan.
- **Side by side** means lots at most 15 ft apart that face each other for at least 10 ft.
- **Surface parking** is the seven paved lots with painted stalls next to downtown buildings. House driveways and the library's parking are left out.
- **No rings.** Buildings go on their lots and heights are worked out there, not by distance from the station (decided by the user on 2026-12-15). Walking times are shown as plain facts.
- **Lots.** The model has no lot lines and Nassau County is not in the state's public parcel data. Each downtown building's outline is its lot. Small buildings side by side join until they reach the smallest lot area. The ones that can't stay as they are.
- **Downtown.** Flat-roofed buildings on and near Merrick Ave, north of the tracks. The school stays.
- **Points** go to the lots closest to the station on foot.
- **Design heights** are measured from each building's ground floor to its roof, without the parapet.
- **Design streets.** The Blender model has the main roads, drawn straight, with their paint. It has no streets between the houses. Those come from the Rhino model (26 ft wide, 41 ft with sidewalks), turned to fit and joined to the design's roads. They run through the gaps between the design's own houses. 143 yard trees that would stand in them are left out, and 7 of 790 houses touch one.
- **Design walking times** follow the real streets to each building's center, since the straight streets are a drawing choice.
- **Parking decks** have their own color.
- **Units.** The Rhino file is labeled millimeters but drawn in meters. The app uses feet.

## How it fits together

- `tools/export_from_rhino.py` reads the open model into `data/merrick-rhino.json`. It never changes the model.
- `tools/export_from_blender.py` reads a copy of the Blender model into `data/merrick-design.json`. The command is at the top of the file. It never saves the model.
- `tools/build_design.py` turns that into `src/data/design.json`: the map fit, floors and the ground. `npm run data` runs both data steps.
- `tools/trace_lots.py` traces the lots into `data/merrick-lots.json`. `npm run lots` runs it and rebuilds the design. It needs numpy, scipy and pillow as well as shapely 2.1.
- `tools/build_data.py` (needs Python with shapely) turns the Rhino export into `src/data/merrick.json`: feet, walking times and downtown lots. Its choices are at the top of the file.
- `src/rules/` is copied from Hub Massing Lab at commit 345dc23. `src/layout/lots.js` applies it to each lot.
- `src/layout/design.js` reads the design. `src/layout/edits.js` applies the changes to it, `src/changes.js` keeps the list of them, and `src/saved.js` stores it in the browser. `src/scene/design.js` draws the design.
- `src/scene/context.js` draws what stays, `src/scene/downtown.js` what changes, `src/ui/panel.js` the rules.
- `src/state.js` holds the starting rules for hub massing.

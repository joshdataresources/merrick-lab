# Merrick Lab

Open it: https://joshdataresources.github.io/merrick-lab/

A quieter sibling of Hub Massing Lab for downtown Merrick, Long Island, inside the single-family neighborhood around it. Three views share one map:

- **Design** (opens first): the proposed downtown from the Blender working model, with its parking decks, homes and straight streets. Its buildings are simple boxes at the heights in the model, with no height rules, over the original lots. Tap one to change it (below).
- **Hub massing**: today's downtown buildings replaced with hub massing on their own lots, under one set of rules.
- **Today**: downtown as it is, from the Rhino model.

## Build on the board

The bar over the model has a building block, a smaller parking block on stilts, an eraser and **Clear board**:

- **Clear the board** takes away every proposed building and deck. What is left are the original lots in the regulating plan, each in a light tint of its zone. Back to the design puts everything back, and Undo works too.
- **Drop a block.** Drag it onto a lot, or tap the block and then one lot after another. It fills the lot. A building gets the floors its zone asks for, and parking gets two levels.
- **Cover more than one lot.** With a block picked, press on a lot and drag across the ones next to it. They become one building or one deck. It can't cross a street.
- **Stretch it.** Tap a building or parking and pull one of the four handles. The side moves out over more lots and stops at the street, at the sidewalk and at other buildings. It snaps to lot lines within 8 ft. Pulled in, it gives the rest of the lot back, and something else can go there. Up to four can share one lot.
- **See the size while stretching.** The label on a side handle shows the width (along Sunrise) by the depth at the widest, in ft, and the sq ft. The card shows both too.
- **Erase** one with the eraser, the button on its card or the Delete key. Its ground opens up, so the same parking can go back there, or bigger parking.
- The panel compares all parking on the board with the parking in the design, in spaces and in sq ft on all levels, and with the 1,600 spaces near the train today. The card and the label on a handle show the spaces of one.

## Change the design

There are two types of mass in the Design view, **buildings** and **parking**:

- **Drag one to move it.** Only that one moves, and the ground it leaves opens up. It stays on the model, and can overlap another building. Drag the ground or a house that stays to turn the view, and use two fingers or the wheel to zoom. Houses and trees under it go, and come back when it leaves. Put it back returns it to where it was drawn.
- **A building dragged onto a parking deck stands on its roof** when at least half of it is over the deck. It goes up and down with the deck's levels, and back to the ground if the deck is moved away. Dragging a deck never lifts anything.
- **Tap one to switch its type** between Building and Parking, on the same ground. A building gets the floors its zone asks for, and parking gets two levels. Switched back with nothing else changed, the first one comes back.
- **Set the floors.** A picked building or parking has its number of floors or levels over the roof and on its card. Type a number, use + and −, or pull the handle on the roof up or down. One pull or one typed number is one step for Undo. Up to 99 can be typed, which is a guard against slips and not a limit from the plan.
- **How floors are added.** The last floor of a building stays, and parking goes down to a surface lot. The floor copied or removed is the highest full floor, so a stepped top keeps its shape. A step taken back leaves it exactly as it was.
- **Build on an open lot** (shaded). Tap it and add a building or parking, or drop a block on it. It covers the whole lot, and the houses and trees on it go. Erase puts them back.
- **Fit to its zone.** A building with fewer or more floors than its zone asks for can be fitted in one tap.
- **Combine lots.** Tap Combine with a neighbor, then a neighbor outlined in orange. The new building or deck fills the gap between the lots and gets the first one's type and floors. An open lot is built on. One that was moved can't be combined.

For the whole transect at once, the panel can:

- **Color by zone** instead of by type, in the regulating plan's own colors.
- **Show it in white.** Every new building and deck turns plain white, like a paper model. Streets, houses and buildings that stay keep their colors, and surface parking takes the color of paving.
- **Fill open lots** with what their zone asks for. The 8 commercial lots and the two parks along Sunrise stay open. The plan gives them no height, and leaving the commercial lots open is decided. You can still tap one and add a building. A lot that something was moved onto is skipped too.
- **Fit buildings to zones.**

Undo steps back one change at a time, and can undo Back to the design and Clear board too. Changes are kept in this browser and never reach the Blender file. They are dropped if the design data changes.

## Run it

- `npm install`, then `npm run dev`
- `npm run build` makes one shareable file: `dist/merrick-lab.html`
- `npm run check` builds, then runs the unit and smoke tests
- A push to `main` builds it, runs the unit tests and updates the web page (`.github/workflows/pages.yml`)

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
| Floors in each zone | T5 6 to 8, T4 4 to 6, T3 2 to 3 | the transect slide of the user's "Merrick TOD, node to place" slides (spring 2026) |
| What a new building starts with | 6 floors in T5, 4 in T4, 3 in T3 | the building drawings per zone in the same slides |
| New decks | 2 levels | "two-story decks" in the same slides |
| Original lots | 582 lots, traced | the user's Merrick Downtown Regulating Plan |
| Floors added on a one-floor building | 11.6 ft | the middle height of all upper floors in the Blender model. On taller buildings a new floor is as tall as the one it copies |
| Ground floor of a new building | 14 ft | the middle height of all ground floors in the Blender model. The slides say 12 ft, and 45 ft for 4 floors. The model's heights are used so new buildings line up with the ones beside them |
| Parking levels added | 11.4 ft | the middle height of all levels in the two four-level decks in the Blender model. On taller decks a new level is as tall as the one it copies |
| Parking area | outline times levels | measured on the boxes. The two-level deck counts its open roof |
| Parking spaces, as drawn | 367 in the two-level deck, 252 in the deck with homes, 94 in the courtyard, 18 in the west annex, 13 at the firehouse, 38 at the office | the Blender model. It gives a count for the two-level deck. The others are the stalls between its painted lines. Counted the same way, the open level of the two-level deck has 180, and the model says 181 |
| Parking spaces, rough | 681 sq ft for each space, shown as "about", to the nearest 5 | the two-level deck: 249,818 sq ft on two levels and 367 spaces (picked by the user, 2026-12-16). Used for new parking and for the long garage, which has no painted stalls. Parking with a count keeps its own rate when it is changed. All counted parking in the model together comes to 698 sq ft for each space |
| Parking near the train today | 1,600 spaces | the user's count (2026-12-16). Compared with all parking on the board |
| What a new building on the parks starts with | 3 floors | the plan has no height for parks, so this is the start for its house lots (T3). Any number can be set |
| Where the design sits on the real map | turned 17.08 degrees, not stretched | best fit between its houses and the same houses in the Rhino model. 582 of 790 land within 15 ft |

## Choices made

- **Simple boxes.** Corner detail belongs in a dynamic massing tool (the user, 2026-12-15). So cut corners are squared, window bays and jogs up to 6 ft are drawn straight, and a building under 6,000 sq ft has the same floor all the way up. Four corner lots had a top cut on the diagonal, which is now full floors. Heights and floor counts did not change. Bigger buildings keep their steps in height. Decks are drawn without their ramp openings. The ground covered goes from 835,000 to 844,000 sq ft.
- **Original lots** are traced from the user's Merrick Downtown Regulating Plan (`data/regulating-plan.png`, one pixel is about 1.3 ft). They are a drawing, not a survey. The plan has the same straight streets as the design but slightly different widths: Merrick Ave is about 60 ft wider in the model. So all lots are stretched a little along each axis, fitted so each house sits on one lot and the downtown buildings sit on theirs. Half the houses are at least 98% on one lot. Lots cut off by the edge of the plan are left out.
- **Standing on a lot** means covering at least a fifth of it, or having at least a fifth of the building there.
- **Open lots** are the 65 original lots with no new building in the plan's denser zones: 48 T3, 6 T4, 1 T5, 8 commercial and 2 marked for parking decks. T2 lots, other parks, public places and the church are not offered. Each one is trimmed back from streets, sidewalks and buildings that stay. Three are not offered for lack of room: two taken up by a building that stays and its paving, and a 777 sq ft corner.
- **The parks along Sunrise** can be replaced with houses or parking (the user, 2026-12-16). They are the park east of the station and the festival area west of Merrick Ave, which the model draws as a tree-lined park. Less the sidewalk and the tracks, 66,348 and 76,674 sq ft can be built on, 64 ft deep. The police lot between them and the park in the middle of T5 stay as they are. Both show in the plan's park color. The trees go where something is built, and stay on the rest. Layouts saved before this still open.
- **A house stands on a lot** when at least a quarter of it does, so it goes when that lot is built on. Boxes fill the lot, with no yards. That was decided on 2026-12-15.
- **Zones** come from the regulating plan, because the user asked for its rules (2026-12-15). A building's zone is the one under most of it. For 25 buildings, such as the Boulevard and Library Row lots, the Blender model says something else. A building put where the plan wants a parking deck follows the zone in the model.
- **The plan's floors are a starting point, not a limit.** Nothing is marked as too tall or too low, and any number of floors can be set.
- **Two types of mass, buildings and parking** (the user, 2026-12-15). An earlier version split each building into homes, parking and shops, which was more than needed. Parking under homes, as in the user's street section, is now a building dragged onto a deck.
- **A mass that was moved** takes the zone and the lots under its new place. Walking times follow the real streets and are worked out when the data is built, so a moved one shows none.
- **Lots under the proposed buildings** (88 of them: 60 T5, 25 T4, 2 for parking decks and 1 commercial) are on the board once it is cleared. Each one is the lot in the regulating plan less streets, sidewalks and buildings that stay. The gray ground the model paints under its decks and parking is not a street. A sidewalk is paving within 22 ft of a street.
- **Parking on stilts.** Decks are drawn as a slab on posts for each level, because the user asked for that (2026-12-16). The slab, the posts and the space between them are a look, not a measurement. Heights and levels did not change.
- **Houses have gable roofs** with the ridge along the longer side (the user, 2026-12-16). The model draws them as pyramids. The ridge height is the one in the model.
- **Side by side** means lots at most 15 ft apart that face each other for at least 10 ft.
- **Surface parking** is the seven paved lots with painted stalls next to downtown buildings. House driveways and the library's parking are left out.
- **No rings.** Buildings go on their lots and heights are worked out there, not by distance from the station (decided by the user on 2026-12-15). Walking times are shown as plain facts.
- **Lots.** The model has no lot lines and Nassau County is not in the state's public parcel data. Each downtown building's outline is its lot. Small buildings side by side join until they reach the smallest lot area. The ones that can't stay as they are.
- **Downtown.** Flat-roofed buildings on and near Merrick Ave, north of the tracks. The school stays.
- **Points** go to the lots closest to the station on foot.
- **Design heights** are measured from each building's ground floor to its roof, without the parapet.
- **Design streets.** The Blender model has the main roads, drawn straight, with their paint. It has no streets between the houses. Those come from the Rhino model (26 ft wide, 41 ft with sidewalks), turned to fit and joined to the design's roads. They run through the gaps between the design's own houses. 143 yard trees that would stand in them are left out, and 7 of 790 houses touch one.
- **Design walking times** follow the real streets to each building's center, since the straight streets are a drawing choice.
- **Units.** The Rhino file is labeled millimeters but drawn in meters. The app uses feet.

## How it fits together

- `tools/export_from_rhino.py` reads the open model into `data/merrick-rhino.json`. It never changes the model.
- `tools/export_from_blender.py` reads a copy of the Blender model into `data/merrick-design.json`. The command is at the top of the file. It never saves the model.
- `tools/build_design.py` turns that into `src/data/design.json`: the map fit, floors and the ground. `npm run data` runs both data steps.
- `tools/trace_lots.py` traces the lots into `data/merrick-lots.json`. `npm run lots` runs it and rebuilds the design. It needs numpy, scipy and pillow as well as shapely 2.1.
- `tools/build_data.py` (needs Python with shapely) turns the Rhino export into `src/data/merrick.json`: feet, walking times and downtown lots. Its choices are at the top of the file.
- `src/rules/` is copied from Hub Massing Lab at commit 345dc23, except `zones.js`, which holds the transect rules. `src/layout/lots.js` applies it to each lot.
- `src/layout/design.js` reads the design. `src/layout/edits.js` applies the changes to it, `src/changes.js` keeps the list of them, and `src/saved.js` stores it in the browser. `src/scene/design.js` draws the design.
- `src/scene/context.js` draws what stays, `src/scene/downtown.js` what changes, `src/ui/panel.js` the rules. `src/ui/pointer.js` tells a tap from a drag, `src/ui/blocks.js` is the bar with the blocks, and `src/ui/handles.js` the handles.
- `src/state.js` holds the starting rules for hub massing.

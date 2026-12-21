# Style presets per building

Approved by the user on 2026-12-21 ("Build these four").

## Why

Street views and the views exported for an image model should show the kinds of buildings in the user's own Merrick TOD
renders (joshua-butler.com/merrick-tod): main street blocks with shops, townhouses with a color for each house, and a glass
office. Today every building has the one common style, and only its brick or plaster color takes turns.

## Goals

- Four presets: Common (as now, every building starts with it), Townhouses, Glass office, Apartments.
- Picked per building on the building card, in a Style menu under Type.
- Saved with the board as one more change, so undo takes it back and saved boards still open.
- A cut keeps the style on every part. A merge keeps the style of the building it started from. A block that follows its lot
  keeps its style when its lot or zone changes.

## Non-goals and limits

- Render look only. White and zone colors stay plain massing, and the card says "Shows in the Render look" there.
- Parking keeps its one look. Shapes never change: a style is paint on the walls and the shopfront cut into the ground floor.
- Not now: changing a preset's numbers in the app, presets for parking, the detail mode.

## The presets

- Common: as it is now.
- Townhouses: each wall split into house fronts of two windows each, every front its own color (brick or plaster), with a
  line where two fronts meet. Tall windows. Shops below, one with a door for each front, like the Coffee North render.
- Glass office: a band of glass across each floor, mullions in it, and a thin solid strip at each floor line, no stone sills.
  The ground floor is glass from the sidewalk up, with glass doors and no ledge.
- Apartments: Common's windows and colors, on the ground floor too, and no shops.

All numbers are look values, set by eye from the renders, kept in `src/look/facade.js` (sizes) and `src/look/palette.js`
(colors), and listed in the README with the other looks. Colors stay muted, since the user wants neutral colors until they
pick a color scheme.

## Approaches

1. **A change in the board's list, presets in facade.js (picked).** `{ do: 'style', id, to }` sets `style` on the building.
   Saved, undone and replayed like every other change, and it rides along through cuts, merges and moves because those
   copy the building.
2. A style table kept apart from the board, by building number. Simpler to write, but undo would not take it back, and a
   cut or merge would lose or misplace it.
3. Styles by zone only. Not what was asked: the user wants to pick per building.

## How

- `STYLES` in facade.js gets `townhouses`, `office` and `apartments` next to `common`, each with a name for the menu.
  `styleOf(b)` gives the building's own style, or `common` for parking and for anything else.
- Townhouses count windows in pairs along a wall. Office windows fill their bay. Apartments have no `shop` settings, so the
  ground floor gets windows like the floors above.
- skins.js gets a skin that picks each front's color, and a smooth panel skin for the office's floor strips. The glass of
  shops learns glass doors. shops.js leaves out the ledge where a style has none.
- board.js: the `style` change, and `follow` carries a block's style to the block that replaces it.
- The building card gets the Style menu.

## Left to the builder

The exact look values, checked by eye in pictures from the street and from above, and against the renders.

# Merrick Lab

Open it: https://joshdataresources.github.io/merrick-lab/

A quieter sibling of Hub Massing Lab for downtown Merrick, Long Island, inside the single-family neighborhood around it. One board, like a game board: the real streets, sidewalks and lots, tidied so the lines are straight and meet. Buildings and parking decks are placed on the lots and lock to the street edge. It looks like a small model town: painted fronts, shops, trees, cars, people and a train (the user, 2026-12-22: "make it more like a game", "like a mini-civilization").

**Parking is along Sunrise Hwy** (the user, 2027-01-01): two decks of five levels, west of Merrick Ave and east of Hewlett Ave, with about 1,400 spaces, and homes where decks and a lot stood inside the blocks, with 40 ft courts between the big ones. A board that was changed before that day keeps the parking it had, until Reset board.

Before that, it opens with the user's own layout (2026-12-21): the board they sent with Copy board, and on top of it the school with its whole yard as one public lot, from Merrick Ave back to the ball fields and the playground, which are a protected lot (2026-12-22). The buildings that stood in the yard and on the fields in that layout are gone, as the user marked them. That layout is the starting point, so Undo has nothing to take back when it opens. Under it is the plan: every lot whose zone has floors in the rules has a plain block in the lot's own shape, at the floors its zone starts with, and deck lots have a plain deck. https://joshdataresources.github.io/merrick-lab/?plain opens the plan alone. Nothing on the board comes from the Blender model.

The layout is the user's own, drawn in Figma (2026-12-22, reworked on 2026-12-25 as "Reworked 1"). At the top left are two cards with tools and the compass: Select, Cut, Merge and Erase, then Building, Parking, Park and Label. What is picked shows on a card under them, so it never pushes the panel. The view is at the bottom left, with Move and Orbit. The panel is on the right with Undo and Redo at its top, and the time is on a card under it. What the colors mean is in one line at the bottom middle, and in more lines where there is less room. The headers of the card and the panel are as clear as the rest (the user, 2026-12-23), and what is under them scrolls without going behind them.

There is one board and one camera. The tabs of the panel never change what is on the board:

- **Build**: under **Build target**, whether buildings or lots are worked on, then cutting a lot in parts, what is on the board, the floor area for each use, and the buttons for the whole board. Back to the plan, Load Blender design and Copy board are under **More**.
- **Zones**: painting zones onto lots, and the table with the massing rules.
- **Display**: buildings in materials, white or zone colors, their floors in the colors of their uses, the main park, trees, lot lines, street names, the town life and its sound, the Render look, Export view, and whether the panels are light or dark.
- **Today**: downtown as it is now from the same camera, only to look at.

Looking straight down is the **Top** button, not a view of its own. **All** shows the whole model, and turns into **Center**, which goes back to downtown.

**True north is up** when the map opens, and with Top, All and Center (the user, 2026-12-25). The board is drawn with straight lines, but on the real map it lies turned by about 17 degrees, so Sunrise Hwy goes up toward the east. Only the camera turned. The lots, the streets and saved boards are as they were.

**The compass** is at the top left beside the tools, on the map and on the street. Its needle points to true north, and it turns with the view. A tap puts true north up, and the next tap lines the view up with the streets, for building. On the street, a tap turns one to face north. The orange dot on its ring shows where the sun is at the time that is set, and hides while the sun is down.

## Getting around

What a drag on the model does is picked with **Select**, the first of the tools, and with **Move** and **Orbit**, the first two buttons of the view. The one that is on is blue (the user, 2026-12-25), and another tap on it goes back to Select. It was too easy to take hold of a building when one only wanted to move the map.

- **Select.** The first tap only picks a building. After that it can be dragged. A drag on anything else slides the view, also one that starts on a building that is not picked, or on a name.
- **Move.** A drag slides the view, and what was taken hold of stays under the pointer. **Orbit.** A drag turns the view. With both of them a drag or a tap can never pick or change anything, and the handles are gone. They work on Today and up close to a building too.
- The right mouse button does the other one: it turns the view with Select and Move, and slides it with Orbit. Two fingers zoom.

| Key | What it does |
| --- | --- |
| V, H, O | Select, Move, Orbit |
| Space, held | Moves the view for a moment, with any tool. On a button that was reached with Tab it presses the button |
| Esc | Lets go of a drag, or goes back to Select, or leaves the design details, or deselects. One of them for each press |
| Cmd Z or Ctrl Z | Undo |
| Shift Cmd Z or Ctrl Shift Z | Redo |
| R | The next way to cut |
| Delete | Erases what is picked |
| Arrow keys | Walk on the street, and move a handle that was reached with Tab |

The keys show in the explanations of their buttons. They do nothing while a name or a number is typed.

## The tools

The two cards have the same tools in every tab but Today. **Select** is on unless another tool is picked, and Escape goes back to it. Dropping a block goes back to it too, so what was dropped can be moved and stretched right away. What a tool does shows when the mouse is over it, and other explanations are behind a small "?", with the mouse, the keyboard or a tap.

**Some tools open a row under their card** (the user, 2026-12-27). It says what to do now, and has the options of the tool as buttons with icons: three ways to cut, and what a block fills. Before, they stood in a bar at the top of the model and on the Build tab.

**Edit buildings** and **Edit lots**, under **Build target** on the Build tab, say what Select, Cut and Merge work on (the user, 2026-12-22). With Edit buildings the lots stay as they are. With Edit lots the blocks fade, every lot shows whole, and what is picked is orange instead of blue. The same place stays picked. The label beside the pointer names what it is over.

- **Select.** With Edit buildings, a tap picks the block on a lot, also when the tap is on the ground beside it. Drag a block that is picked to move only that one. With Edit lots, a tap picks the lot, and orange handles on its sides **move the lot lines**. The lot beside it gives or takes the ground, and plain blocks follow. A lot that would be left with less than 400 sq ft is taken in. The street edge, the main park and the line around T2 lots do not move.
- **Building** and **Parking.** Tap a lot to fill it, press and drag over lots side by side to cover them with one, or drag the button onto a lot. **Fill lot** follows the lot's shape, also a triangle. **Straight box** puts the biggest box in it that has four straight corners. **Lot coverage** switches between the two later: on the card of parking, and up close for a building.
- **Park.** Tap a lot, press and drag over lots, or drag the button onto a lot, and it becomes a park. What stands there goes, the houses too, and Undo brings it back. It starts as the type Park, with trees, curved paths and benches, and with a fountain and a gazebo where there is room. The type and what is in it are picked on its card. **Clear** on its card erases it, as the Erase tool does.
- **Label.** Tap a place and type a name, up to 40 letters. Tap a label to rename it, drag it with this tool to move it, and empty it or use Erase to take it off. Labels are saved with the board and stay out of an export.
- **Cut.** Tap a block or a lot and it is cut straight across there, the shorter way. The row under the tools has two more ways, **The other way** and **At an angle**, and the R key goes to the next one. The way that is picked stays. At an angle takes two taps, where the cut starts and where it ends, with the line drawn between them. Close to a corner, like the notch of an L, it goes through the corner. Or draw a line through it. The label shows the size of both parts first.
- **Merge.** Tap one and then the ones beside it, outlined in violet, or press on one and drag over the others. What they become shows before it is let go. The first one sets the floors, or the zone for lots. Two buildings on one block can be up to 60 ft apart, and then the ground between them is built on too. Where two can't be merged, the label says why. Two decks keep the most levels of the two.
- **Erase.** Tap a building, parking or a park, and it is gone. Its lot stays, with nothing on it: a park goes back to the zone it had before, or to public ground when it always was a park. The main park asks first. The Delete key erases what is picked.

**Override changes, apply core zone rules** puts a plain block on every lot again. **Clear board** takes every block away. Both keep the zones, the rules and the cut lots. **Reset board** goes back to the board as it opens. **Back to the plan** brings back the zones, lot lines, rules and main park as they were drawn.

## The street edge

- **The back of the sidewalk is the front lot line.** Each block has one street edge, made from the design's own streets and sidewalks, and every lot reaches exactly to it. Where a driveway up to 36 ft wide opens the sidewalk, the lots stop behind it.
- **A block takes the lot's shape** up to the lot lines. The plan and the rules have no setbacks, so there are none.
- **Moving and stretching snap** to the street edge first, then to lot lines, then to other walls, each within 8 ft. Nothing can be moved or stretched past the street edge. A block that is dragged over the street waits at the last place with room, and the label says "No room there".
- **A lot line under one block that covers both sides is hidden** and comes back when the block leaves. Lot lines are never deleted.
- `python3 tools/check_fit.py` measures all of this: lots in a street or over a sidewalk, gaps, and blocks off their lots. Add `--all` for every lot.

## Change a building or parking

- **Stretch it** with the handles on its sides. The orange line shows how far that side can go. A straight box stays a straight box.
- **Move it.** The ground it leaves opens up. Put it back returns it to where it was.
- **Drag it over one of the same type** and the two become one. The label says so before it is let go. Side by side, they join where they stand.
- **A building dragged onto a parking deck stands on its roof** when at least half of it is over the deck. It goes along when the deck is moved, and up and down with its levels. While something stands on it, the deck can't become a building, lose its last level, or be pulled in from under it. It stands on the highest level, not on a step beside it.
- **Set the floors** over the roof, on the card, or by pulling the handle on the roof.
- **Another type** is picked in the menu **Type** at the top of the card: Building, Parking, or one of the four parks, **Park**, **Plaza**, **Arboretum** and **Trails** (the user, 2026-12-27). It was three buttons side by side, which were too easy to hit. A type that the zone does not allow is off, and the "?" says why. A building and parking stay on the same ground, each remembers its floors or levels, and a deck its ramp opening.
- **Cut it in halves** from the Build tab, either way, or at the lot lines under it from its card. A lot can be cut into more equal parts.
- **Modify building design details**, a button on its card, goes up close to one building. See below.
- **Modify parking design details**, the same button on the card of a deck, goes up close to its levels. See below.
- **How floors are added.** The floor copied or removed is the highest full floor, so a stepped top keeps its shape.
- **Modify park design details** is the button on the card of a park. See below.

## Shape the floors

**Modify building design details** on the card of a building goes up close to it (the user, 2026-12-22). The rest of the board fades and the building shows with its sizes, floor by floor.

The panel is the user's own layout from Figma (2026-12-27): the ground floor uses, the list of floors, which floors to pick and which wall to move, the lot coverage, then use, windows and balconies, and the envelope. The title with Done and the row with See it from the street stay in view while the rest scrolls. Undo and Redo are at the end of that row.

- **The envelope** is the orange glass box: the lots the building stands on, without what else stands there, up to the most floors of the zone. Its thin line is the least floors. A zone without a rule has no height, so only its ground shows. The panel says how much of the envelope is used: the floor area over the ground of the envelope times the most floors.
- **Pick floors** in the list or on the building: one, one and all above it, or all.
- **Pull a wall** with its round handle: in to step the picked floors back, out to push them over the floors below, up to the envelope. **Wall to move** takes the left half, the middle third or the right half of a wall instead, for a bay, a recess or a corner. It goes by whole feet, and to a corner that is close.
- **A use, windows and balconies** can be picked for those floors alone. They stay with a floor when others are added or taken away.
- **Ground floor uses** has the same three checkboxes as the card. See below.
- **Lot coverage** is Fill lot or Straight box (the user moved it here from the card, 2026-12-24). It draws the building again with straight floors, so steps go, and so do the windows and balconies of single floors.
- Undo and Redo work for every step.
- Every floor stays in one piece, at least 400 sq ft, and on the floor under it. Setbacks here are shapes made by hand. The plan has none.
- **See it from the street** goes down in front of the building while it is being shaped, in the Render look (the user, 2026-12-22). Every change shows there right away: floors, uses, windows, balconies and the style. A tap on the building picks a floor. Walls are moved from above. **Go back up** returns to the close view, and **Done** stays on the street. The place to stand is picked for its view: across from a wall with a street in front of it, with few trees in the way and no neighbor in front of an end of the wall, and far enough back to see it from the shops to the roof. Where the street is too narrow for that, it is further along the street, and what still does not fit is cut off as much at the sidewalk as at the roof (2026-12-23). On the street, the same button on a card starts right where one stands.

### A parking deck, level by level

**Modify parking design details** on the card of a deck does the same for its levels (the user, 2026-12-25).

- **Pick levels, pull a wall, add a level or take one out**, in the same way as the floors of a building. A deck keeps at least one level here. With none it is a paved lot, on its card.
- **The number of spaces follows** in the panel and beside the handle while a side is pulled, by the same rate as before: the parking area of all levels over 681 sq ft, or over the deck's own rate when the model has a count for it.
- **Where a level steps back**, the part that is open has its own spaces, cars and wall. Where one is pushed out, it has a slab under it.
- **What stands on the roof stays there.** A side stops before it would go out from under a building.
- **The ramp** goes through all levels, so it is only drawn where there is room for it on each of them.
- The two-level deck of the Blender model is drawn as one tall level. Once a level of it is changed it has two, at the same height.

## What the floors are for

Each floor of a building is for **Shops**, **Homes**, **Offices** or **Parking** (the user, 2026-12-23). A building with a parking floor is still a building, and whole parking decks have no uses.

- **Every building has uses from the start**, so nobody has to turn on shops one by one (the user, 2026-12-24). The ground floor is shops and everything else is homes. Nothing is saved for that. T3 buildings are drawn with shop fronts too, so they count as shops on the ground floor until Shops is taken off.
- **Ground floor uses** on the card are three checkboxes that always show: **Shops**, **Parking F1** and **Parking F2** (the user's layout, 2026-12-24). They go from the ground up. With Shops, the parking is on floors 2 and 3, and without it on floors 1 and 2. With none of them, the whole building is homes or offices. F2 brings F1 along. The building keeps its number of floors, and parking needs a floor over it, so a box is gray where there are too few. Each tick is one step for Undo, and a use that was picked for a floor above stays.
- **Two parking floors at most** in one building (the user, 2026-12-24), on the card and up close. Where a third one would come from a new floor or a merge, that floor goes with the type instead.
- **Use** on the card says what a building is for, other than its shops and parking: **Homes** or **Offices** (the user, 2026-12-25). It is apart from the **Style**: changing one never changes the other. It says Mixed where floors have a use of their own, and a pick there gives all of them the same.
- **Boards from before 2026-12-25** had one menu for both, where Glass office made the floors offices and Apartments took the shops off the ground. They open with the same uses and the same look. From the next pick on, the two are apart there too.
- **For one floor at a time**, pick floors in Shape the floors and then their use, for one floor, one and all above it, or all. **As the building** gives a floor back to the Use on the card.
- **Heights.** A parking floor is 11.4 ft high, like a new level of a deck, and everything above moves with it. With another use it gets back the height it had. The other uses change no height. A building in T4 with one level of parking goes from 48.8 to 48.6 ft.
- **Parking floors count** toward the most floors of the zone.
- **From outside**, a floor of shops has the shop fronts of the building's style, or those of Common where a style has none, like Balconies. Shops above the ground have the same windows and no doors. Homes and offices have the windows of the style, on the ground floor too. A parking floor has a front that hides the cars, on the ground too, with one opening where cars drive in. White mass and the colors of zones and uses show a plain low wall in place of it. In an export the depth picture leaves the front out, as it does for decks.
- **Parking style** is on the card of every building with a parking floor (the user, 2026-12-25). It starts with **Match building**, and the others are Metal panels, Plants, Brick and Wood fins, as on a deck.
- **Match building** goes on with the walls of the building, in its own color and material, as columns and beams. There is a column every two windows, so the openings are about 15 to 19 ft wide and read as parking, not as another floor of rooms. In Townhouses each house keeps its own color. Under each opening the wall is solid up to 3.5 ft, set back a little from the columns, with a stone sill where the windows have one.
- **Slats** fill the openings: **Horizontal**, **Vertical** or **Angled**, picked on the card (the user, 2026-12-25). Each slat goes in and back out again, so no straight line gets through and the cars stay hidden, while air goes around. They are the same in every parking floor of a building.
- **Each parking floor can have its own style.** With two of them, the card has a menu for Parking F1, one for Parking F2, and **All floors**, which gives both the same. It says Mixed while they differ.
- **Earlier match.** Before 2026-12-25 matching parking had the windows of the building with a screen in each. A board that was saved with it keeps that look, on buildings and on decks, until a style is picked there. Picking one floor leaves the other as it was. The earlier look lets in less air, and the card says how much and that a real one would need fans. It can't be picked again.
- **Ramps are not drawn.** The plan does not say where cars go up, so the card says "Ramp not drawn. Spaces are approximate."

### Where cars drive in

- **One opening.** A deck, and a building with parking on the ground floor, has one opening for cars, with a frame of the same material and a dark inside. It is level with the sidewalk, which goes straight on in front of it. Nothing else on the ground level is open to view.
- **Its place.** It starts in the middle of a wall on the narrowest street that the block touches, because the plan counts no cars. Merrick Ave and Sunrise Hwy come last. It fits between the windows, and keeps clear of corners.
- **Drag the car** beside the opening to move it along the wall, or to another wall on a street. The arrow keys do the same: left and right along the wall, up and down to the next wall. It is saved with the board, undo takes it back, and it goes along when the building moves. The card names the street.
- **Some have none.** With shops on the ground and parking above them, the plan has no place for one, so none is drawn. The same goes for a building with no wall on a street that is long enough, and its card says so.
- **Color floors by use** on the Display tab shows them in the colors of land use maps, with a legend: red shops, yellow homes, blue offices and gray parking. The first three were checked for color blindness, in light and dark mode. Whole decks have the color of parking there. The colors stay out of an export, and picking one of the three looks turns them off.
- **What it adds up to** is on the card and on the Build tab: the floor area for each use, and the parking spaces. Each number is rounded to a sq ft, and the floor area is what they add up to. The spaces inside buildings are also in the parking of the whole board.
- **Homes are counted** once their average size is typed on the Build tab. It is blank until then, and only the floor area for homes shows. The count is the floor area for homes in each building divided by that size, in whole homes. That area has the halls and stairs in it, so the count can run high.
- Uses stay with a building when it is moved, cut, pulled, filled to its lot, or turned into parking and back. A new floor has the use of the floor it copies. In a merge the uses that were picked for the first building win, and where it has none the ones picked for the other stay.

## Design a park

**Modify park design details** on the card of any park goes up close to it, like the shaping of a building (the user, 2026-12-22).

- **A park is one of four types, never a mix** (the user, 2026-12-27). The type is picked in the menu on its card, and another one starts over with its own things.
  - **Park:** lawns and trees, with curved paths that meet at the fountain, or else at the gazebo.
  - **Plaza:** paved all over, with trees in round beds, a fountain and benches.
  - **Arboretum:** a loop path between trees of many sizes, with a gazebo. A large one has a smaller loop inside.
  - **Trails:** two narrow paths that wind and cross in a thick stand of trees, and three in a large one.
- **Five checkboxes** say what is in it: **Trees**, **Paths**, **Benches**, **Fountain** and **Gazebo**. In a plaza, Paths is called Paving. What there is no room for is off, and a note says so. A park under 16,000 sq ft starts with a fountain or a gazebo, not both.
- **Everything finds its own place.** The paths curve and stay inside the park. Trees, benches, the fountain and the gazebo go on open ground, off the paths and the buildings. **Shuffle the layout** puts all of it in other places. The places come from one number that is saved with the park, so it is the same after a reload, and taking one thing out does not move the paths.
- **The parks of the plan keep their look** until something is changed. The first thing that is added brings the curved paths along. A board that was saved before this keeps the straight paths of its parks too.
- **The main park and the square west of the station** keep the paths and the layout of the Blender design, so they have no other type and no shuffle. They can get benches, a gazebo and a fountain, and lose their trees.
- **A tap on the park moves the fountain.** It keeps off stairs, slopes, walls, buildings that stay and the edge of the park, and says so where it does not fit. Trees that would hang over it go, and come back when it leaves.
- It is the fountain the user drew in their Blender design, in the square west of the station, 35 ft across. A park with no room for it gets the same one at 0.7 or 0.45 of the size. The drawn one can be taken out and put back too.
- **Stand in the park** goes down to eye height in front of the fountain or the gazebo, with no lamp or bench right in front of the eyes. The main park is on raised ground, and one stands up there.
- All of it is saved with the board, and Undo takes it back. A park that is cut keeps its fountain and its gazebo on the biggest part.

## What stays

- **The main park is protected.** It is the green lot marked Park in the regulating plan, just north of the station and east of Merrick Ave. Nothing is placed on it, moved over it or cut into it. **Main park** on the Display tab turns it off and on. Off turns it into a lot like any other, and so does **Clear** on its card, with a question first. On, **Restore main park** and Back to the plan bring it back exactly as drawn. Undo works for all of them.
- **The main park fills its lot.** The Blender drawing of the park, with its paths, lawns and trees, was smaller than the plan's lot and left a band along the north and the west bare. It is stretched to the lot, 1.10 times as wide and 1.15 times as deep, from its corner at the station, which stays where it was. A thin edge that the stretched drawing still leaves open is lawn.
- **The lot behind the school is protected** (the user, 2026-12-22): it has the ball fields and the playground. It is called School fields. Nothing is placed on it, moved over it or cut into it, its lines don't move, and its zone can't be changed. The second ball field, north of it, is protected the same way (the user, 2026-12-22). It lies on four house lots, which stay T2. The house lots west of it are not protected.
- **Six buildings of the town can't be changed** (the user, 2026-12-27): the school, the clinic, the two churches, the firehouse and the library. Their lots stay as they are too: no building, parking or park on them, no other zone, and no cut, merge or moved line. The card says so. A saved board where something was already built over one of them still opens the same, and there the lot is free. The plain building next to the church, on a T3 lot, can be replaced like any other.
- **They look like the real ones** (the user, 2026-12-27), after pictures the user sent. They are shaped in code, in `src/look/landmarks.js`, on the outlines from the Blender design. How wide a window is or where a chimney stands is read off a picture, not measured. No picture is in the app. In white mass, zone colors and line drawings only their shapes show.
  - The school has flat roofs, about 41 ft high at the entrance, where the Blender model has gables of 45 to 47 ft and a small tower up to 60.7 ft. The model has no low wing at the back, so that part of the picture is left out.
  - The brick church has its steeple in the middle of the front and not at the corner, with the same top at 88.7 ft. Its ridges are at 41 to 42 ft and were at 50. The white church has a tower with a copper cap up to 65 ft, where the model stopped at 40.
  - There was no picture of the firehouse or of the building next to the church. They have a brick front with doors for the engines, and a plain front in the way of the buildings around it.
- **Other public lots are not built on** until they get another zone, on the card or with paint.
- **House lots stay T2** (the user, 2026-12-21). Their zone can't be changed, no other lot is painted T2, and a T2 lot only becomes one with another T2 lot. Their houses stay until something is built over them, which a height for T2 in the rules allows. In the zone colors T2 is green with yellow stripes, between T1 and T3.
- **The card is called after the address** that its lot has today, with the ZIP code, like 50 Merrick Ave, 11566, or else after the street it faces, two of them at a corner (the user, 2026-12-23). Streets and addresses are the real ones from OpenStreetMap, so nothing is made up: a new building has no address of its own yet, and shows the one that is there now. A lot faces a street when a side of at least 10 ft is on the street edge. Where a lot has more than one address, it is the middle one on the street it faces. Many streets have two sets of numbers, so the same shop can be 42 and 2171 Merrick Ave, and the card takes the set that street has more of. What has neither an address nor a street with a name is still called by its zone, like Building, T4.
- **Parking decks are gray**, like concrete, on the board and in the legend (the user, 2026-12-23). In white mass they are white, and in zone color they have the color of their zone.
- **Each deck has a facade**, picked on its card (the user, 2026-12-25): **Brick**, **Wood fins**, **Plants**, **Metal panels** or **Match neighbors**. Every deck starts with brick, like the buildings beside it. The first four hide the cars from the sidewalk, on the ground level too, and still let air through: tilted blades between the brick posts and behind the plants, wood fins in pairs that point at each other, and two sheets of metal with their slots offset. Match neighbors takes the walls of the closest building on the block, with wide openings and slats as in Parking style, or brick where the block has none. Each level has a solid base 3.5 ft high, so no headlight shines out, and so does the roof when cars park there. That wall stands above the height on the card, like the low walls around the roofs of buildings (the user, 2026-12-25). The slabs step back to make room, so no deck gets wider, and no height, level or parking space changes. It is saved with the board, undo takes it back, a cut gives it to every part, a merge keeps the one of the first deck, and a deck that was a building in between gets it back. White mass and the colors of zones and uses do not show it, and neither does a deck while it is dragged.
- **Parking spaces are painted** on every level of a deck and on paved lots, 9 by 18 ft with aisles of at least 20 ft, clear of the ramp and of what stands on the roof. They are a picture, not a count: the number of spaces comes from the area, as before. More fit in the picture than are counted, because it leaves no room for stairs, and none for a ramp where the plan has none.
- **A place keeps its name while it is that place.** School, Police, Fire dept and the other named lots are called so on their card, and in the zone colors their name stands in the middle of the biggest lot that is still that place. A part given a zone that is built on, like T5, is an open lot with no name, and the name comes back with the zone.
- **T1 is named in the legend** in plain green, so the transect reads from T5 to T1. No lot on the board is T1, and it can't be picked.
- **One small building on a lot makes room** for a new one when together less than half of the lot is covered. Anything bigger stays. Four lots with a rule stay open for that reason. One of the buildings, west of Merrick Ave, stands on two of them.
- **The whole school stands on the School lot** (the user, 2026-12-22). In the plan its north wing runs over four T3 lots on Merrick Ave and the corner of a T2 lot. The School lot grew to 4 ft around the wing. The four T3 lots keep their front on the avenue, about 37 ft wide and 35 ft deep each, the T2 lot is 1,663 sq ft smaller, and the T3 lot north of the school took in the strip behind it. No lot was added or taken out, so saved boards still fit. Until then the school was cut off at its lot line.
- **Houses, trees and buildings that stay** go where something is built over them and come back when it leaves.
- **A lot that is a park gets trees**, on its open ground, off its houses and the buildings that stay, and between the trees already there. They are as far apart, and as big, as the trees in the main park, half that distance in from the lot's sides, or in one row down the middle of a narrow lot. Another zone takes them away again. The main park keeps its own. A park with a type has trees of its own instead. See Design a park.

## The rules

The table on the Zones tab has the least floors, the most floors and what a new block starts with, for each zone. A blank one has no number in the plan, and none is made up, so those lots stay open.

- **Gray numbers are the user's own**, not from the plan (the user's layout, 2026-12-22): commercial 1 to 8 floors and 2 to start with, parking 0 to 6 levels. They hold for what is put there by hand, and do not fill the lots by themselves. A number typed over them does.
- **T2 has nothing to set**, because its lots keep their houses.

- **Plain blocks follow the table right away**, and so do lots whose zone changes. Floors set by hand stay, within the zone's numbers.
- **Hold buildings to the rules** keeps floors within the zone's numbers. Switched off, any number up to 99 can be set. That is a guard against slips, not a limit from the plan.

## The town life

All of this is a look. It counts for nothing, and **Cars, people and trains** on the Display tab switches it off. None of it is in an export, but for the lamps in the render of the Render look. It holds still where the device asks for less motion.

- **Cars** are drawn in two ways. The map from above keeps its simple, bright ones. The street and the Render look have six bodies made in code: a sedan, a hatchback, an SUV, a pickup, a van and a bus, with a side profile, wheel arches, curved glass and turning wheels. The paint is what one sees every day: white, silver, gray, black, dark blue and now and then a dark red. Paint and glass mirror the sky, and at night the street lamps and the shops. Close by they are round, and further off they have fewer faces. Under each is a dark soft shade, and in the sun a shadow. The number plates are empty.
- **Trees** are drawn in two ways as well. The map from above keeps its simple ones. The street and the Render look have four shapes made in code: round like a maple, taller like a linden, wide like an oak and open like a honey locust. Each tree differs a little in height, width, lean and green. It goes by the place where it stands, so it is the same after a reload. No tree moves, and none is added or left out. They do not stand for real trees.
- **110 cars and buses** keep to the right lanes, keep their distance, turn, and stop for red where bigger streets meet. They come in and leave at the edge of the board. The lanes come from the middle and the width of the design's own streets, measured to the tightest place between the curbs, so no wheel goes over a curb or a bump out. Sunrise Hwy has three lanes each way and every other street one. A car only drives into a crossing when its way through is free and there is room for it on the far side.
- **Street lamps, traffic lights and signs.** A lamp about every 80 ft on the wider streets, a traffic light for each way in where the cars stop for red, in step with the cars, and a stop sign where a street meets one that runs on past it and there is no light. The cars stand still at it. Merrick Ave and Sunrise Hwy have their names on the lights and the signs. The other streets have none, because their names are not in the plan. Where all of them stand is a look, not a survey.
- **The playground** behind the school is a drawing on the one patch today's map has there, 85 by 47 ft.
- **420 people** walk on the real sidewalks, more of them near the station, and cross at the corners. On the wide streets they wait for the light. They show when one zooms in, and on the street. Some stand on the platform, in the parks and around the fountains. In a park with a type, some walk on its paths and stand near its benches, and small lamps stand along the paths.
  - They come in eight outlines: a long coat, a jacket with a case, a dress, a skirt with a tote, a hooded top with a backpack, a padded jacket with a knit hat, a coat with a belt, and short sleeves with shorts. Their clothes are gray, navy, tan and olive, with a few warm ones. They have no faces and no fingers, on purpose. Who looks how is always the same.
  - They walk with bent knees and small swings of their arms. The foot on the ground stays where it is, and a coat or a dress goes along with the legs. At a corner they turn and walk around it. Those who stand rest on one leg, look at a phone or talk.
  - In the Render look each has a shadow away from the sun, only where the sun gets to the ground.
  - Those within 75 ft on the street are drawn with round bodies, those further away and the ones on the map with fewer faces, and those out of sight not at all.
- **Water** falls in the fountains, from 12 jets at the top and over the edge of the bowl.
- **A train** stops at the station, from each side in turn, on the two tracks of the model.
- **Parked cars** stand on the open levels of the parking and on paved lots, with their wheels on the floor, in about half of the painted spaces. The count of spaces does not come from them.
- **Balconies, shop signs, awnings and roofs.** The common style has them on some buildings, the Balconies style at every window, and the others none until some floors get them in Shape the floors. Signs and awnings are on the street side of shops in T5, T5 and commercial, T4 and commercial lots. The names on the signs are plain made-up trades, no real shops. A balcony keeps clear of the building next door. They are left out of the lines and the depth of an export.
- **Sound** is off until it is switched on: wind and birds from above, and the street, steps and the train when one stands on it. There, the three closest cars are heard one by one, louder as they come closer, on the side they come from. It is made in the browser from noise and tones.
- In the Render look they are drawn over the finished still picture, hidden behind what stands in front of them, so the picture stays sharp while the town moves.

## The Blender design

**Load Blender design** puts the modeled buildings on the board in place of the plain blocks, as they were drawn. They were made before the lots were fitted to the sidewalks, so most of them stand over lot lines and some over a sidewalk. `tools/check_fit.py` lists each one. What stood on the main park is cut back while the park is there. Override changes, apply core zone rules brings the plain blocks back.

## Around the board, and its textures

- **The suburb goes on past the edge of the board** and fades away (the user, 2026-12-26). Every street that gets to the edge runs on straight, side streets fill in between them, and the train keeps its tracks. Houses and trees of the sizes on the board stand along them.
  - **It is a picture, not the real map.** No street, house or tree out there stands for a real one. None of it can be picked, and none of it counts in a number.
  - It is on the map, in the Render look and on the street, where one now looks into more streets at the edge. On **Today** it is not there, because that shows the real streets. Its trees go with the Trees switch.
  - An export has it in the render, as it is on the screen, and not in the lines and the depth.
- **The surfaces on the map have soft textures** (the user, 2026-12-26, and on every surface since 2026-12-27): grass, asphalt, the slabs of the sidewalks, brick pavers, bare ground, shingles, siding and flat roofs, with green roofs like the grass, and also the decks, brick, plaster, concrete, wood and metal, leaves and bark. The specks are half as many as at first, and the soft clouds between them half as strong (the user, 2026-12-27). They are made in code from one small pattern, with no picture files, and they keep their real size at every zoom.
  - White mass, zone colors, floors by use and the screen where one building is shaped stay plain, so they are easy to read.
- **The trees on the map** have a crown of many lumps under one smooth skin, like a surface drawn with curves (the user, 2026-12-27). It is darker in the dips, has bunches of leaves, and sits on a round trunk that gets wider at the ground. There are three shapes. Their places and sizes are the same. Seen from far out, where a crown is less than about 18 px wide, the same skin has fewer corners. The suburb has a lighter version of them for 700 ft past the board, and plain round ones beyond.
- **It stays quick.** What is hidden behind something else is no longer worked out, and the trees take less work. So the map as it opens takes no longer to draw than before, and the whole board only a little longer. The finer trees and the textures of 2026-12-27 add about half a thousandth of a second to a picture close to Merrick Ave. The smooth trees of the same day add 0.1 to 0.4 thousandths more on the map, and nothing one could measure on the street.
- **The settings:** how the suburb fades, how far it goes and how its streets are laid out is at the top of `src/layout/suburb.js`. How strong each texture is, is at the top of `src/scene/grain.js`, and how many specks there are is at the top of `src/look/pattern.js`.

## The time of day

One day and one time for the whole app (the user, 2026-12-25). The card under the panel sets both, on the map and on the street, and it is the only place for them. The map, the street and Export view all have the light of that time, and it stays when one goes down to the street or comes back up. The app starts at September 22, 3 pm, and the last time that was picked is kept in that browser. Undo and Copy board leave it alone.

- **Days**: June 21, September 22 and December 21.
- **The time** is a list of the 24 hours. It always shows the time that is set, also when that came from the slider, one of the buttons or the day that is played. A time between two hours, like 7:05 pm, has a line of its own in the list while it is set (the user, 2026-12-25).
- **The slider** covers all 24 hours, in steps of 5 minutes. Its colors show when the sun rises and sets on that day.
- **Five times to jump to** go by the sun of that day. Sunrise is when it comes up. Day is when it is highest. Golden hour is when it is 14 degrees over the horizon, before it sets. It was 6 until 2026-12-26, but then hardly any sun got down to the streets. Dusk is when it is 3 degrees under it. Night is the first time that is fully dark.
- **Play the day** runs the shadows from sunrise to sunset in 20 seconds, then goes back to the time from before. Moving the slider stops it there.
- **The shadows on the map** come from the real sun for that day and time, the same sun as in the Render look. How bright the map is, is a look: a low sun leaves more light in the shade, so the model stays easy to read.
- **Night** fades in from sunset until the sun is 6 degrees under the horizon, by the same rule on the map and on the street. Then nothing has a shadow of the sun. The map has its night colors with lit windows. The street and the Render look have a night of their own, below. There it gets dark a little faster after sunset, so Dusk is a blue hour.
- **Light or dark panels** are a setting of their own: Light, Dark or Match device, under **Interface** on the Display tab. It changes panels, text and buttons, and never the town.

## The street and the Render look

- **Street** at the bottom left puts the camera on a sidewalk that is tapped, at an eye height of 5.5 ft, the user's number for everyone. A tap on a road starts on the nearest sidewalk or crosswalk (the user, 2026-12-25). Until the tap, the streets and sidewalks are lit up, and a target follows the mouse and shows where one would stand. A height typed on the Display tab is kept in that browser, and an empty field goes back to 5.5. Drag to look around, tap the ground to walk there, or use the arrow keys. A tap on a building picks it, and its card works from here too. One can also walk into a park from the sidewalk.
- **The lens on the street is 55 degrees** from top to bottom, and the one of the map is 32 (the user, 2026-12-25). It was picked from pictures with 50, 55 and 60: wide enough to see the cars that come, and not so wide that the buildings at the sides look bent. In a window more than about 1.9 times as wide as high it is less, so it never goes past 90 degrees from side to side. `camera.txt` in an export has the lens of its picture.
- **Cars stop for whoever stands in the road** (the user, 2026-12-25). One can walk off the sidewalk. The cars in that lane slow down and wait about 14 ft away, and the ones behind them wait too. When the lane is free again they go on. If one steps out right in front of a car, it stops at once. One can't walk into a car, and people on the sidewalk walk around.
- **The Render look** comes on by itself on the street and can be switched on from above: asphalt, concrete, grass, brick and plaster, shops on the ground floor and concrete decks. The light is that of the day and the time that are set.
- **Its blocks have faces.** A building has a row of windows on every floor above the ground, spaced evenly along each wall. They are painted on, with the glass set back, so no height or footprint moves. A parking deck has its facade around every level, and is dark inside. Its floors are darker than the concrete, so the white lines show. The faces follow every change of a block. The usual view has painted fronts with the same windows, in brighter colors. The white look and the colors of zones and uses stay plain massing.
- **The ground floor has shops.** Between the openings stands front wall, in the brick or plaster of the building, with a stone beam over each opening. Under a shop window the wall goes up to the height of a bench, with a stone ledge to sit on. There is one wood door for about every three windows, and each opening is under a window of the floor above. The shops are cut into the block, so nothing goes past its outline. A building in a style with shops has them on all its sides, because the plan does not say what is on a ground floor. A ground floor that is set to another use has none. Near a corner a door moves to the next window of its shop. A wall with room for one window has no door, and a part thinner than a ledge stays closed.
- **Each building has a style**, picked on its card under Style. White mass and the colors of zones and uses do not show it. Every building starts with Common, and parking always has it. The style is saved with the board, undo takes it back, a cut gives it to every part, a merge keeps the one of the building it started from, and a plain block keeps it when its lot changes. None of them changes a height, a footprint or what the floors are for.
  - **Common**: the windows and shops above, in brick and plaster colors that buildings take turns with.
  - **Townhouses**, after the Coffee North townhomes in the renders: each wall is cut into house fronts of two tall windows, every front in its own color of brick or plaster, with a line where two meet. Each front has a shop with a narrower door.
  - **Glass**, after the curved office in the renders: a band of glass across every floor, with mullions and a thin strip at each floor line. The ground floor is glass from the sidewalk up, with glass doors as wide as the glass beside them, and no ledge.
  - **Balconies**: the windows and colors of Common, with a balcony at every window. It was called Apartments.
  - **Stucco** (the user asked for it, 2026-12-25): smooth walls in sand, clay, off white or sage, with a light band at every floor and tall windows with a light sill.
  - **Modern brick** (the user asked for it, 2026-12-25): long thin bricks in charcoal, dark brown or pale gray, and big windows with dark frames, far behind the wall and with no sill. The shops are glass from the sidewalk up, with glass doors.
  - The colors and sizes of the last two are not from the renders or from a real building. They were picked to look right on this board.
- **The night** (the user asked for it, 2026-12-26). All of it is a look, set by eye. No lamp, window or sign stands for a real one.
  - **Lamps light the ground**: a warm pool under each, a soft glow at its head and a faint light in the air. The parks have small lamps along their lawns, their paving and the way down to the station, about every 34 ft in the main park, never in the middle of a lawn, a path or a plaza, and lamps hang over the platform and in the open hall under the main park. In the Render look the lamps stay when the town life is off.
  - **Trees** catch the light of the lamps under and beside them.
  - **Windows**: some are lit and some are not, warmer or cooler, brighter or dimmer. How many differs by building, and homes and offices have their own share. It goes by the number of the building, so it is the same after a reload.
  - **Shops** are the brightest thing on the street. Behind the glass is a painted room with lamps, shelves and a counter, and its light falls on the sidewalk.
  - **Parking** has a dim warm light on its ceilings, which shows between the screens. The cars inside stay dark.
  - **Cars and trains** have headlights that light the road, red tail lights that get brighter when a car brakes, and lit train windows. Parked cars have no lights on.
  - Each surface works out the light of the lamps around it, so hundreds of them cost little. That light has no shadows. Only the sun has them.
  - Under the lawn of the main park the ceiling and the walls are concrete. From above and in the lines of an export they are as they were.
- **The air and the light** (the user asked for it, 2026-12-26). All of it is a look, set by eye, and only the street and the Render look have it.
  - **Haze** gets thicker with distance and takes the color of the sky behind it. Seen from above there is about a fifth of it, and it starts behind the middle of the view, so the plan stays clear.
  - **A low sun** is warm, with long soft shadows. It shines through the leaves, and some of its light streams past what stands in front of it.
  - **A soft glow** lies around lamps, signs and lit windows, and around the sun.
  - **The colors** shift a little with the time of day, and the corners of the picture are a little darker.
  - An export has all of it in the render, as it is on the screen, and none of it in the lines and the depth.
- **The ground and the trees** (the user asked for it, 2026-12-26). All of it is a look, set by eye, and only the street and the Render look have it. No patch, crack or cover stands for a real one.
  - **The streets** have faint tracks of tires with a line of oil between them, patches with a sealed edge, cracks that were filled, manhole covers and dirt along the curb.
  - **The sidewalks** have a line between the curb and the slabs, slabs that are a little newer or older, wider joints every 20 ft, dirt in the joints, hairline cracks and old gum. Painted lines are a little worn.
  - **Around the trees** is soil in the sidewalk and mulch on the grass. The lawns have dry spots, clover, blades from close by and a few leaves.
  - **Leaves** are drawn one by one. Those at the edge are light and those inside are dark, and the sun comes through them.
  - The marks go by where the lanes and the curbs run, so they are the same after a reload. An export has them in the render. Its lines and depth have the trees with the same height, width and lean, and none of the wear.
- **All settings of the air are in one file**, `src/look/air.js`, for four times of the day: day, golden hour, dusk and night. In between, it goes from one to the next by the height of the sun.
- **All settings of the night are in one file**, `src/look/night.js`: how bright and warm each kind of light is, how far it reaches and how many windows are lit.
- **All settings of the faces are in one file**, `src/look/facade.js`, in ft: the spacing, size, sill, depth and frames of the windows, the walls, ledges, beams and doors of the shops, and the slabs, posts, solid bases and facades of the decks. Each style has its own, with the screens of its parking floors. `styleOf` is the one place that says which block has which, and `facadeOf` the same for what is around parking. They are set by eye from the renders.
- **It stays quick.** While the view moves, one picture is drawn each time. When it holds still, 144 are laid over each other in about two and a half seconds, each with the sun and the sky from a slightly other point. That makes soft shadows, corners that darken because less sky reaches them, and smooth edges. Then it stops.
- **All its colors are in one file**, `src/look/palette.js`, the house fronts of townhouses and the strips of the office too. They are muted until a color scheme is picked.
- **Export view** saves one zip file with four files of the same size from the same camera: `render.png`, `lines.png` (edges only, on white), `depth.png` (near is white) and `camera.txt` with the latitude, longitude, height above the ground, direction and lens. What is picked, the labels, the lot lines and the colors of zones and uses stay out of it. From the Render look, the render has the windows, the shops, and the facades and painted spaces of the decks. The render has the light of the time that is set, and at night the lamps, the lit windows and the light of the shops, without cars and people. `camera.txt` says the day, the time and where the sun is. The lines have the big parts of the facades, such as posts, planters, panels and the opening for cars, and the depth is of the plain massing, without the wall around a roof with cars. The time changes neither.

Undo steps back one change at a time, and Redo makes it again, until something new is changed. Changes are kept in this browser and never reach the Blender file. **Copy board** puts them on the clipboard as text, the same text the browser keeps, so a board can be sent in a message and opened in another browser. They are dropped if the design data changes. Layouts from earlier versions open in the version they were made in: https://joshdataresources.github.io/merrick-lab/plain-blocks/ (on the plain blocks of the plan, until the board opened with the user's layout, 2026-12-21), https://joshdataresources.github.io/merrick-lab/one-board/ (the one board until the school kept to its lot, 2026-12-20, which numbered the blocks another way), https://joshdataresources.github.io/merrick-lab/two-views/ (until 2026-12-20) and https://joshdataresources.github.io/merrick-lab/before/ (before 2026-12-19).

## Run it

- `npm install`, then `npm run dev`
- `npm run build` makes one shareable file: `dist/merrick-lab.html`
- `npm run check` builds, then runs the unit and smoke tests. The smoke tests draw with the graphics card on a Mac, in under a minute, and `SOFT=1` makes them use the processor instead
- A push to `main` builds it, runs the unit tests and updates the web page (`.github/workflows/pages.yml`)

## Where the numbers come from

| What | Value | Source |
| --- | --- | --- |
| Houses, roofs, trees, streets, station | as drawn | the Rhino model |
| Street names and today's addresses | 64 names, 1,001 addresses, ZIP code 11566 | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), Open Database License, read on 2026-12-23 |
| Walking | 3 mph along the streets, from the station label | Hub Massing Lab speed, model streets |
| Design buildings, floors, decks, parking spaces, transect zones | heights and floors as drawn, outlines as simple boxes | `Merrick-Working-Model.blend` |
| Floors in each zone | T5 6 to 8, T4 4 to 6, T3 2 to 3 | the transect slide of the user's "Merrick TOD, node to place" slides (spring 2026) |
| What a new building starts with | 6 floors in T5, 4 in T4, 3 in T3 | the building drawings per zone in the same slides |
| The block that is striped in the plan | T5's numbers | the plan stripes it in T5 and commercial, and only T5 has a height. It can be changed in the table |
| Commercial lots | 1 to 8 floors, 2 to start with | the user's own numbers in their layout (2026-12-22), shown in gray |
| Parking | 0 to 6 levels | the user's own numbers in their layout (2026-12-22), shown in gray |
| Paths in a park | 8 ft wide in a park, 6 in an arboretum and 5 on trails, a quarter less under 16,000 sq ft, and 9 ft for the straight ones of before | a look, set by eye |
| Gazebo and benches in a park | 18 ft across, or 0.75 of that, and 6 ft long | a look, set by eye |
| How the four types of parks are laid out | how far apart the trees are, how many benches, beds and gates, how much the paths wind | a look, set by eye, in `src/layout/parks.js` |
| New decks | 2 levels | "two-story decks" in the same slides |
| Lots, zones and the line around the transect | 628 lots | the user's regulating plan, `RegulatingPlans.svg` (2026-12-19). It was 624 until 2026-12-20. Where a lot of the plan runs across a street or a driveway of the design, its parts are lots of their own now |
| Main park | 116,342 sq ft | the plan's Park lot, fitted to the sidewalks. Picked by the user on 2026-12-20 |
| How the main park fills its lot | stretched 1.10 wide and 1.15 deep | the size of the lot over the size of the drawing on it. The user asked that it take up its lot (2026-12-20) |
| Trees on a park | 42.7 ft apart, the sizes of its 21 trees in turn | the trees in the main park: the middle distance from each one to its nearest neighbor (36.7 ft as drawn, before the stretch) |
| Shapes, lines and gaps of the town life | speeds, colors, clothes and counts | a look, set by eye. The settings of the people are at the top of `gait.js` and in `figures.js`, those of the cars in `carbodies.js` for their shapes and paints and at the top of `fleet.js` for what they mirror, and those of the ground and the trees at the top of `wear.js`, `ground.js` and `growth.js`. Only the walking speed is Hub Massing Lab's 3 mph, a little faster or slower for each person |
| How far apart two buildings can be merged | 60 ft | a tool setting, picked on 2026-12-22 because 15 ft was too little for blocks that were made smaller |
| Fountain | 35 ft across, or 0.7 or 0.45 of that, with 5 ft of paving around it | the size of the one drawn in the Blender design. The smaller sizes and the paving are a look |
| Eye height on the street | 5.5 ft | the user, 2026-12-20, for everyone |
| Lens | 32 degrees from top to bottom on the map, 55 on the street | picked by eye from 50, 55 and 60 (2026-12-25) |
| Ramp opening in a plain deck | 29 by 192 ft | the size of the opening in the Blender model's two-level deck (the user, 2026-12-20). Only where it fits. Smaller decks have none |
| Setbacks | none | the plan and the rules have no number for them |
| Opening for cars | 24 ft wide, or 14 ft for one lane where a wall is too short for that | inside the range of the [City of Kitchener's guide](https://www.kitchener.ca/media/fpgf0ttm/dsd_plan_ud_10_parking_structures.pdf) for parking structures, page C-2: 6.1 to 9.1 m (20 to 30 ft) for two lanes and 3.66 to 4.57 m (12 to 15 ft) for one, level with the sidewalk. Read on 2026-12-25. No number of the Town of Hempstead was found, so this is not a rule of the town |
| Latitude and longitude | Merrick station is at 40.663769, -73.550709 | [Wikipedia](https://en.wikipedia.org/wiki/Merrick_station), read on 2026-12-20, tied to the station marker in the Rhino model. One point sets the place, and the model's north is taken as true north |
| The sun | by day, time and latitude | NOAA's published formulas. Fully dark is when it is 6 degrees under the horizon, the end of civil twilight |
| Floors added on a one-floor building | 11.6 ft | the middle height of all upper floors in the Blender model. On taller buildings a new floor is as tall as the one it copies |
| Ground floor of a new building | 14 ft | the middle height of all ground floors in the Blender model. The slides say 12 ft, and 45 ft for 4 floors. The model's heights are used so new buildings line up with the ones beside them |
| Parking levels added | 11.4 ft | the middle height of all levels in the two four-level decks in the Blender model. On taller decks a new level is as tall as the one it copies. A parking floor in a building has this height too |
| Parking area | outline times levels | measured on the boxes. The two-level deck counts its open roof |
| Parking spaces, as drawn | 367 in the two-level deck, 252 in the deck with homes, 94 in the courtyard, 18 in the west annex, 13 at the firehouse, 38 at the office | the Blender model. It gives a count for the two-level deck. The others are the stalls between its painted lines. Counted the same way, the open level of the two-level deck has 180, and the model says 181 |
| Parking spaces, rough | 681 sq ft for each space, shown as "about", to the nearest 5 | the two-level deck: 249,818 sq ft on two levels and 367 spaces (picked by the user, 2026-12-16). Used for new parking, for parking floors in buildings, and for the long garage, which has no painted stalls. It comes from a big deck, so it runs high for the small floors of a building. Parking with a count keeps its own rate when it is changed. All counted parking in the model together comes to 698 sq ft for each space |
| Average size of a home | not set | the user types it on the Build tab. Without it no homes are counted |
| Parking near the train today | 1,600 spaces | the user's count (2026-12-16). Compared with all parking on the board |
| What a new building on the parks starts with | 3 floors | the plan has no height for parks, so this is the start for its house lots (T3). Any number can be set |
| Where the design sits on the real map | turned 17.08 degrees, not stretched | best fit between its houses and the same houses in the Rhino model. 582 of 790 land within 15 ft. On OpenStreetMap, Sunrise Hwy is turned 16.7 degrees, so true north on the compass is right to within about half a degree |

## Choices made

- **Simple boxes in the Blender design.** Corner detail belongs in a dynamic massing tool (the user, 2026-12-15). So cut corners are squared, window bays and jogs up to 6 ft are drawn straight, and a building under 6,000 sq ft has the same floor all the way up. Heights and floor counts did not change. Bigger buildings keep their steps in height.
- **Lots** are read from the lines in the user's regulating plan (`data/regulating-plan.svg`). They are a drawing, not a survey. The plan has the same straight streets as the design but slightly different widths, so each block is fitted on its own to the back of the design's sidewalks. Side and rear lines stay where the plan has them and move with the fit of their block. Jogs shorter than 16 ft are slips in the drawing and are drawn straight. All 91 are listed in [docs/straightened-lines.md](docs/straightened-lines.md). Leftovers under 350 sq ft go to the lot beside them when it has the same zone. Eleven outlines ran out along a line and straight back, which stood there as a paper-thin wall, so they are read without that. Four blocks on the edge of the plan have no ground in the model, and nine house lots along that edge have no street in front of them.
- **The two parks along Sunrise** can be replaced with houses or parking (the user, 2026-12-16). They are the park east of the station and the festival area west of Merrick Ave, which the plan marks as public.
- **Standing on a lot** means covering at least a fifth of it, or having at least a fifth of the building there.
- **The bike path is level with the sidewalk** (the user, 2026-12-22). The drawing leaves a slit of up to half a foot between the two, which is closed with a strip of the path.
- **Streets that were closed in the model are open** (the user marked them on a picture, 2026-12-27). Narwood Ave runs into Merrick Ave, with a crossing and a traffic light. The drive in front of the school meets the avenue at both of its ends. The model has its north end 90 ft farther north, where the T3 lots of the plan are now. The lot across from the library lost the arm that lay over Narwood Ave, 791 sq ft. No other lot changed, and saved boards open as before.
- **Gaps in the sidewalks are filled**, about 6,100 sq ft in all, most of them pieces of asphalt that led nowhere: on Merrick Ave south of Sunrise Hwy, along the tracks, and on the street east of the school fields, which had none on its east side. That street is 40 ft wide now and was 48, and a short one at the tracks is 22 ft and was 28. The bike path is in one piece again, and one street tree moved 17 ft to make room for the drive. Each place is at the top of `tools/build_design.py`.
- **A look, not a measurement:** curb heights, the posts, slabs and facades of decks, the solid base of 3.5 ft around each level of parking, the frame around the opening for cars, the painted parking spaces, the windows, shops and patterns of the faces, the styles and their colors, the shapes, sizes and lean of the trees, leaves, the wear of the ground, clouds, haze, the glow, the tints and darker corners of the picture, the suburb past the edge of the board and how it fades, the textures of the map and the strength of the light.
- **No part under 400 sq ft** comes out of a cut or a push, and no floor is shaped smaller.
- **A house stands on a lot** when at least a quarter of it does, so it goes when that lot is built on. Boxes fill the lot, with no yards. That was decided on 2026-12-15.
- **Zones** come from the regulating plan, because the user asked for its rules (2026-12-15). A building's zone is the one under most of it. For 35 buildings, such as the Boulevard and Library Row lots, the Blender model says something else. A building put where the plan wants a parking deck follows the zone in the model.
- **The plan's floors hold new floors by default** (the user, 2026-12-19: rules to maintain the transect, that can be changed). Nothing that is drawn is marked as too tall or too low.
- **Two types of mass, buildings and parking** (the user, 2026-12-15). An earlier version split each building into homes, parking and shops, which was more than needed. Parking under homes, as in the user's street section, was a building dragged onto a deck at first, and since 2026-12-23 it can also be floors of one building (the user).
- **A mass that was moved** takes the zone and the lots under its new place. Its walk is the one of the lot under most of it.
- **Parking on stilts.** Decks are drawn as a slab on posts for each level, because the user asked for that (2026-12-16). The slab, the posts and the space between them are a look, not a measurement. Heights and levels did not change.
- **Decks are open enough for air** as they are drawn. The model building code that states start from counts a parking deck as open, without fans, when at least 20% of the outside wall of each level is open (IBC 406.5.2, read in a [summary](https://wginc.com/open-or-closed-does-my-parking-garage-require-exhaust/), 2026-12-25). The tests measure the narrowest gap that air goes through, not what one sees straight through: about 28% for wood fins, 23% for brick, 21% for plants, 20% for metal panels and at least 20% for a wall that matches a building, on a level of 11.4 ft. They also look from the sidewalk across the street, from 5.5 ft up, and check that these hide cars on every level. The earlier look of matching parking has less air, as above. New York's own text was not checked, and a real deck has more rules than this one.
- **No tree stands on the roof of a house.** 23 did in the Blender model. Each went to the nearest place in its own block, on grass and with its crown clear of every wall and of the other trees (the user, 2026-12-26). Where that is was worked out, not surveyed. No other yard tree was moved, except one that hung in the air at the west edge and now stands on the ground.
- **Houses have gable roofs** with the ridge along the longer side (the user, 2026-12-16). The model draws them as pyramids. The ridge height is the one in the model.
- **Side by side** means lots at most 15 ft apart that face each other for at least 10 ft.
- **Surface parking** is the seven paved lots with painted stalls next to downtown buildings. House driveways are left out. The library's parking is drawn since 2026-12-27, after the user's picture of it: 25 spaces, on the lot across Narwood Ave and beside the building. They are a picture and are not in any count, and they go where the lot is built on.
- **No hub massing.** The view with hub massing on today's lots was taken out on 2026-12-20 (the user), so there is one board.
- **No rings.** Buildings go on their lots and heights are worked out there, not by distance from the station (decided by the user on 2026-12-15). Walking times are shown as plain facts.
- **Design heights** are measured from each building's ground floor to its roof, without the parapet.
- **Design streets.** The Blender model has the main roads, drawn straight, with their paint. It has no streets between the houses. Those come from the Rhino model (26 ft wide, 41 ft with sidewalks), turned to fit and joined to the design's roads. They run through the gaps between the design's own houses. 143 yard trees that would stand in them are left out, and 7 of 790 houses touch one.
- **Street names and addresses** are laid on the design by the narrow streets, which come straight from the real ones: everything moves 60 ft west and 2 ft up, and then the streets between the houses are about 2 ft off. The straight main streets are up to 43 ft from the real ones, so a name counts when a real street runs beside at least half of a part of it, at most 45 ft away. The street along the tracks, the short one at its west end and the loop south of Sunrise Hwy are only in the design and have no name. An address on a sidewalk counts for the lot behind it, up to 20 ft away. Numbers for shops inside a mall, like 1930-23, are left out.
- **Design walking times** follow the real streets to each building's center, since the straight streets are a drawing choice.
- **Units.** The Rhino file is labeled millimeters but drawn in meters. The app uses feet.

## How it fits together

- `tools/export_from_rhino.py` reads the open model into `data/merrick-rhino.json`. It never changes the model.
- `tools/export_from_blender.py` reads a copy of the Blender model into `data/merrick-design.json`. The command is at the top of the file. It never saves the model.
- `tools/build_design.py` turns that into `src/data/design.json`: the map fit, floors and the ground. `npm run data` runs both data steps.
- `src/data/start.json` is the layout the board opens with: changes on top of the plan, one on a line, made with the app. Copy board gives a list to put there. `changes` is the first layout and `sunrise` comes on top of it. A saved board says which one it was made on, so a new layout must be a new list, never an edit of an old one. The browser tests open `?plain`, so they start from the plan.
- `tools/read_plan.py` reads the lots, zones and lines of the regulating plan into `data/merrick-lots.json`, and `tools/fit_lots.py` fits them to the design's streets. `npm run lots` does both. They need numpy as well as shapely 2.1. Shapely 2.1.0 with numpy 2.3.5 works, and 2.1.2 stops with an error.
- `tools/build_data.py` (needs Python with shapely) turns the Rhino export into `src/data/merrick.json`: feet, walking times and downtown lots. Its choices are at the top of the file.
- `tools/check_fit.py` measures how well lots and blocks fit the street edge, and `tools/opening_board.mjs` gives it the board as the app opens it.
- `tools/build_streets.py` turns the map data in `data/merrick-osm.json` into `src/data/streets.json`, the name of each street and the addresses. `npm run streets` runs it, and with `--fetch` it reads the map again. Both files are © OpenStreetMap contributors under the Open Database License. The credit for that is at the end of the panel and has to stay.
- `src/rules/zones.js` holds the zones and the transect rules.
- `src/layout/` is the board without any drawing: `board.js` has every change as one step, `edits.js` what can be done to one block, `form.js` its floors one by one, `uses.js` what they are for and what that adds up to, `shape.js` cuts, boxes and snapping, `fit.js` what is on the lots and how to get there, `stalls.js` the painted parking spaces, `library.js` the ones of the library, `stays.js` which buildings can't be changed, `grove.js` the trees on a park, `garden.js` where a fountain and straight paths fit, `parks.js` the four types of parks and where everything in them goes, `streets.js` which street a lot faces and its address, `gate.js` where cars drive in, `seam.js` the strip beside the bike path, and `suburb.js` the streets, houses and trees past the edge of the board. `src/changes.js` keeps the list of changes and `src/saved.js` stores it in the browser.
- `src/scene/` draws it: `design.js` the board, `decks.js` what is around parking, the opening for cars and the painted spaces, `shops.js` the shops of the Render look, `context.js` and `downtown.js` today, `outskirts.js` the suburb around the board, `grain.js` the textures of the map, `background.js` and `waves.js` what is behind it, `shared.js` shapes that take less work to draw, `cameras.js` the view from above.
- `src/look/` is the Render look: `palette.js` the colors, `facade.js` the windows, the shops and the facades of decks, `decks.js` where each part of those goes, `holes.js` the slots in their metal panels, `match.js` which building the parking looks like, `screens.js` what is in its windows in the earlier look, `skins.js` the materials, `sky.js` and `sun.js` the light, `time.js` the day and the time for the whole app, `night.js` how dark it is and the settings of the night, `air.js` the settings of the haze, the colors and the glow, `lens.js` what turns the light into the finished picture, `pass.js` a step over the whole picture, `lamps.js`, `lamplit.js` and `lampcells.js` the light of the lamps and shops on the ground, `growth.js` how each tree grew, `trees.js` its trunk and leaves, `wear.js` where the streets and sidewalks are worn, `ground.js` what that looks like, `pattern.js` the one pattern that all textures of the map come from, `edge.js` how things fade past the edge of the board, and `render.js` the pictures laid over each other. It runs on three.js 0.128, which already has what it needs.
- `src/look/town.js` paints the fronts of the usual view, `src/look/landmarks.js` shapes the buildings of the town that stay, `src/scene/props.js` has the balconies, signs, awnings and roofs, `src/scene/trees.js` the trees from above, and `src/scene/garden.js` the paths, benches, gazebos and fountains of the parks.
- `src/life/` is the town life. `roads.js`, `traffic.js`, `crowd.js`, `parked.js`, `water.js` and `ears.js`, for which cars one hears, work out what goes where, without any drawing. `posts.js` has where the lamps, lights and signs stand, `models.js` and `furniture.js` have the shapes, `figures.js` the bodies and clothes of the people, `gait.js` how they walk and stand, `folk.js` draws them, `carbodies.js` has the bodies and paints of the cars and `fleet.js` draws them, `shade.js` has the soft shade and the shadows of cars and people, `beams.js` the light of the cars, `life.js` puts them on the board and `sound.js` makes the sound.
- `src/view/` has which way north is (`north.js`), the street camera (`street.js`), the sidewalk where one starts (`curb.js`), the best place to see a building from and the lens there (`front.js`), Export view (`export.js`), places on the real map (`place.js`) and the zip file (`zip.js`).
- `src/ui/panel.js` is the panel with its tabs, `blocks.js` the cards with the tools, `icons.js` the user's icons from `src/icons/`, `pointer.js` what each tool does on the board, `labels.js` the names the user puts on it, `limits.js` how many floors are allowed, `rail.js` the view with Move and Orbit, `around.js` the compass and the keys for Select, Move and Orbit, `keys.js` when a key is a shortcut, `timebar.js` the time of day, `theme.js` light or dark panels, `info.js` the card, `card.js` how a card scrolls under its header, `detail.js` the shaping of floors, `park.js` the design of a park, `uses.js` the uses in words, `handles.js` the handles of a block, `walls.js` the ones on lot lines and floors, and `tip.js` the explanations.

# Style presets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pick one of four looks (Common, Townhouses, Glass office, Apartments) for each building, saved with the board.

**Architecture:** A new board change `{ do: 'style', id, to }` puts `style` on the building. `STYLES` in facade.js holds
every preset's settings, and `styleOf(b)` reads it. The Render look paints walls and cuts shopfronts by that style.

**Tech Stack:** Vite, three.js 0.128 (GLSL in `onBeforeCompile`), vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-21-style-presets-design.md`

## Global Constraints

- Render look only. White and zone colors stay plain massing.
- UI copy plain and short, sentence case, no em dashes, no semicolons.
- Look values only, all sizes in facade.js and all colors in palette.js, each listed in the README as a look.
- Shapes, heights and footprints never change with a style.
- Saved boards keep opening: no new storage key, no change to what `mark()` hashes.
- `npm run build` before browser tests. Read the Playwright log, not the exit code.

## Review Focus

- A board saved before this opens exactly as before (no `style` anywhere means Common).
- Undo right after a style pick brings the old look back.
- A building switched to parking and back keeps its style, and parking never shows a style.
- A townhouse wall too short for two windows still gets one, and no window ever overflows its bay.
- A filled block whose lot changes zone keeps its style.

---

### Task 1: The style change on the board

**Files:** Modify `src/layout/board.js`. Test `tests/unit/board.test.js`.

**Interfaces:** Produces `step(S, { do: 'style', id, to })`, with `to` a key of `STYLES`. Picking `common` deletes `style`.
The building keeps `fill`, so a block still follows its lot. `follow` copies `style` onto the block that replaces one.

- [ ] Tests in a `describe('the style of a building')`: sets it (`P[id].style === 'office'`), same style or unknown name or
      parking or a lot returns the same state, `common` removes the key, a cut gives both parts the style, a merge keeps
      the first one's, a zone change on a filled block keeps it.
- [ ] Run `npx vitest run tests/unit/board.test.js`, expect the new tests to fail.
- [ ] Implement in `step` before `erase`, and in `follow` where `block(S, id, c)` is made.
- [ ] Run the file again, expect all to pass.

### Task 2: The four presets and their layout

**Files:** Modify `src/look/facade.js`, `src/look/palette.js`. Test `tests/unit/facade.test.js`.

**Interfaces:** `STYLES.{common,townhouses,office,apartments}`, each with `name` (menu text) and `colors` (a key of
PALETTE: `facades`, `fronts` or `curtain`). `window.pair` (windows per house front, townhouses only). `FULL` (exported,
a window as wide or tall as it can be). `apartments.shop` is `null`. Office `shop.seat` is 0 and `shop.glassDoors` true.
`styleOf(b)`: `common` for parking or an unknown style, else `b.style`.

- [ ] Tests: four styles with names, `styleOf` cases, townhouse walls have an even count of windows when long enough and
      one window when only one fits, townhouse shops have one door for each front, office windows fill the bay.
- [ ] Run `npx vitest run tests/unit/facade.test.js`, expect failures.
- [ ] Implement. `wallsOf` rounds `count` to whole pairs when `window.pair` is set and at least one pair fits.
- [ ] Run again, expect all to pass.

### Task 3: Drawing them in the Render look

**Files:** Modify `src/look/skins.js`, `src/scene/shops.js`, `src/scene/design.js`, `src/look/render.js` if a shared
uniform is needed. Test `tests/unit/shops.test.js`, `tests/e2e/faces.spec.js`.

**Interfaces:** `faceOf(b)` gives `face <style> <n>`. `skin()` builds `fronts` (a color for each house front, brick or
plaster) and `panel` (smooth floor strips) kinds. `uWin` windows never wider than their bay, `uBar.w` is the size of the
stone sill (0 for none). `uShop.w` is 1 for glass doors. `pushShops` makes no ledge where `seat` is 0. `masses()` in
design.js gives a ground floor without `shop` settings windows like the floors above.

- [ ] Shop test: with office settings there is no stone at seat height and the glass starts at the sidewalk.
- [ ] Browser test: pick each style on a block in the Render look and read which materials its meshes use.
- [ ] Implement, build, run both, expect a pass.
- [ ] Pictures from the street and from above of each preset, looked at by eye.

### Task 4: The Style menu on the card, README

**Files:** Modify `src/ui/info.js`, `README.md`. Test `tests/e2e/board.spec.js`.

**Interfaces:** A `<select id="style">` under Type for buildings only, options in `STYLES` order with their names. Outside
the Render look a note: "Shows in the Render look."

- [ ] Browser test: pick Townhouses, reload, still Townhouses, undo, back to Common, no menu on parking.
- [ ] Implement, build, run, expect a pass.
- [ ] README: the presets, their settings as looks, the colors.
- [ ] Full `npm run check`.

// Getting around without changing anything: Select with the tools, Move and Orbit with the view, and their keys.
import { BIG, block, blockAt, button, covers, DECK, drag, expect, HOUSE, layer, masses, places, reload, roof, spot, tab, tap, tapId, test, tool } from './helpers.js';

/** The tools that are on, on all their cards, without their keys. */
const on = async (page) => (await page.locator('#blocks [data-tool][aria-pressed="true"], #rail [aria-pressed="true"]').allInnerTexts()).map((t) => t.replace(/ \(.\)$/, ''));
const cam = (page) => page.evaluate(() => window.__merrick.cam());
const sel = (page) => page.evaluate(() => window.__merrick.sel);
const heading = (page) => page.evaluate(() => window.__merrick.heading());
const cursor = (page) => page.evaluate(() => document.querySelector('#stage canvas').style.cursor);
const off = ({ x, y }, dx, dy) => ({ x: x + dx, y: y + dy });
/** Presses, drags and lets go. */
const pull = async (page, from, to, steps) => {
  await drag(page, from, to, steps);
  await page.mouse.up();
};
/** How far a point on the ground went on the screen, and how far the view turned, while something is done. */
const went = async (page, act) => {
  const [a, h] = [await spot(page, 0, 0), await heading(page)];
  await act();
  // a turn glides on for a moment
  await expect.poll(async () => { const p = await heading(page); await page.waitForTimeout(80); return Math.abs((await heading(page)) - p) < 0.01; }).toBe(true);
  const b = await spot(page, 0, 0);
  return { x: b.x - a.x, y: b.y - a.y, turned: Math.abs((((await heading(page)) - h + 540) % 360) - 180) };
};
const slid = ({ x, y, turned }, dx, dy) => {
  expect(turned).toBeLessThan(0.1);
  expect(Math.abs(x - dx) + Math.abs(y - dy), `${x} ${y}`).toBeLessThan(10);
};

test('Select is with the tools, Move and Orbit are with the view, and one of all of them is on', async ({ page }) => {
  await expect(page.locator('#blocks').getByRole('button')).toHaveText(['Select (V)', 'Cut (C)', 'Merge (G)', 'Erase (E)', 'Building (B)', 'Parking (P)', 'Park (K)', 'Label (L)']);
  await expect(page.locator('#rail').getByRole('button')).toHaveText(['Move (M)', 'Orbit (O)', 'In (+)', 'Out (−)', 'Street (S)', 'Persp (I)', 'Top (T)', 'All (A)']);
  await expect(page.locator('#around').getByRole('button')).toHaveText(['Hide UI (H)', 'N']);
  expect(await on(page)).toEqual(['Select']);
  for (const [name, key, says] of [['Move', 'M', 'slides the view'], ['Orbit', 'O', 'turns the view'], ['Select', 'V', 'Tap a building to pick it']]) {
    const b = button(page, name);
    await b.click();
    expect(await on(page)).toEqual([name]);
    await page.mouse.move(700, 300);
    await b.hover();
    await expect(page.locator('#tip')).toContainText(says);
    await expect(b).toHaveAttribute('aria-keyshortcuts', key);
    // a second tap goes back to Select, like with the other tools
    await b.click();
    expect(await on(page)).toEqual(['Select']);
  }
  await tool(page, 'Cut').click();
  expect(await on(page)).toEqual(['Cut']);
  // the buttons of the view change what they say, and the tool stays on
  await button(page, 'Move').click();
  await button(page, 'Persp').click();
  await button(page, 'Top').click();
  expect(await on(page)).toEqual(['Move']);
  await button(page, 'Tilt').click();
  await button(page, 'Iso').click();
  // on the street there is nothing to slide or turn
  await page.keyboard.press('Escape');
  await button(page, 'Street').click();
  const p = await spot(page, 0, 250);
  await page.mouse.click(p.x, p.y);
  await expect(button(page, 'Go up')).toBeVisible();
  await expect(page.locator('#rail').getByRole('button')).toHaveText(['Go up (S)']);
  await expect(page.locator('#blocks')).toBeHidden();
  await expect(page.locator('#around').getByRole('button')).toHaveText(['Hide UI (H)', 'N']);
  await button(page, 'Go up').click();
  expect(await on(page)).toEqual(['Select']);
});

test('with Move and with Orbit a drag only moves the view, whatever it starts on', async ({ page }) => {
  const id = await tap(page, BIG),
    was = await places(page);
  await expect(button(page, 'Stretch the east side')).toBeVisible();
  for (const name of ['Move', 'Orbit']) {
    await button(page, name).click();
    // nothing to pull, by a building that is picked too
    await expect(button(page, 'Stretch the east side')).toBeHidden();
    await expect(button(page, 'Pull the roof up or down')).toBeHidden();
    for (const what of [await roof(page, id), await roof(page, await blockAt(page, DECK)), await spot(page, 0, 250)]) {
      const by = await went(page, () => pull(page, what, off(what, 70, 24)));
      if (name === 'Move') slid(by, 70, 24);
      else expect(by.turned).toBeGreaterThan(5);
      expect(await sel(page)).toBe(id);
      await page.locator('#all').click();
      await page.locator('#all').click();
      if (name === 'Orbit') for (let i = 0; i < 2 && Math.abs(await heading(page)) > 0.5; i++) await page.locator('#compass').click();
    }
    // a tap does nothing
    await tapId(page, await blockAt(page, DECK));
    expect(await sel(page)).toBe(id);
  }
  // the right button does the other one of the two
  const p = await spot(page, 0, 250),
    right = async () => { await page.mouse.move(p.x, p.y); await page.mouse.down({ button: 'right' }); await page.mouse.move(p.x + 60, p.y, { steps: 5 }); await page.mouse.up({ button: 'right' }); };
  slid(await went(page, right), 60, 0);
  await button(page, 'Move').click();
  expect((await went(page, right)).turned).toBeGreaterThan(5);
  expect(await places(page)).toEqual(was);
  expect(await page.evaluate(() => window.__merrick.sel)).toBe(id);
});

test('with Move the place that was taken hold of stays under the pointer, in perspective and on Today too', async ({ page }) => {
  await page.locator('#cam').click();
  expect((await cam(page)).iso).toBe(false);
  await page.keyboard.press('m');
  const at = [0, 250], // the middle of the street, so at the height of the ground
    p = await spot(page, ...at);
  await pull(page, p, off(p, -160, 90));
  const q = await spot(page, ...at);
  expect(Math.hypot(q.x - p.x + 160, q.y - p.y - 90)).toBeLessThan(3);
  expect((await cam(page)).target[1]).toBeCloseTo(0, 0); // and the view still turns around a point on the ground
  await tab(page, 'Today');
  expect(await on(page)).toEqual(['Move']);
  const r = await spot(page, ...at);
  await pull(page, r, off(r, 60, 20));
  const s = await spot(page, ...at);
  expect(Math.hypot(s.x - r.x - 60, s.y - r.y - 20)).toBeLessThan(3);
});

test('with Select the first tap picks a building, and only then can it be dragged', async ({ page }) => {
  const id = await blockAt(page, DECK),
    was = await places(page),
    p = await roof(page, id);
  // a drag on what is not picked slides the view, and picks nothing
  await page.mouse.move(p.x, p.y);
  await expect.poll(() => cursor(page)).toBe('pointer');
  slid(await went(page, () => pull(page, p, off(p, 90, 30))), 90, 30);
  expect(await sel(page)).toBeNull();
  // the same for one that starts on the ground, and one that comes back to where it began
  const g = await spot(page, 0, 250);
  slid(await went(page, () => pull(page, g, off(g, -60, -30))), -60, -30);
  const q = await roof(page, id);
  await drag(page, q, off(q, 50, 20));
  await page.mouse.move(q.x, q.y, { steps: 4 });
  await page.mouse.up();
  expect(await sel(page)).toBeNull();
  expect(await places(page)).toEqual(was);
  // picked, and then dragged
  await tapId(page, id);
  expect(await sel(page)).toBe(id);
  expect(await places(page)).toEqual(was);
  const r = await roof(page, id);
  await page.mouse.move(r.x, r.y);
  await page.mouse.move(r.x + 1, r.y);
  await expect.poll(() => cursor(page)).toBe('grab');
  const view = await cam(page);
  await drag(page, r, off(r, 14, 30), 8);
  await expect(page.locator('#tag')).toContainText(/Moved \d+ ft|No room there|merge/);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect((await cam(page)).pos).toEqual(view.pos);
  // another one is not taken along
  const other = await blockAt(page, BIG),
    o = await roof(page, other);
  slid(await went(page, () => pull(page, o, off(o, -50, 20))), -50, 20);
  expect(await sel(page)).toBe(id);
  expect(await places(page)).toEqual(was);
});

test('a finger slides the view with Select and turns it with Orbit', async ({ page }) => {
  const id = await blockAt(page, DECK),
    was = await places(page),
    touch = async (from, to) => {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
      for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + ((to.x - from.x) * i) / 6, y: from.y + ((to.y - from.y) * i) / 6 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
  const p = await roof(page, id);
  slid(await went(page, () => touch(p, off(p, 60, 30))), 60, 30);
  await page.keyboard.press('o');
  const q = await roof(page, id);
  expect((await went(page, () => touch(q, off(q, 60, 0)))).turned).toBeGreaterThan(5);
  expect(await sel(page)).toBeNull();
  expect(await places(page)).toEqual(was);
});

test('V, M and O pick them, Escape goes back and then deselects, and Space moves the view for a moment', async ({ page }) => {
  const id = await tap(page, BIG),
    was = await places(page);
  for (const [k, name] of [['m', 'Move'], ['o', 'Orbit'], ['v', 'Select'], ['M', 'Move']]) {
    await page.keyboard.press(k);
    expect(await on(page)).toEqual([name]);
  }
  // with a key held for the browser they are not meant
  await page.keyboard.press('Control+o');
  expect(await on(page)).toEqual(['Move']);
  await page.keyboard.press('Escape');
  expect(await on(page)).toEqual(['Select']);
  expect(await sel(page)).toBe(id);
  // Space, over the building that is picked: the view moves, and the building does not
  const p = await roof(page, id);
  await page.mouse.move(p.x, p.y);
  await page.keyboard.down(' ');
  expect(await on(page)).toEqual(['Move']);
  await expect.poll(() => cursor(page)).toBe('grab');
  slid(await went(page, () => pull(page, p, off(p, 60, 20))), 60, 20);
  await page.keyboard.up(' ');
  expect(await on(page)).toEqual(['Select']);
  expect(await places(page)).toEqual(was);
  expect(await sel(page)).toBe(id);
  // not by a handle either
  const h = await button(page, 'Stretch the east side').boundingBox(),
    m = { x: h.x + h.width / 2, y: h.y + h.height / 2 };
  await page.keyboard.down(' ');
  slid(await went(page, () => pull(page, m, off(m, -40, 0))), -40, 0);
  await page.keyboard.up(' ');
  expect(await places(page)).toEqual(was);
  // Escape deselects
  await page.keyboard.press('Escape');
  expect(await sel(page)).toBeNull();
  // Space goes back to the tool that was there, and does not press the button that was clicked last
  await tool(page, 'Cut').click();
  const n = await masses(page),
    c = await roof(page, id);
  await page.keyboard.down(' ');
  expect(await on(page)).toEqual(['Move']);
  slid(await went(page, () => pull(page, c, off(c, 40, 20))), 40, 20);
  const d = await roof(page, id);
  await page.mouse.click(d.x, d.y);
  await page.keyboard.up(' ');
  await expect(tool(page, 'Cut')).toHaveAttribute('aria-pressed', 'true');
  expect(await masses(page)).toBe(n);
  await page.keyboard.press('Escape');
  // the window that is left while it is held lets go of it
  await page.keyboard.down(' ');
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  expect(await on(page)).toEqual(['Select']);
  await page.keyboard.up(' ');
});

test('letters and Space still do their own work where one types, and on a button reached with Tab', async ({ page }) => {
  await tool(page, 'Label').click();
  await page.mouse.click(640, 420);
  await page.keyboard.type('Oh vote here');
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => window.__merrick.labels.map((l) => l.text))).toEqual(['Oh vote here']);
  expect(await on(page)).toEqual(['Select']);
  // a drag on a name slides the view with Select, and moves the name with Label
  const name = page.locator('#names [data-label]'),
    at = () => page.evaluate(() => window.__merrick.labels[0].at),
    first = await at(),
    mid = async () => { const b = await name.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  let m = await mid();
  slid(await went(page, () => pull(page, m, off(m, 50, 20))), 50, 20);
  expect(await at()).toEqual(first);
  await tool(page, 'Label').click();
  m = await mid();
  await pull(page, m, off(m, 50, 20));
  expect(await at()).not.toEqual(first);
  await page.keyboard.press('Escape');
  // reached with Tab, Space presses it
  await button(page, 'Select').click();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Cut')).toBeFocused();
  await page.keyboard.press(' ');
  expect(await on(page)).toEqual(['Cut']);
});

test('undo and redo work from the keyboard, also right after a checkbox, a menu or the time', async ({ page }) => {
  const id = await blockAt(page, HOUSE),
    gone = () => page.evaluate((i) => window.__merrick.P[i]?.into !== undefined || !window.__merrick.P.some((b) => b.id === i && b.into === undefined && b.layers.length), id),
    [undo, redo] = [button(page, 'Undo'), button(page, 'Redo')],
    n = await masses(page);
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();
  const erase = async () => { await tapId(page, id); await page.keyboard.press('Delete'); await expect.poll(() => masses(page)).toBe(n - 1); };
  await erase();
  await expect(redo).toBeDisabled();
  for (const touch of [
    async () => { await tab(page, 'Display'); await page.locator('[data-show=trees]').click(); },
    async () => { await page.locator('#day').selectOption('jun'); await page.locator('#day').focus(); },
    async () => { await page.locator('#time input[type=range]').click(); },
    async () => {},
  ]) {
    await touch();
    await page.keyboard.press('ControlOrMeta+z');
    expect(await masses(page)).toBe(n);
    await expect(undo).toBeDisabled();
    await expect(redo).toBeEnabled();
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await masses(page)).toBe(n - 1);
    await expect(redo).toBeDisabled();
  }
  // with the buttons, which say their keys
  await undo.click();
  expect(await masses(page)).toBe(n);
  await redo.hover();
  await expect(page.locator('#tip kbd')).toHaveText(/Shift.*Z|⇧⌘Z/);
  await redo.click();
  expect(await masses(page)).toBe(n - 1);
  await undo.hover();
  await expect(page.locator('#tip kbd')).toHaveText(/Z$/);
  await undo.click();
  // something new leaves nothing to redo
  await tab(page, 'Build');
  await tapId(page, await blockAt(page, BIG));
  const size = await covers(page, await blockAt(page, BIG));
  await tool(page, 'Cut').click();
  await tapId(page, await blockAt(page, BIG));
  await page.keyboard.press('Escape');
  await expect(redo).toBeDisabled();
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect(await covers(page, await blockAt(page, BIG))).toBeLessThan(size);
  // and what was done again is kept
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+Shift+z');
  const all = await places(page);
  await reload(page);
  expect(await places(page)).toEqual(all);
  await expect(button(page, 'Redo')).toBeDisabled();
});

test('up close to a building, Move and Orbit leave its floors alone', async ({ page }) => {
  await tap(page, HOUSE);
  await button(page, 'Modify building design details').click();
  const walls = page.locator('#walls button:visible'),
    now = () => page.evaluate(() => JSON.stringify(window.__merrick.detail));
  await expect(walls.first()).toBeVisible();
  await page.mouse.move(700, 120);
  const was = await now(),
    all = await places(page),
    c = { x: 720, y: 400 };
  await page.keyboard.press('o');
  await expect(walls).toHaveCount(0);
  expect((await went(page, () => pull(page, c, off(c, 60, 0)))).turned).toBeGreaterThan(5);
  await page.keyboard.press('m');
  await pull(page, c, off(c, 30, 10));
  await page.mouse.click(c.x, c.y);
  expect(await now()).toBe(was);
  await page.keyboard.press('v');
  await expect(walls.first()).toBeVisible();
  expect(await places(page)).toEqual(all);
  // Escape first goes back to Select, and then it is done
  await page.keyboard.press('m');
  await page.keyboard.press('Escape');
  expect(await on(page)).toEqual(['Select']);
  expect(await now()).toBe(was);
  await page.keyboard.press('Escape');
  expect(await now()).toBe('null');
});

test('lots are picked with a tap and not dragged, and their lines hold still with Move', async ({ page }) => {
  await layer(page, 'Edit lots');
  const p = await spot(page, ...HOUSE);
  slid(await went(page, () => pull(page, p, off(p, 40, 10))), 40, 10);
  expect(await sel(page)).toBeNull();
  const q = await spot(page, ...HOUSE);
  await page.mouse.click(q.x, q.y);
  expect((await block(page, await sel(page))).name).toBeTruthy();
  for (let i = 0; i < 4; i++) await page.locator('#zin').click();
  await page.keyboard.press('m');
  await expect(page.locator('#walls button:visible')).toHaveCount(0);
});

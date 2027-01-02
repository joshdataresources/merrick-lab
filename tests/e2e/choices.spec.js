// What can be picked for a roof, a wall, a shop floor, a park and a home, the layouts that are saved, and the button that hides the panels.
import { BIG, block, blockAt, button, DECK, expect, flat, has, HOUSE, is, lotAt, masses, opts, places, reload, spot, tab, tap, tapId, test, tool, turnInto } from './helpers.js';

const at = (page, id, ...keys) => page.evaluate(([i, k]) => k.map((n) => window.__merrick.P[i][n] ?? null), [id, keys]),
  menu = (page, name) => page.locator('#info').getByRole('combobox', { name, exact: true }),
  LARGE = [60, -60], // a T5 lot on Merrick Ave
  SINGLE = [-865, 681]; // a T2 lot with one house

test('a roof can be green, have solar panels or nothing, and keeps its height', async ({ page }) => {
  const id = await tap(page, LARGE),
    roof = menu(page, 'Roof'),
    tall = await at(page, id, 'H', 'floors');
  await expect(roof.locator('option')).toHaveText(['Nothing', 'Green roof', 'Solar panels']);
  const first = await roof.inputValue();
  for (const to of ['solar', 'green', 'plain']) {
    await roof.selectOption(to);
    await expect(roof).toHaveValue(to);
    expect(await at(page, id, 'H', 'floors')).toEqual(tall);
  }
  await roof.selectOption('solar');
  await reload(page);
  await tapId(page, id);
  await expect(roof).toHaveValue('solar');
  while (await button(page, 'Undo').isEnabled()) await button(page, 'Undo').click();
  await expect(roof).toHaveValue(first);
});

test('the styles come in groups, with more glass and more colors of stucco', async ({ page }) => {
  const id = await tap(page, LARGE),
    style = menu(page, 'Style');
  expect(await style.locator('optgroup').evaluateAll((l) => l.map((g) => [g.label, g.children.length]))).toEqual([['Brick, plaster and wood', 5], ['Glass', 5], ['Stucco', 8]]);
  for (const to of ['glassdiagonal', 'stuccosage', 'siding']) {
    await style.selectOption(to);
    await expect(style).toHaveValue(to);
    expect((await at(page, id, 'style'))[0]).toBe(to);
  }
});

test('a deck and the parking in a building can have slats, with their direction, width and spacing', async ({ page }) => {
  const id = await tap(page, DECK),
    facts = await block(page, id);
  await menu(page, 'Facade').selectOption('slats');
  await expect(menu(page, 'Slats')).toHaveValue('horizontal');
  await menu(page, 'Slats').selectOption('vertical');
  await menu(page, 'Slat width').selectOption({ label: '12 in' });
  await menu(page, 'Spacing').selectOption({ label: '8 in' });
  expect(await at(page, id, 'facade', 'slats', 'slatWide', 'slatGap')).toEqual(['slats', 'vertical', 12, 8]);
  expect(await block(page, id)).toEqual(facts);
  // what they are made of, and how much of each floor shows between them
  const has = () => page.evaluate((i) => window.__merrick.trim(i), id);
  await expect(menu(page, 'Material')).toHaveValue('wood');
  await expect(menu(page, 'Material').locator('option')).toHaveText(['Wood', 'Light metal', 'Dark metal']);
  for (const [name, mesh] of [['Light metal', 'deckslat-light'], ['Dark metal', 'deckslat-dark'], ['Wood', 'deckfin']]) {
    await menu(page, 'Material').selectOption({ label: name });
    expect((await has()).filter((n) => /slat|fin/.test(n)), name).toEqual([mesh]);
  }
  const show = menu(page, 'Show floors');
  await expect(show).toHaveValue('f2');
  expect(await has()).toContain('deckstone');
  const pieces = () => page.evaluate(() => window.__merrick.info().triangles),
    rows = await pieces();
  await show.selectOption({ label: 'None' });
  expect(await pieces()).toBeLessThan(rows);
  await show.selectOption({ label: '4 ft' });
  await reload(page);
  await tapId(page, id);
  await expect(show).toHaveValue('f4');
  expect(await block(page, id)).toEqual(facts);
  await page.keyboard.press('Escape');
  const other = await tap(page, LARGE);
  await page.locator('#info').getByText('Parking F1', { exact: true }).click();
  await menu(page, 'Parking style').selectOption('slats');
  await menu(page, 'Spacing').selectOption({ label: '18 in' });
  expect(await at(page, other, 'slatGap')).toEqual([18]);
});

test('a building can have one store on its whole ground floor', async ({ page }) => {
  const id = await tap(page, LARGE),
    single = has(page, 'Single store');
  const shops = has(page, 'Shops');
  if (await shops.isChecked()) await shops.uncheck();
  await expect(single).toBeDisabled();
  await shops.check();
  await single.check();
  expect(await at(page, id, 'single')).toEqual([true]);
  await reload(page);
  await tapId(page, id);
  await expect(single).toBeChecked();
});

test('the type of a park is on the card of a park only, and a park can have bushes', async ({ page }) => {
  const lot = await lotAt(page, BIG);
  await tap(page, BIG);
  await expect(page.locator('#parkType')).toHaveCount(0);
  await turnInto(page, 'Park');
  await expect(page.locator('#parkType option')).toHaveText(['Park', 'Plaza', 'Arboretum', 'Trails']);
  await page.locator('#info').getByRole('button', { name: /Modify park/ }).click();
  await expect(has(page, 'Bushes')).not.toBeChecked();
  await has(page, 'Bushes').check();
  expect(await at(page, lot, 'bushes')).toEqual([true]);
});

test('a T2 lot can have a single family home or a building, and its house of today comes back with Undo', async ({ page }) => {
  await flat(page);
  const lot = await lotAt(page, SINGLE),
    p = await spot(page, ...SINGLE),
    was = await places(page);
  await page.mouse.click(p.x, p.y);
  const type = page.locator('#type');
  await expect(type.locator('option').first()).toHaveText(/^House(s)? of today$/);
  await type.selectOption('home');
  await expect(type).toHaveValue('home');
  const id = await blockAt(page, SINGLE);
  expect(await at(page, id, 'home')).toEqual([true]);
  expect((await block(page, id)).cells).toEqual([lot]);
  await expect(page.locator('#info')).toContainText('Number of homes');
  await type.selectOption('building');
  await is(page, 'Building', (await block(page, await blockAt(page, SINGLE))).floors);
  while (await button(page, 'Undo').isEnabled()) await button(page, 'Undo').click();
  expect(await places(page)).toEqual(was);
});

test('a new number of floors in a zone goes to the buildings that were set by hand once the button is pressed', async ({ page }) => {
  const id = await tap(page, LARGE);
  await page.locator('#more').click();
  const set = (await at(page, id, 'floors'))[0];
  await tab(page, 'Zones');
  const now = page.locator('[data-rule="T5"][data-n="start"]'),
    update = page.locator('#ruleUpdate');
  await now.fill(`${set + 1}`);
  await now.press('Enter');
  expect(await at(page, id, 'floors')).toEqual([set]);
  await expect(update).toBeEnabled();
  await update.click();
  expect(await at(page, id, 'floors')).toEqual([set + 1]);
  await expect(update).toBeDisabled();
  await button(page, 'Undo').click();
  expect(await at(page, id, 'floors')).toEqual([set]);
});

test('a layout is saved under a name and opened again, and Undo brings back the board from before', async ({ page }) => {
  const all = await masses(page),
    name = page.getByLabel('Name of the layout'),
    rows = page.locator('#layouts li');
  await button(page, 'Save layout').click();
  await expect(rows).toHaveCount(1);
  await expect(button(page, 'Open Layout 1')).toBeDisabled(); // it is what is on the board
  await tap(page, BIG);
  await page.keyboard.press('Delete');
  expect(await masses(page)).toBe(all - 1);
  await name.fill('One less');
  await name.press('Enter');
  await expect(rows).toHaveCount(2);
  await button(page, 'Open Layout 1').click();
  expect(await masses(page)).toBe(all);
  await button(page, 'Undo').click();
  expect(await masses(page)).toBe(all - 1);
  await button(page, 'Redo').click();
  expect(await masses(page)).toBe(all);
  // another one under the same name takes its place
  await name.fill('One less');
  await expect(button(page, 'Replace layout')).toBeVisible();
  await button(page, 'Replace layout').click();
  await expect(rows).toHaveCount(2);
  await reload(page);
  await button(page, 'Open One less').isDisabled();
  expect(await masses(page)).toBe(all);
  // it asks before one is deleted, and something else pressed is a no
  await button(page, 'Delete Layout 1').click();
  await tab(page, 'Zones');
  await tab(page, 'Build');
  await expect(button(page, 'Delete Layout 1')).toBeVisible();
  await button(page, 'Delete Layout 1').click();
  await button(page, 'Yes, delete Layout 1').click();
  await expect(rows).toHaveCount(1);
});

test('Hide UI hides every panel but the compass and stays where it is, and brings them back', async ({ page }) => {
  await tap(page, HOUSE);
  const hide = button(page, 'Hide UI'),
    parts = ['#blocks', '#rail', '#panel', '#info', '#time'],
    compass = page.locator('#compass'),
    both = () => Promise.all([hide.boundingBox(), compass.boundingBox()]),
    was = await both();
  for (const p of parts) await expect(page.locator(p)).toBeVisible();
  await expect(hide).toHaveAttribute('aria-pressed', 'false');
  await hide.click();
  for (const p of parts) await expect(page.locator(p)).toBeHidden();
  await expect(hide).toHaveAttribute('aria-pressed', 'true');
  expect(await both()).toEqual(was);
  await hide.click();
  for (const p of parts) await expect(page.locator(p)).toBeVisible();
  await page.keyboard.press('h');
  await expect(page.locator('#panel')).toBeHidden();
  // also while one stands on the street, where the way up stays
  await page.keyboard.press('h');
  await page.keyboard.press('Escape');
  await button(page, 'Street').click();
  const p = await spot(page, 0, 250);
  await page.mouse.click(p.x, p.y);
  await expect(button(page, 'Go up')).toBeVisible();
  await page.keyboard.press('h');
  await expect(page.locator('#panel')).toBeHidden();
  await expect(button(page, 'Go up')).toBeVisible();
  await expect(compass).toBeVisible();
  await page.keyboard.press('h');
  await page.keyboard.press('s');
  await expect(button(page, 'Street')).toBeVisible();
});

test('the key on each button does what the button does', async ({ page }) => {
  for (const [key, name] of [['c', 'Cut'], ['g', 'Merge'], ['e', 'Erase'], ['b', 'Building'], ['p', 'Parking'], ['k', 'Park'], ['l', 'Label'], ['m', 'Move'], ['o', 'Orbit'], ['v', 'Select']]) {
    await page.keyboard.press(key);
    await expect(tool(page, name), key).toHaveAttribute('aria-pressed', 'true');
  }
  const zoom = () => page.evaluate(() => window.__merrick.cam().zoom),
    was = await zoom();
  await page.keyboard.press('+');
  await expect.poll(zoom).toBeGreaterThan(was);
  await page.keyboard.press('-');
  await expect.poll(async () => Math.abs((await zoom()) - was) < 0.01).toBe(true);
  for (const [key, name] of [['i', 'Iso'], ['t', 'Tilt']]) {
    await page.keyboard.press(key);
    await expect(button(page, name)).toBeVisible();
  }
  // a letter that is typed is only a letter
  await page.getByLabel('Name of the layout').click();
  await page.keyboard.type('chm');
  await expect(tool(page, 'Select')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#panel')).toBeVisible();
  await expect(opts(page)).toHaveCount(0);
});

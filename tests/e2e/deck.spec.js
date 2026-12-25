// What is around parking, picked on the card, the opening where cars drive in, and the lines of the spaces.
import { block, button, DECK, drag, expect, look, reload, roof, spot, tab, tap, tapId, test } from './helpers.js';

const trim = (page, id) => page.evaluate((i) => window.__merrick.trim(i), id);
const LEAVES = [0, 1, 2].map((i) => `deckleaf${i}`),
  HAS = {
    brick: ['deck', 'deckbrick', 'deckrail', 'deckstone', 'inside', 'paint-white'],
    fins: ['deck', 'deckbase', 'deckfin', 'deckfin-b', 'inside', 'paint-white'],
    plants: ['deck', 'deckbase', ...LEAVES, 'deckplanter', 'deckrail', 'inside', 'paint-white'],
    panels: ['deck', 'deckbase', 'deckpanel', 'deckpanel-b', 'deckrail', 'inside', 'paint-white'],
  };

test('each deck has a menu with its facades on its card, and starts with brick', async ({ page }) => {
  const id = await tap(page, DECK),
    menu = page.locator('#info').getByRole('combobox', { name: 'Facade' }),
    was = await block(page, id),
    facts = await page.locator('#info dl').innerText();
  await expect(menu).toHaveValue('brick');
  await expect(menu.locator('option')).toHaveText(['Brick', 'Wood fins', 'Plants', 'Metal panels', 'Match neighbors']);
  expect(await trim(page, id)).toEqual(HAS.brick);
  const others = await page.evaluate((i) => window.__merrick.P.filter((b) => b.deck && b.into === undefined && b.id !== i).map((b) => b.id), id);
  for (const to of ['fins', 'plants', 'panels']) {
    await menu.focus();
    await menu.selectOption(to);
    await expect(menu).toHaveValue(to);
    await expect(menu).toBeFocused(); // so the arrow keys go on to the next one
    expect(await trim(page, id), to).toEqual(HAS[to]);
    // no height, footprint, level or space goes with it, and the other decks keep theirs
    expect(await block(page, id)).toEqual(was);
    expect(await page.locator('#info dl').innerText()).toBe(facts);
    for (const i of others) expect(await trim(page, i)).toEqual(HAS.brick);
  }
  await button(page, 'Undo').click();
  await expect(menu).toHaveValue('plants');
  await reload(page);
  expect(await tap(page, DECK)).toBe(id);
  await expect(menu).toHaveValue('plants');
  // a paved lot has only its lines
  await page.locator('#count').fill('0');
  await page.locator('#count').press('Enter');
  await expect(menu).toHaveCount(0);
  expect(await trim(page, id)).toEqual(['paint-white']);
});

test('plain massing shows no facade and no lines, and says so on the card', async ({ page }) => {
  const id = await tap(page, DECK),
    note = page.locator('#info .note', { hasText: 'facade' });
  await expect(note).toHaveCount(0);
  for (const name of ['White mass', 'Zone color']) {
    await look(page, name);
    expect(await trim(page, id), name).toEqual([]);
    await expect(note).toHaveText('White mass and the colors of zones and floor uses show no facade.');
    await look(page, 'Materials');
  }
  expect(await trim(page, id)).toEqual(HAS.brick);
});

test('the Render look and the night show the same facades', async ({ page }) => {
  test.slow();
  const id = await tap(page, DECK),
    menu = page.locator('#facade');
  await tab(page, 'Display');
  await page.locator('#render').check();
  for (const to of ['brick', 'fins', 'plants', 'panels']) {
    if (to !== 'brick') await menu.selectOption(to);
    expect(await trim(page, id), to).toEqual([...HAS[to].map((n) => (n === 'deck' ? 'concrete' : n)), 'deckfloor'].sort());
    await expect.poll(() => page.evaluate(() => window.__merrick.still())).toBeGreaterThan(0.01); // it draws without an error
  }
  await page.locator('#render').uncheck();
  await page.locator('[data-pick="night"]').click();
  await expect.poll(() => trim(page, id)).toEqual(HAS.panels);
});

/** Taps a T4 building that has nothing in front of its roof and gives it parking, with or without shops under it. */
async function parkIn(page, shops) {
  const ids = await page.evaluate(() => window.__merrick.P.filter((b) => !b.cell && b.into === undefined && !b.deck && !b.lot && !b.up && b.zone === 'T4' && b.floors >= 4).map((b) => b.id));
  for (const id of ids) {
    const p = await roof(page, id);
    if (!(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', p))) continue;
    await tapId(page, id);
    if ((await page.evaluate(() => window.__merrick.sel)) !== id) continue;
    await page.locator('#useShops').setChecked(shops);
    await page.locator('#usePark1').check();
    if (shops || (await gate(page, id))) return id;
  }
  throw new Error('no building to tap');
}
const gate = (page, id) => page.evaluate((i) => window.__merrick.gate(i), id);
const mid = ({ line: [p, q] }) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
const FANS = /^Only about \d+% of each parking level is open to the air\. A real one would need fans\.$/;

test('parking in a building looks like the building until another front is picked', async ({ page }) => {
  const id = await parkIn(page, true),
    info = page.locator('#info'),
    menu = info.getByRole('combobox', { name: 'Parking front' }),
    was = await block(page, id),
    facts = await info.locator('dl').innerText();
  await expect(menu).toHaveValue('match');
  await expect(menu.locator('option')).toHaveText(['Match building', 'Brick', 'Wood fins', 'Plants', 'Metal panels']);
  await expect(info.locator('.note', { hasText: 'fans' })).toHaveText(FANS);
  // the shops are on the ground, so there is no opening for cars
  expect(await gate(page, id)).toBe(null);
  await expect(info.locator('dl')).not.toContainText('Cars drive in');
  for (const style of ['townhouses', 'office', 'apartments', 'common']) {
    await page.locator('#style').selectOption(style);
    expect((await trim(page, id)).map((s) => s.replace(/ \d$/, '')), style).toEqual([`park ${style}`]);
    // the band of glass has room for enough air
    await expect(info.locator('.note', { hasText: 'fans' })).toHaveCount(style === 'office' ? 0 : 1);
  }
  for (const to of ['brick', 'fins', 'plants', 'panels']) {
    await menu.selectOption(to);
    expect((await trim(page, id)).some((s) => s.startsWith('park ')), to).toBe(false);
    await expect(info.locator('.note', { hasText: 'fans' })).toHaveCount(0);
    expect(await block(page, id)).toEqual(was);
    expect(await info.locator('dl').innerText()).toBe(facts);
  }
  await button(page, 'Undo').click();
  await expect(menu).toHaveValue('plants');
  // and it goes with the parking
  await page.locator('#usePark1').uncheck();
  await expect(menu).toHaveCount(0);
});

test('a deck can take the look of the closest building on its block', async ({ page }) => {
  const id = await tap(page, DECK),
    menu = page.locator('#facade');
  await menu.selectOption('neighbors');
  const has = await trim(page, id);
  expect(has.map((s) => s.replace(/ \d$/, ''))).toEqual(['deckstone', 'inside', 'paint-white', 'park common']);
  await expect(page.locator('#info .note', { hasText: 'fans' })).toHaveText(FANS);
});

test('the opening for cars can be dragged along the wall and to another street, is saved, and Undo puts it back', async ({ page }) => {
  const id = await tap(page, DECK),
    handle = button(page, 'Move the opening for cars'),
    first = await gate(page, id),
    fact = page.locator('#info dl');
  await expect(fact).toContainText('Cars drive in from');
  await expect(fact).toContainText(first.street);
  await expect(handle).toBeVisible();
  const box = await handle.boundingBox(),
    from = { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    m = mid(first),
    along = [-first.n[1], first.n[0]],
    on = (p) => spot(page, p[0], p[1]);
  await drag(page, from, await on([m[0] + along[0] * 40, m[1] + along[1] * 40]));
  await expect(page.locator('#size')).toContainText('24 ft wide');
  // what the hover says is not in the way while it is dragged
  await page.waitForTimeout(500);
  await expect(page.locator('#tip')).toBeHidden();
  await page.mouse.up();
  const second = await gate(page, id);
  expect(Math.hypot(mid(second)[0] - m[0], mid(second)[1] - m[1])).toBeGreaterThan(25);
  expect(second.street).toBe(first.street);
  // the size of the deck and the others stay
  await reload(page);
  expect(await gate(page, id)).toEqual(second);
  await tapId(page, id);
  // Escape lets it go where it was
  const at = await handle.boundingBox();
  await drag(page, { x: at.x + at.width / 2, y: at.y + at.height / 2 }, await on(m));
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await gate(page, id)).toEqual(second);
  // the arrow keys move it along, and up and down to the next wall on a street
  await handle.focus();
  await page.keyboard.press('ArrowUp');
  const third = await gate(page, id);
  expect(third.n).not.toEqual(second.n);
  await expect(handle).toBeFocused();
  await page.keyboard.press('ArrowRight');
  const fourth = await gate(page, id);
  expect(fourth.n.map((v) => v.toFixed(3))).toEqual(third.n.map((v) => v.toFixed(3)));
  expect(Math.hypot(mid(fourth)[0] - mid(third)[0], mid(fourth)[1] - mid(third)[1])).toBeGreaterThan(3);
  for (const g of [third, second, first]) {
    await button(page, 'Undo').click();
    expect(await gate(page, id)).toEqual(g);
  }
  // plain massing shows no opening, so there is nothing to drag
  await look(page, 'White mass');
  await expect(handle).toBeHidden();
});

test('a building with parking on the ground says from which street cars drive in', async ({ page }) => {
  const id = await parkIn(page, false),
    g = await gate(page, id);
  await expect(page.locator('#info dl')).toContainText(`Cars drive in from`);
  await expect(page.locator('#info dl')).toContainText(g.street || 'A street without a name');
  await expect(page.locator('#info')).toContainText('Ramp not drawn. Spaces are approximate.');
  await expect(button(page, 'Move the opening for cars')).toBeVisible();
  await page.locator('#usePark1').uncheck();
  await expect(button(page, 'Move the opening for cars')).toBeHidden();
  await expect(page.locator('#info dl')).not.toContainText('Cars drive in');
});

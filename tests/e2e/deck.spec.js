// The facade of a parking deck, picked on its card, and the lines of its spaces.
import { block, button, DECK, expect, look, reload, tab, tap, test } from './helpers.js';

const trim = (page, id) => page.evaluate((i) => window.__merrick.trim(i), id);
const LEAVES = [0, 1, 2].map((i) => `deckleaf${i}`),
  HAS = {
    brick: ['deck', 'deckbrick', 'deckrail', 'deckstone', 'paint-white'],
    fins: ['deck', 'deckfin', 'deckfin-b', 'deckrail', 'paint-white'],
    plants: ['deck', ...LEAVES, 'deckplanter', 'deckrail', 'paint-white'],
    panels: ['deck', 'deckpanel', 'deckrail', 'paint-white'],
  };

test('each deck has a menu with four facades on its card, and starts with brick', async ({ page }) => {
  const id = await tap(page, DECK),
    menu = page.locator('#info').getByRole('combobox', { name: 'Facade' }),
    was = await block(page, id),
    facts = await page.locator('#info dl').innerText();
  await expect(menu).toHaveValue('brick');
  await expect(menu.locator('option')).toHaveText(['Brick', 'Wood fins', 'Plants', 'Metal panels']);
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
  // the ground level alone is open, and a paved lot has only its lines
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

test('the Render look and dark mode show the same facades', async ({ page }) => {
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
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => trim(page, id)).toEqual(HAS.panels);
});

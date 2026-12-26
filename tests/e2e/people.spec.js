// The people: who is drawn, and how, from above and on the street. The browser of the tests asks for less motion, so they hold still.
import { button, expect, spot, test } from './helpers.js';

/** How many are drawn: the light bodies of the map, the ones far away on the street, and the round ones close by. */
const drawn = (page) => page.evaluate(() => window.__merrick.life().drawn);
const HALL = [596, -262]; // the paving by the station, where some stand

test('people show on the map when one zooms in, and are gone again further out', async ({ page }) => {
  expect(await page.evaluate(() => window.__merrick.life().close)).toBe(false);
  for (let i = 0; i < 3; i++) await page.locator('#zin').click();
  await expect.poll(async () => (await drawn(page))[0]).toBeGreaterThan(20);
  expect((await drawn(page)).slice(1)).toEqual([0, 0]);
  for (let i = 0; i < 4; i++) await page.locator('#zout').click();
  await expect.poll(() => page.evaluate(() => window.__merrick.life().close)).toBe(false);
});

test('on the street the ones close by are round, and those behind one are left out', async ({ page }) => {
  await button(page, 'Street').click();
  const p = await spot(page, ...HALL, 0.8);
  await page.mouse.click(p.x, p.y);
  await expect(button(page, 'Go up')).toBeVisible();
  // once around: some are close, some far, and never all of the town
  const seen = [];
  for (let i = 0; i < 8; i++) {
    seen.push(await drawn(page));
    for (let k = 0; k < 6; k++) await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(80);
  }
  expect(seen.every(([map]) => map === 0)).toBe(true);
  expect(Math.max(...seen.map(([, far]) => far))).toBeGreaterThan(20);
  expect(Math.max(...seen.map(([, , near]) => near))).toBeGreaterThan(0);
  expect(Math.min(...seen.map(([, far, near]) => far + near))).toBeLessThan(250);
  expect(new Set(seen.map(String)).size).toBeGreaterThan(3); // the ones who are drawn change with where one looks
});

// The cars: which bodies are drawn, from above and on the street. The browser of the tests asks for less motion, so they hold still.
import { button, expect, spot, tab, test } from './helpers.js';

/** How many are drawn. map: the simple ones. moving and parked: the bodies of the street and the Render look, from the plainest to the round ones close by. */
const fleet = (page) => page.evaluate(() => window.__merrick.life().fleet);
const sum = (l) => l.reduce((a, b) => a + b, 0);
const stand = async (page, x, y) => {
  await button(page, 'Street').click();
  const p = await spot(page, x, y, 0.8);
  await page.mouse.click(p.x, p.y);
  await expect(button(page, 'Go up')).toBeVisible();
};

test('the map from above keeps its simple cars', async ({ page }) => {
  expect(await fleet(page)).toEqual({ map: 110 });
});

test('in the Render look every car and every parked one has its new body', async ({ page }) => {
  const parked = await page.evaluate(() => window.__merrick.life().parked);
  await tab(page, 'Display');
  await page.locator('#render').check();
  await expect.poll(async () => (await fleet(page)).map).toBe(0);
  const f = await fleet(page);
  expect(sum(f.parked)).toBe(parked);
  expect(sum(f.moving)).toBeGreaterThan(50);
  expect(f.moving[2] + f.parked[2], 'from up here none has to be round').toBe(0);
  await page.locator('#render').uncheck();
  await expect.poll(() => fleet(page)).toEqual({ map: 110 });
});

test('on the street the cars close by are round, and those behind one are left out', async ({ page }) => {
  await stand(page, 0, 200); // Merrick Ave
  const parked = await page.evaluate(() => window.__merrick.life().parked),
    seen = [];
  for (let i = 0; i < 8; i++) {
    seen.push(await fleet(page));
    for (let k = 0; k < 6; k++) await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(80);
  }
  expect(seen.every((f) => f.map === 0 && sum(f.parked) === parked)).toBe(true);
  expect(Math.max(...seen.map((f) => f.moving[2]))).toBeGreaterThan(0);
  expect(Math.min(...seen.map((f) => sum(f.moving)))).toBeLessThan(60);
  expect(new Set(seen.map((f) => sum(f.moving))).size).toBeGreaterThan(3); // the ones that are drawn change with where one looks
});

test('parked cars get finer when one comes closer', async ({ page }) => {
  await stand(page, 0, 800); // no parking near here
  await expect.poll(async () => (await fleet(page)).parked.slice(1)).toEqual([0, 0]);
  await button(page, 'Go up').click();
  await expect.poll(async () => (await fleet(page)).map).toBe(110);
  await stand(page, 0, 200); // across from a deck
  await expect.poll(async () => sum((await fleet(page)).parked.slice(1))).toBeGreaterThan(10);
  await button(page, 'Go up').click();
  await expect.poll(async () => (await fleet(page)).map).toBe(110);
});

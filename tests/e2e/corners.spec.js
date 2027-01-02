// The round street corners: one walks down their ramps, and bollards stand on them.
import { button, colors, expect, flat, spot, test } from './helpers.js';

/** How high the ground is at a place on the board, in ft. */
const high = (page, p) => page.evaluate((at) => window.__merrick.ground(at), p);

test('the sidewalk goes down to the street at a crosswalk, and one can stand on the way', async ({ page }) => {
  // on the crosswalk over Merrick Ave, at the foot of the ramp beside it, halfway up and on the sidewalk
  const [street, foot, half, top] = await Promise.all([[-20, 86], [-4.9, 86], [-2.5, 86], [4, 86]].map((p) => high(page, p)));
  expect(top - street).toBeCloseTo(0.5, 2);
  expect(foot - street).toBeLessThan(0.1);
  expect(half).toBeGreaterThan(foot + 0.1);
  expect(half).toBeLessThan(top - 0.1);
  await flat(page, 0);
  await button(page, 'Street').click();
  const p = await spot(page, -3, 86);
  await page.mouse.click(p.x, p.y);
  await expect.poll(() => page.evaluate(() => window.__merrick.here?.map(Math.round))).toEqual([-3, 86]);
});

test('the bike path stays green and as wide all the way down to the street', async ({ page }) => {
  await flat(page, 0);
  await button(page, 'Street').click();
  const p = await spot(page, 4, 78);
  await page.mouse.click(p.x, p.y);
  await expect.poll(() => page.evaluate(() => window.__merrick.here?.map(Math.round))).toEqual([4, 78]);
  await page.waitForTimeout(500);
  // north along Merrick Ave: on the path, at the foot of its ramp, and on the slabs beside it
  const at = await Promise.all([[8, 91, 0.8], [7, 95.5, 0.4], [9, 95.5, 0.4], [11.8, 95.5, 0.4], [4, 89.5, 0.8]].map((q) => spot(page, ...q))),
    [path, left, middle, right, walk] = await colors(page, await page.screenshot(), at),
    green = ([r, g]) => g / r;
  expect(green(path)).toBeGreaterThan(green(walk) + 0.15);
  for (const c of [left, middle, right]) expect(green(c)).toBeGreaterThan(green(walk) + 0.15);
});

test('bollards show from close by and on the street, and take nothing from the map from high up', async ({ page }) => {
  const shown = () => page.evaluate(() => window.__merrick.life().posts.bars);
  await flat(page, 0);
  await expect.poll(shown).toBe(false);
  for (let i = 0; i < 6; i++) await page.locator('#zin').click();
  await expect.poll(shown).toBe(true);
  for (let i = 0; i < 6; i++) await page.locator('#zout').click();
  await expect.poll(shown).toBe(false);
  await button(page, 'Street').click();
  const p = await spot(page, 4, 78);
  await page.mouse.click(p.x, p.y);
  await expect.poll(shown).toBe(true);
  await button(page, 'Go up').click();
  await expect.poll(shown).toBe(false);
});

test('bollards stand on every corner of Merrick Ave', async ({ page }) => {
  const posts = await page.evaluate(() => window.__merrick.life().posts.bollards);
  expect(posts.length).toBeGreaterThan(250);
  for (const y of [86, 146, 311, 368, 742, 800]) for (const side of [-1, 1]) expect(posts.filter((p) => Math.abs(p[1] - y) < 9 && (p[0] + 23) * side > 12 && (p[0] + 23) * side < 36).length, `${y}`).toBeGreaterThan(1);
});

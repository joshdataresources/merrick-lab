// The air of the Render look: the light of a low sun, and an export that has it as the screen does.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { button, colors, expect, spot, tab, test } from './helpers.js';

const pick = (page, name) => page.locator(`#time [data-pick="${name}"]`).click();
const still = (page) => expect.poll(() => page.evaluate(() => window.__merrick.still()), { timeout: 60_000 }).toBeGreaterThanOrEqual(1);

test.beforeEach(async ({ page }) => {
  await tab(page, 'Display');
  await page.locator('[data-show=life]').uncheck(); // so nobody walks through the picture
  await button(page, 'Street').click();
  const p = await spot(page, 640, -288, 0.8); // the paving by the station
  await page.mouse.click(p.x, p.y);
  await expect(button(page, 'Go up')).toBeVisible();
  for (let i = 0; i < 18; i++) await page.keyboard.press('ArrowLeft'); // to the west, where the sun goes down
});

test('at golden hour the sun gets into the street, and its light is warm', async ({ page }) => {
  // the paving in the sun a few steps ahead
  const ground = async () => colors(page, await page.screenshot(), [await spot(page, 622, -290, 0)]).then(([c]) => c);
  await pick(page, 'golden');
  await still(page);
  const [r, , b] = await ground();
  expect(r / b, `${[r, b]}`).toBeGreaterThan(1.25);
  expect(r).toBeGreaterThan(170);
  await pick(page, 'day');
  await still(page);
  const [r2, , b2] = await ground();
  expect(r2 / b2, `${[r2, b2]}`).toBeLessThan(1.15);
});

test('an export has the haze, the light and the colors that are on the screen', async ({ page }) => {
  test.slow();
  for (const time of ['golden', 'night']) {
    await pick(page, time);
    await still(page);
    // between the panels and under the hint, from the sky down to the ground
    const { width, height } = page.viewportSize(),
      places = [0.2, 0.3, 0.45, 0.6, 0.75].flatMap((y) => [0.32, 0.42, 0.52, 0.62].map((x) => ({ x: x * width, y: y * height }))),
      seen = await colors(page, await page.screenshot(), places),
      [d] = await Promise.all([page.waitForEvent('download'), button(page, 'Export view').click()]),
      dir = mkdtempSync(join(tmpdir(), 'merrick-'));
    await d.saveAs(join(dir, 'v.zip'));
    execFileSync('unzip', ['-qq', join(dir, 'v.zip'), '-d', dir]);
    await expect(button(page, 'Export view')).toBeEnabled();
    const saved = await colors(page, readFileSync(join(dir, 'render.png')), places),
      off = seen.map((c, i) => Math.max(...c.map((v, k) => Math.abs(v - saved[i][k]))));
    // a place right on an edge may differ
    expect(off.filter((v) => v > 12).length, `${time}: ${off}`).toBeLessThanOrEqual(2);
  }
});

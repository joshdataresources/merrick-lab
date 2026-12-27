// What is past the edge of the board: a faded suburb, in both looks. And the texture of the ground and the roofs on the map.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BIG, button, expect, flat, look as style, spot, tab, tap, test } from './helpers.js';

const around = (page) => page.evaluate(() => window.__merrick.around()),
  // [x, y] in the design's axes. The board ends at -1852 and 2210 ft, and at -1741 and 1386 ft
  NEAR = [-2100, 900],
  FAR = [-3900, 900],
  LAWN = [500, 1100], // the open lawn of the school, clear of its name
  drawn = (page) => page.waitForFunction(() => window.__merrick.still() >= 1, null, { timeout: 60_000 });
/** Straight down on the whole board, with more of what is around it. */
const above = async (page) => {
  await page.locator('#look').click();
  await page.locator('#all').click();
  await page.waitForTimeout(500);
};
/** How much there is to see around some places, as the spread of the brightness of 41 by 41 points. */
const detail = async (page, places, png) =>
  page.evaluate(async ([src, at]) => {
    const i = await createImageBitmap(await (await fetch(src)).blob()),
      c = new OffscreenCanvas(innerWidth, innerHeight).getContext('2d');
    c.drawImage(i, 0, 0, innerWidth, innerHeight);
    return at.map(({ x, y }) => {
      const d = c.getImageData(Math.round(x) - 20, Math.round(y) - 20, 41, 41).data,
        l = Array.from({ length: 41 * 41 }, (_, k) => 0.2126 * d[k * 4] + 0.7152 * d[k * 4 + 1] + 0.0722 * d[k * 4 + 2]),
        mean = l.reduce((a, v) => a + v, 0) / l.length;
      return Math.sqrt(l.reduce((a, v) => a + (v - mean) ** 2, 0) / l.length);
    });
  }, [`data:image/png;base64,${(png || (await page.screenshot())).toString('base64')}`, await Promise.all(places.map((p) => spot(page, ...p)))]);

test('past the edge the streets and houses go on and fade away, on the map and in the Render look', async ({ page }) => {
  await above(page);
  const [near, far] = await detail(page, [NEAR, FAR]);
  expect(near).toBeGreaterThan(8);
  expect(far).toBeLessThan(near / 4);
  await tab(page, 'Display');
  await page.locator('#render').check();
  await drawn(page);
  const [close, away] = await detail(page, [NEAR, FAR]);
  expect(close).toBeGreaterThan(4);
  expect(away).toBeLessThan(close / 4);
});

test('the suburb goes with the board: not for Today, which has the real streets, and without trees when they are off', async ({ page }) => {
  expect(await around(page)).toEqual({ homes: true, trees: true });
  await tab(page, 'Today');
  expect(await around(page)).toEqual({ homes: false, trees: false });
  await tab(page, 'Display');
  expect(await around(page)).toEqual({ homes: true, trees: true });
  await page.locator('#show-trees').uncheck();
  expect(await around(page)).toEqual({ homes: true, trees: false });
});

test('the real streets of today do not fade in the Render look, also where they go on past the edge of the board', async ({ page }) => {
  await tab(page, 'Today');
  await above(page);
  await page.locator('#render').check();
  await drawn(page);
  // streets and houses there, 100 to 500 ft past the edge of the board, against the ones on it
  const [out, on] = await detail(page, [[-600, -2050], [-600, -1500]]);
  expect(out).toBeGreaterThan(on * 0.8);
});

test('the ground on the map has a texture, and is plain with white buildings, in the colors of the zones and by use', async ({ page }) => {
  await flat(page);
  const lawn = async () => (await detail(page, [LAWN]))[0];
  const usual = await lawn();
  expect(usual).toBeGreaterThan(1);
  for (const name of ['White mass', 'Zone color']) {
    await style(page, name);
    expect(await lawn(), name).toBeLessThan(0.5);
  }
  await style(page, 'Materials');
  expect(await lawn()).toBeCloseTo(usual, 1);
  await page.locator('#show-uses').check();
  expect(await lawn()).toBeLessThan(0.5);
  await style(page, 'Materials');
  // the screen where a building is shaped. The lawn is in view there, behind the building
  await tap(page, BIG);
  await page.getByRole('button', { name: 'Modify building design details' }).click();
  await page.waitForTimeout(400);
  expect(await lawn()).toBeLessThan(0.5);
});

test('an export shows the suburb in the render, and only the board in the lines and the depth', async ({ page }) => {
  await above(page);
  await tab(page, 'Display');
  const [d] = await Promise.all([page.waitForEvent('download'), button(page, 'Export view').click()]),
    dir = mkdtempSync(join(tmpdir(), 'merrick-'));
  await d.saveAs(join(dir, 'v.zip'));
  execFileSync('unzip', ['-qq', join(dir, 'v.zip'), '-d', dir]);
  const seen = async (n, at) => (await detail(page, [at], readFileSync(join(dir, `${n}.png`))))[0];
  expect(await seen('render', NEAR)).toBeGreaterThan(8);
  for (const n of ['lines', 'depth']) {
    expect(await seen(n, NEAR), n).toBe(0);
    expect(await seen(n, [-690, 700]), n).toBeGreaterThan(1);
  }
  // and it is there again on the screen
  await expect(button(page, 'Export view')).toBeEnabled();
  expect(await around(page)).toEqual({ homes: true, trees: true });
});

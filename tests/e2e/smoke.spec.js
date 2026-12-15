import { expect, test as base } from '@playwright/test';

const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    // fonts come from the web. Tests run without them.
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ contentType: 'text/css', body: '' }));
    await page.goto('/merrick-lab.html');
    await page.waitForFunction(() => window.__merrick && window.__merrick.info().triangles > 0);
    await use(page);
    expect(errors, 'console or page errors').toEqual([]);
  },
});
const hub = (page) => page.getByRole('button', { name: 'Hub massing' }).click();
const tallest = (page) => page.evaluate(() => Math.max(...window.__merrick.B.map((b) => b.H)));

test('opens on the design from the Blender model', async ({ page }) => {
  await expect(page.locator('#load')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Design' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#sum')).toHaveText(
    '97 buildings and 3 parking decks. The tallest is 128 ft, 11 floors. At these heights 41 buildings fit under the cap, 45 need points and 11 go above the limit.',
  );
  await expect(page.locator('#legend')).toContainText('Parking deck');
  // the design's shapes are fixed, so rules that shape new buildings are not offered
  await expect(page.getByLabel('Street wall, times the street width, Ring 1')).toHaveCount(0);
  expect(await page.evaluate(() => window.__merrick.info().triangles)).toBeGreaterThan(100_000);
});

test('raising the caps makes the whole design fit', async ({ page }) => {
  await page.getByLabel('Height cap, ft, Ring 1').fill('130');
  await page.getByLabel('Height cap, ft, Ring 2').fill('100');
  await expect(page.locator('#sum')).toContainText('97 buildings fit under the cap, 0 need points and 0 go above the limit.');
  // the same caps carry over to hub massing
  await hub(page);
  await expect(page.getByLabel('Height cap, ft, Ring 1')).toHaveValue('130');
});

test('tapping a building in the design shows how it does against the rules', async ({ page }) => {
  const id = await page.evaluate(() => window.__merrick.P.findIndex((b) => b.name === 'Grocery building'));
  const p = await page.evaluate((i) => window.__merrick.roof(i), id);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#info')).toContainText('Grocery building');
  await expect(page.locator('#info')).toContainText('96 ft, 7 floors');
  await expect(page.locator('#info')).toContainText('31 ft above the limit');
  // a selection in the design does not carry over to the other buildings
  await hub(page);
  await expect(page.locator('#info')).toBeHidden();
});

test('loads the Merrick model with hub massing downtown', async ({ page }) => {
  await hub(page);
  await expect(page.locator('#sum')).toHaveText('57 buildings replaced on 32 lots. The tallest is 105 ft, 10 floors.');
  await expect(page.locator('.name.pin')).toHaveText('Merrick station');
  // houses, trees and streets are all in the scene
  await expect.poll(() => page.evaluate(() => window.__merrick.info().triangles)).toBeGreaterThan(500_000);
});

test('switches between today and hub massing', async ({ page }) => {
  await page.getByRole('button', { name: 'Today' }).click();
  await expect(page.locator('#sum')).toHaveText('57 downtown buildings today. The tallest is 36 ft.');
  await expect(page.locator('#legend')).not.toContainText('Points floors');
  await page.getByRole('button', { name: 'Hub massing' }).click();
  await expect(page.locator('#legend')).toContainText('Points floors');
});

test('the rules panel changes the massing, refuses bad numbers and resets', async ({ page }) => {
  await hub(page);
  const reset = page.getByRole('button', { name: 'Reset rules' });
  await expect(reset).toBeDisabled();
  const cap = page.getByLabel('Height cap, ft, Ring 1');
  await cap.fill('85');
  await expect(page.locator('#top0')).toHaveText('125 ft');
  expect(await tallest(page)).toBe(125);
  await page.getByLabel('Points floors above the cap, Ring 1').fill('0');
  expect(await tallest(page)).toBeLessThanOrEqual(85);
  await cap.fill('');
  await cap.blur();
  await expect(cap).toHaveValue('85');
  await cap.fill('9999');
  await cap.blur();
  await expect(cap).toHaveValue('250');
  await reset.click();
  await expect(cap).toHaveValue('65');
  expect(await tallest(page)).toBe(105);
});

test('tapping a building shows its numbers', async ({ page }) => {
  await hub(page);
  const p = await page.evaluate(() => window.__merrick.roof(0));
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#info')).toContainText('10 floors, 105 ft');
  await expect(page.locator('#info')).toContainText('1 building, 21 ft');
  await page.keyboard.press('Escape');
  await expect(page.locator('#info')).toBeHidden();
});

test('orbit, zoom, perspective and framing work', async ({ page }) => {
  const cam = () => page.evaluate(() => window.__merrick.cam());
  const start = await cam();
  expect(start.iso).toBe(true);
  await page.mouse.move(500, 600);
  await page.mouse.down();
  await page.mouse.move(620, 560, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => Math.abs((await cam()).pos[0] - start.pos[0])).toBeGreaterThan(100);
  expect(await page.evaluate(() => window.__merrick.sel)).toBeNull();
  await page.locator('#zin').click();
  expect((await cam()).zoom).toBeCloseTo(1.3);
  await page.locator('#cam').click();
  expect((await cam()).iso).toBe(false);
  await page.locator('#all').click();
  await page.locator('#cam').click();
  expect((await cam()).iso).toBe(true);
});

for (const [name, width, height] of [['laptop', 1440, 800], ['iPad', 1024, 768], ['phone', 390, 844]]) {
  test(`fits a ${name} without sideways scroll, station label in view`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.reload();
    await page.waitForFunction(() => window.__merrick && window.__merrick.info().triangles > 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const pin = await page.locator('.name.pin').boundingBox();
    const right = width > 760 ? (await page.locator('#panel').boundingBox()).x : width;
    expect(pin.x).toBeGreaterThan(0);
    expect(pin.x + pin.width).toBeLessThan(right);
  });
}

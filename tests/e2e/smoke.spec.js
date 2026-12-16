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
  await expect(page.locator('#sum')).toHaveText('97 buildings, 3 parking decks and 7 parking lots. The tallest is 128 ft, 11 floors. 65 open lots to build on.');
  await expect(page.locator('#legend')).toContainText('Parking');
  // the design is shown as drawn, with no rules to pass or fail
  await expect(page.locator('#panel input[type="number"]')).toHaveCount(0);
  expect(await page.evaluate(() => window.__merrick.info().triangles)).toBeGreaterThan(100_000);
});

// Safari runs the app without its styles while a stylesheet is loading, which made the whole view black
test('starts without waiting for the web font', async ({ page }) => {
  await page.route('https://fonts.googleapis.com/**', () => {}); // never answers
  await page.goto('/merrick-lab.html', { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__merrick && window.__merrick.info().triangles > 0, null, { timeout: 10_000 });
  await expect(page.locator('#load')).toBeHidden();
});

test('no view mentions rings', async ({ page }) => {
  for (const name of ['Design', 'Hub massing', 'Today']) {
    await page.getByRole('button', { name }).click();
    if (name !== 'Today') {
      // today's view keeps the lot picked in hub massing
      const p = await page.evaluate(() => window.__merrick.roof(0));
      await page.mouse.click(p.x, p.y);
    }
    await expect(page.locator('#info')).toContainText('Walk to the station');
    await expect(page.locator('body')).not.toContainText(/\bring\b/i);
  }
});

test('tapping a building in the design shows its numbers', async ({ page }) => {
  const id = await page.evaluate(() => window.__merrick.P.findIndex((b) => b.name === 'Grocery building'));
  const p = await page.evaluate((i) => window.__merrick.roof(i), id);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#info')).toContainText('Grocery building');
  await expect(page.locator('#info')).toContainText('96 ft');
  await expect(page.locator('#floors')).toHaveText('7');
  await expect(page.locator('#info')).not.toContainText('limit');
  // a selection in the design does not carry over to the other buildings
  await hub(page);
  await expect(page.locator('#info')).toBeHidden();
});

/** Hub massing still draws and can be tapped. */
const tap2 = async (page) => {
  const p = await page.evaluate(() => window.__merrick.roof(0));
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#info')).toContainText('Hub massing');
};
const tap = async (page, name) => {
  const p = await page.evaluate((n) => window.__merrick.roof(window.__merrick.P.findIndex((b) => b.name === n)), name);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#info h2')).toHaveText(name);
};

test('adds and removes floors, keeps them after a reload, and undoes them', async ({ page }) => {
  const info = page.locator('#info'),
    undo = page.getByRole('button', { name: 'Undo' }),
    over = page.getByRole('button', { name: 'Start over' });
  await expect(undo).toBeDisabled();
  await tap(page, 'Grocery building');
  await page.getByRole('button', { name: 'Add a floor' }).click();
  await page.getByRole('button', { name: 'Add a floor' }).click();
  await expect(info).toContainText('119 ft');
  await expect(info).toContainText('As drawn96 ft, 7 floors');
  await expect(page.locator('#sum')).toContainText('1 changed.');
  await expect(page.locator('#legend')).toContainText('Changed');
  await page.reload();
  await page.waitForFunction(() => window.__merrick && window.__merrick.info().triangles > 0);
  await tap(page, 'Grocery building');
  await expect(info).toContainText('119 ft');
  await page.getByRole('button', { name: 'Remove a floor' }).click();
  await expect(info).toContainText('108 ft');
  await over.click();
  await expect(info).toContainText('96 ft');
  await expect(over).toBeDisabled();
  await undo.click();
  await expect(info).toContainText('108 ft');
});

test('the floor buttons work from the keyboard and stop at one floor', async ({ page }) => {
  await tap(page, 'Commercial');
  const less = page.getByRole('button', { name: 'Remove a floor' });
  await less.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('Enter');
  await expect(less).toBeDisabled();
  await expect(page.locator('#floors')).toHaveText('1');
  // focus moves to the button that still works
  await expect(page.getByRole('button', { name: 'Add a floor' })).toBeFocused();
});

test('shows the original lots, and which ones a building stands on', async ({ page }) => {
  const lots = page.getByLabel('Original lots');
  await expect(lots).toBeChecked();
  const lines = () => page.evaluate(() => window.__merrick.info().lines);
  const on = await lines();
  await lots.uncheck();
  await expect.poll(lines).toBeLessThan(on - 2000);
  await tap(page, 'T-5');
  await expect(page.locator('#info')).toContainText(/Original lots\d/);
  // with the new buildings hidden the lots are bare, and there is nothing to tap
  await lots.check();
  const p = await page.evaluate(() => window.__merrick.roof(window.__merrick.P.findIndex((b) => b.name === 'T-5')));
  await page.getByLabel('New buildings').uncheck();
  await expect(page.locator('#info')).toBeHidden();
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#info')).toBeHidden();
  // the lots are drawn on the design's straight streets, so the other views don't offer them
  await hub(page);
  await expect(page.getByLabel('Original lots')).toHaveCount(0);
  expect(await page.evaluate(() => window.__merrick.B.length)).toBe(36);
  await tap2(page);
});

/** Two open lots side by side, each with one house on it. */
const pair = (page) =>
  page.evaluate(() => {
    const { P, links } = window.__merrick;
    return links.find(([i, j]) => [i, j].every((k) => P[k].open && P[k].transect === 'T3' && P[k].houses.length === 1));
  });
const tapLot = async (page) => {
  const [a, b] = await pair(page);
  const p = await page.evaluate((i) => window.__merrick.roof(i), a);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#info h2')).toHaveText('Original lot');
  return [a, b];
};

test('builds on an open lot, and clears it again', async ({ page }) => {
  const info = page.locator('#info');
  await expect(page.locator('#legend')).toContainText('Open lots');
  await tapLot(page);
  // counted once the selection is drawn
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const full = await page.evaluate(() => window.__merrick.info().triangles);
  await expect(info).toContainText('On it now1 building');
  await expect(info).toContainText('Zone in the planT3');
  await page.getByRole('button', { name: 'Add a building' }).click();
  await expect(info.locator('h2')).toHaveText('New building');
  // its house is gone
  await expect.poll(() => page.evaluate(() => window.__merrick.info().triangles)).not.toBe(full);
  await expect(info).toContainText('Height14 ft');
  await expect(info).toContainText('Buildings removed1');
  await expect(page.locator('#sum')).toContainText('98 buildings, 3 parking decks and 7 parking lots.');
  await expect(page.locator('#sum')).toContainText('64 open lots to build on. 1 changed.');
  await page.getByRole('button', { name: 'Add a floor' }).click();
  await expect(page.locator('#floors')).toHaveText('2');
  const a = await page.evaluate(() => window.__merrick.sel);
  await page.getByRole('button', { name: 'Clear the lot' }).click();
  await expect(info.locator('h2')).toHaveText('Original lot');
  await expect.poll(() => page.evaluate(() => window.__merrick.info().triangles)).toBe(full);
  // switching the lots off puts the card away, and their ground can't be tapped
  await page.getByLabel('Original lots').uncheck();
  await expect(info).toBeHidden();
  const p = await page.evaluate((i) => window.__merrick.roof(i), a);
  await page.mouse.click(p.x, p.y);
  await expect(info).toBeHidden();
});

test('puts parking on an open lot, takes in the lot next door, and switches it to a building', async ({ page }) => {
  const info = page.locator('#info'),
    [, b] = await tapLot(page);
  await page.getByRole('button', { name: 'Add parking' }).click();
  await expect(info.locator('h2')).toHaveText('New parking');
  await page.getByRole('button', { name: 'Add a level' }).click();
  await expect(info).toContainText('Height23 ft');
  await expect(info).toContainText(/Parking area[\d,]+ sq ft/);
  await page.getByRole('button', { name: 'Combine with a neighbor' }).click();
  const p = await page.evaluate((i) => window.__merrick.roof(i), b);
  await page.mouse.click(p.x, p.y);
  await expect(info.locator('h2')).toHaveText('New parking, combined');
  await expect(info).toContainText('Buildings removed2');
  await page.getByRole('button', { name: 'Convert to a building' }).click();
  await expect(info.locator('h2')).toHaveText('New building, combined');
  await expect(page.locator('#floors')).toHaveText('2');
  // it is all still there after a reload
  await page.reload();
  await page.waitForFunction(() => window.__merrick && window.__merrick.info().triangles > 0);
  await expect(page.locator('#sum')).toContainText('98 buildings');
  await expect(page.locator('#sum')).toContainText('63 open lots to build on.');
});

test('parking has levels, down to a surface lot', async ({ page }) => {
  await tap(page, 'Two-level parking deck');
  const less = page.getByRole('button', { name: 'Remove a level' });
  await expect(page.locator('#floors')).toHaveText('2');
  await less.click();
  await less.click();
  await expect(page.locator('#floors')).toHaveText('0');
  await expect(page.locator('#info')).toContainText('HeightSurface parking');
  await expect(less).toBeDisabled();
  await expect(page.locator('#sum')).toContainText('97 buildings, 2 parking decks and 8 parking lots.');
  await page.getByRole('button', { name: 'Add a level' }).click();
  await page.getByRole('button', { name: 'Add a level' }).click();
  await expect(page.locator('#info')).toContainText('367 spaces');
});

test('turns a building into parking', async ({ page }) => {
  await tap(page, 'Grocery building');
  await page.getByRole('button', { name: 'Convert to parking' }).click();
  await expect(page.locator('#info h2')).toHaveText('Grocery building, now parking');
  await expect(page.locator('#sum')).toContainText('96 buildings, 4 parking decks and 7 parking lots.');
  await page.getByRole('button', { name: 'Convert to a building' }).click();
  await expect(page.locator('#info h2')).toHaveText('Grocery building');
  await expect(page.locator('#sum')).not.toContainText('changed');
});

test('turns parking into a building', async ({ page }) => {
  await tap(page, 'Two-level parking deck');
  await expect(page.locator('#info')).toContainText('367');
  await expect(page.getByRole('button', { name: 'Add a floor' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Convert to a building' }).click();
  await expect(page.locator('#sum')).toContainText('98 buildings, 2 parking decks and 7 parking lots.');
  await expect(page.locator('#info h2')).toHaveText('Former two-level parking deck');
  await expect(page.locator('#info')).toContainText('Parking removed367 spaces');
  await page.getByRole('button', { name: 'Add a floor' }).click();
  await expect(page.locator('#floors')).toHaveText('2');
});

test('combines a building with the one next to it', async ({ page }) => {
  await tap(page, 'Library Row, lot 3');
  await page.getByRole('button', { name: 'Combine with a neighbor' }).click();
  await expect(page.locator('#info')).toContainText('outlined in orange');
  // a tap somewhere else changes nothing, and Escape cancels
  const at = (n) => page.evaluate((m) => window.__merrick.roof(window.__merrick.P.findIndex((b) => b.name === m)), n);
  let p = await at('Grocery building');
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#info h2')).toHaveText('Library Row, lot 3');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Combine with a neighbor' }).click();
  p = await at('Library Row, lot 4');
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#info h2')).toHaveText('Library Row, lots 3 and 4');
  await expect(page.locator('#floors')).toHaveText('4');
  await expect(page.locator('#sum')).toContainText('96 buildings');
});

test('loads the Merrick model with hub massing downtown', async ({ page }) => {
  await hub(page);
  await expect(page.locator('#sum')).toHaveText('57 buildings replaced on 36 lots. The tallest is 105 ft, 10 floors.');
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
  const cap = page.getByLabel('Height cap, ft');
  await cap.fill('85');
  await expect(page.locator('#top')).toHaveText('125 ft');
  expect(await tallest(page)).toBe(125);
  await page.getByLabel('Points floors above the cap').fill('0');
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

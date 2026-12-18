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
  await expect(page.getByRole('button', { name: 'Design', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#sum')).toHaveText('97 buildings, 3 parking decks and 7 parking lots. The tallest is 128 ft, 11 floors. 67 open lots to build on.');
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
    await page.getByRole('button', { name, exact: true }).click();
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
  await expect(page.locator('#info')).toContainText('96 ft, 7 floors');
  await is(page, 'Building', 7);
  await expect(page.locator('#info')).toContainText('The plan asks for6 to 8 floors');
  await expect(page.locator('#info')).not.toContainText('limit');
  // a selection in the design does not carry over to the other buildings
  await hub(page);
  await expect(page.locator('#info')).toBeHidden();
});

/** The type on the card, and its number of floors or levels. */
const is = async (page, type, n) => {
  await expect(page.locator('#info').getByRole('button', { name: type, exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#count')).toHaveValue(`${n}`);
};
const turnInto = (page, type) => page.locator('#info').getByRole('button', { name: type, exact: true }).click();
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
    over = page.getByRole('button', { name: 'Back to the design' });
  await expect(undo).toBeDisabled();
  await tap(page, 'Grocery building');
  await page.getByRole('button', { name: 'Add a floor' }).click();
  await page.getByRole('button', { name: 'Add a floor' }).click();
  await expect(info).toContainText('119 ft');
  await expect(info).toContainText('As drawn96 ft, 7 floors');
  await expect(page.locator('#sum')).toContainText('1 changed.');
  await expect(page.locator('#legend')).toContainText('Buildings, changed');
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
  await is(page, 'Building', 1);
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
    return links.find(([i, j]) => [i, j].every((k) => P[k].open && P[k].zone === 'T3' && P[k].houses.length === 1));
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
  await expect(page.locator('#legend')).toContainText('T3 lots');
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
  await expect(info).toContainText('Height37 ft, 3 floors');
  await is(page, 'Building', 3);
  await expect(info).toContainText('Buildings removed1');
  await expect(page.locator('#sum')).toContainText('98 buildings, 3 parking decks and 7 parking lots.');
  await expect(page.locator('#sum')).toContainText('66 open lots to build on. 1 changed.');
  await page.getByRole('button', { name: 'Remove a floor' }).click();
  await is(page, 'Building', 2);
  const a = await page.evaluate(() => window.__merrick.sel);
  await info.getByRole('button', { name: 'Erase' }).click();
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
  await expect(info).toContainText('Height23 ft, 2 levels');
  await expect(info).toContainText(/ParkingAbout \d+ spaces/);
  await expect(info).toContainText(/Parking area[\d,]+ sq ft/);
  await page.getByRole('button', { name: 'Combine with a neighbor' }).click();
  const p = await page.evaluate((i) => window.__merrick.roof(i), b);
  await page.mouse.click(p.x, p.y);
  await expect(info.locator('h2')).toHaveText('New parking, combined');
  await expect(info).toContainText('Buildings removed2');
  await turnInto(page, 'Building');
  await expect(info.locator('h2')).toHaveText('New building, combined');
  await is(page, 'Building', 3);
  // it is all still there after a reload
  await page.reload();
  await page.waitForFunction(() => window.__merrick && window.__merrick.info().triangles > 0);
  await expect(page.locator('#sum')).toContainText('98 buildings');
  await expect(page.locator('#sum')).toContainText('65 open lots to build on.');
});

test('sets the floors on the model: typed, stepped, or by pulling the roof', async ({ page }) => {
  const info = page.locator('#info'),
    box = page.getByRole('group', { name: 'Number of floors' }),
    undo = page.getByRole('button', { name: 'Undo' }),
    up = page.getByRole('button', { name: 'Pull the roof up or down' });
  await expect(box).toBeHidden();
  await tap(page, 'Grocery building');
  await expect(box).toContainText('floors');
  await expect(box.getByRole('spinbutton')).toHaveValue('7');
  await box.getByRole('spinbutton').fill('12');
  await page.keyboard.press('Enter');
  await is(page, 'Building', 12);
  await expect(info).toContainText(', 12 floors');
  await undo.click(); // one step, not five
  await is(page, 'Building', 7);
  await expect(undo).toBeDisabled();
  await box.getByRole('button', { name: 'One floor less' }).click();
  await is(page, 'Building', 6);
  // the card's number can be typed over too, and refuses what is not a number of floors
  await page.locator('#count').fill('9');
  await page.keyboard.press('Enter');
  await expect(box.getByRole('spinbutton')).toHaveValue('9');
  await page.locator('#count').fill('');
  await page.keyboard.press('Tab');
  await is(page, 'Building', 9);
  // pulling the roof: down to fewer floors, and Escape puts it back
  const grab = async (dy) => {
    const h = await up.boundingBox();
    await page.mouse.move(h.x + 15, h.y + 15);
    await page.mouse.down();
    await page.mouse.move(h.x + 15, h.y + 15 + dy, { steps: 6 });
  };
  await grab(500);
  await expect(page.locator('#size')).toHaveText(/^1 floor, \d+ ft$/);
  await expect(box).toBeHidden();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await is(page, 'Building', 9);
  await grab(500);
  await page.mouse.up();
  await is(page, 'Building', 1);
  await grab(-60);
  await page.mouse.up();
  await expect(async () => expect(+(await page.locator('#count').inputValue())).toBeGreaterThan(3)).toPass();
  // it has nothing to do with the view, or with an open lot
  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
  await tapLot(page);
  await expect(box).toBeHidden();
  await expect(up).toBeHidden();
});

test('parking has levels, down to a surface lot', async ({ page }) => {
  await tap(page, 'Two-level parking deck');
  const less = page.getByRole('button', { name: 'Remove a level' }),
    more = page.getByRole('button', { name: 'Add a level' });
  await is(page, 'Parking', 2);
  await less.click();
  await less.click();
  await is(page, 'Parking', 0);
  await expect(page.locator('#info')).toContainText('HeightSurface parking');
  await expect(less).toBeDisabled();
  await expect(page.locator('#sum')).toContainText('97 buildings, 2 parking decks and 8 parking lots.');
  await more.click();
  await more.click();
  await expect(page.locator('#info')).toContainText('367 spaces');
});

test('switches a building to parking, and brings it back', async ({ page }) => {
  await tap(page, 'Grocery building');
  await turnInto(page, 'Building'); // it already is one
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await turnInto(page, 'Parking');
  await expect(page.locator('#info h2')).toHaveText('Grocery building, now parking');
  await is(page, 'Parking', 2);
  await expect(page.locator('#sum')).toContainText('96 buildings, 4 parking decks and 7 parking lots.');
  await turnInto(page, 'Building');
  await expect(page.locator('#info h2')).toHaveText('Grocery building');
  await is(page, 'Building', 7);
  await expect(page.locator('#sum')).not.toContainText('changed');
});

test('switches parking to a building that follows its zone', async ({ page }) => {
  await tap(page, 'Two-level parking deck');
  await expect(page.locator('#info')).toContainText('367 spaces');
  await turnInto(page, 'Building');
  await expect(page.locator('#sum')).toContainText('98 buildings, 2 parking decks and 7 parking lots.');
  await expect(page.locator('#info h2')).toHaveText('Former two-level parking deck');
  await expect(page.locator('#info')).toContainText('Zone in the planT5, station core');
  await is(page, 'Building', 6);
  await expect(page.locator('#info')).toContainText('Parking removed367 spaces');
});

const named = (page, name) => page.evaluate((n) => window.__merrick.P.findIndex((b) => b.name === n), name);
const roof = async (page, name) => page.evaluate((i) => window.__merrick.roof(i), await named(page, name));
/** Where every mass stands, as text, without the ground that opens up when one leaves it. */
const places = (page) => page.evaluate(() => window.__merrick.P.filter((b) => b.slot === undefined).map((b) => JSON.stringify([b.layers.map((l) => l.polys), b.foot, b.up])));
/** Presses on one mass and drags it. Leaves the button down. */
const hold = async (page, name, dx, dy) => {
  const p = await roof(page, name);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + dx, p.y + dy, { steps: 5 });
};

test('drags one building and leaves the view and every other one where they are', async ({ page }) => {
  const cam = () => page.evaluate(() => window.__merrick.cam()),
    info = page.locator('#info'),
    i = await named(page, 'Library Row, lot 3'),
    view = await cam(),
    was = await places(page),
    p = await roof(page, 'Library Row, lot 3');
  await hold(page, 'Library Row, lot 3', -120, 150);
  // it follows the pointer before it is let go, and the design has not changed yet
  expect(await places(page)).toEqual(was);
  await page.mouse.up();
  const now = await places(page);
  expect(now.map((b, k) => (b === was[k] ? null : k)).filter((k) => k !== null)).toEqual([i]);
  expect(await cam()).toEqual(view);
  const q = await roof(page, 'Library Row, lot 3');
  expect([q.x - p.x, q.y - p.y]).toEqual([expect.closeTo(-120, 0), expect.closeTo(150, 0)]);
  await expect(info.locator('h2')).toHaveText('Library Row, lot 3');
  await expect(info).toContainText(/Moved[\d,]+ ft/);
  await expect(info).not.toContainText('Walk to the station');
  await expect(page.locator('#sum')).toContainText('1 changed.');
  // it is still there after a reload, and goes back in one tap
  await page.reload();
  await page.waitForFunction(() => window.__merrick && window.__merrick.info().triangles > 0);
  expect(await places(page)).toEqual(now);
  await tap(page, 'Library Row, lot 3');
  await page.getByRole('button', { name: 'Put it back' }).click();
  expect(await places(page)).toEqual(was);
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(await places(page)).toEqual(now);
});

test('drags parking on its own too, and Escape lets go without moving it', async ({ page }) => {
  const was = await places(page),
    i = await named(page, 'Long garage');
  await hold(page, 'Long garage', 60, 90);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await places(page)).toEqual(was);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await hold(page, 'Long garage', 60, 90);
  await page.mouse.up();
  expect((await places(page)).map((b, k) => (b === was[k] ? null : k)).filter((k) => k !== null)).toEqual([i]);
});

test('a building dragged onto parking stands on its roof', async ({ page }) => {
  const a = await roof(page, 'Library Row, lot 3'),
    b = await roof(page, 'Two-level parking deck');
  await hold(page, 'Library Row, lot 3', b.x - a.x, b.y - a.y + 30);
  await page.mouse.up();
  await expect(page.locator('#info')).toContainText('Stands onTwo-level parking deck');
  await expect(page.locator('#info')).toContainText('Its roof is at');
});

const tool = (page, name) => page.locator('#blocks').getByRole('button', { name, exact: true });
/** A lot by its number in the regulating plan. part: what is left of one that is shared. */
const lot = (page, k, part = false) =>
  page.evaluate(([n, p]) => window.__merrick.P.findIndex((b) => b.into === undefined && b.open && b.on.length === 1 && b.on[0] === n && (b.slot !== undefined) === p), [k, part]);
const at = async (page, k, part) => page.evaluate((i) => window.__merrick.roof(i), await lot(page, k, part));
const BROWN = 498; // the big T5 lot in the middle of the block
const covers = async (page) => Number((await page.locator('#info dd').first().innerText()).replace(/\D/g, ''));

test('clears the board and brings the design back', async ({ page }) => {
  const sum = page.locator('#sum'),
    drawn = await sum.innerText(),
    was = await places(page);
  await tool(page, 'Clear board').click();
  await expect(sum).toHaveText('The board is empty. 155 open lots to build on.');
  await expect(page.locator('#park')).toHaveText('Parking on the board: 0 spaces, 0 sq ft on all levels. In your design: about 1,395 spaces, 962,805 sq ft on all levels.');
  // still empty after a reload
  await page.reload();
  await page.waitForFunction(() => window.__merrick && window.__merrick.info().triangles > 0);
  await expect(sum).toContainText('The board is empty.');
  await page.getByRole('button', { name: 'Back to the design' }).click();
  await expect(sum).toHaveText(drawn);
  expect(await places(page)).toEqual(was);
});

test('puts parking and houses on the parks along Sunrise, and compares with the spaces there today', async ({ page }) => {
  const info = page.locator('#info'),
    today = page.locator('#today');
  await expect(today).toHaveText('Near the train today: 1,600 spaces, your count. The board has about 205 fewer.');
  await expect(page.locator('#legend').getByText('Parks', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'All', exact: true }).click();
  const tapOn = async (name) => {
    await page.keyboard.press('Escape');
    const p = await roof(page, name);
    await page.mouse.click(p.x, p.y);
    await expect(info.locator('h2')).toHaveText(name);
  };
  await tapOn('Festival area');
  await page.getByRole('button', { name: 'Add parking' }).click();
  await is(page, 'Parking', 2);
  await expect(info).toContainText('ParkingAbout 225 spaces');
  await expect(today).toContainText('The board has about 20 more.');
  await tapOn('Park along Sunrise');
  await page.getByRole('button', { name: 'Add a building' }).click();
  await is(page, 'Building', 3);
  await expect(info).toContainText('Zone in the planPublic parksThe plan asks forNot set');
});

test('drags the parking block onto a lot, pulls it smaller, and puts a building on the rest', async ({ page }) => {
  const info = page.locator('#info');
  await tool(page, 'Clear board').click();
  const from = await tool(page, 'Parking').boundingBox(),
    to = await at(page, BROWN);
  await page.mouse.move(from.x + 30, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await expect(page.locator('#chip')).toBeVisible();
  await page.mouse.up();
  await expect(page.locator('#chip')).toBeHidden();
  await expect(info.locator('h2')).toHaveText('New parking');
  await is(page, 'Parking', 2);
  const full = await covers(page);
  expect(full).toBeGreaterThan(200_000);
  // pull the east side in
  const side = page.getByRole('button', { name: 'Stretch the east side' });
  await expect(side).toBeVisible();
  const h = await side.boundingBox();
  await page.mouse.move(h.x + 15, h.y + 15);
  await page.mouse.down();
  await page.mouse.move(h.x - 47, h.y + 58, { steps: 6 });
  await expect(page.locator('#size')).toHaveText(/^\d+ by \d+ ft\n[\d,]+ sq ft\nabout \d+ spaces$/);
  await page.mouse.up();
  await expect.poll(() => covers(page)).toBeLessThan(full - 50_000);
  // the rest of the lot is open again
  await tool(page, 'Building').click();
  await expect(page.locator('#hint')).toContainText('Press and drag across lots');
  const rest = await at(page, BROWN, true);
  await page.mouse.click(rest.x, rest.y);
  await expect(info.locator('h2')).toHaveText('New building');
  await expect(page.locator('#sum')).toContainText('1 building, 1 parking deck');
  await page.keyboard.press('Escape');
  await expect(page.locator('#hint')).toBeHidden();
});

test('covers lots next to each other with one press, and not the one across the street', async ({ page }) => {
  await tool(page, 'Clear board').click();
  await tool(page, 'Parking').click();
  const view = await page.evaluate(() => window.__merrick.cam()),
    stops = [await at(page, 507), await at(page, 509), await at(page, 512)]; // the last one is across the street
  await page.mouse.move(stops[0].x, stops[0].y);
  await page.mouse.down();
  for (const p of stops.slice(1)) await page.mouse.move(p.x, p.y, { steps: 4 });
  await page.mouse.up();
  expect(await page.evaluate(() => window.__merrick.cam())).toEqual(view);
  await expect(page.locator('#info')).toContainText('Original lots2');
  await expect(page.locator('#sum')).toContainText('1 parking deck');
  await expect(page.locator('#sum')).toContainText('153 open lots');
});

test('erases a deck and a building, and takes the same parking over both', async ({ page }) => {
  const info = page.locator('#info'),
    find = (name) => page.evaluate((n) => window.__merrick.P.findIndex((b) => b.name === n), name),
    deck = await find('Two-level parking deck'),
    six = await find('Boulevard, lot 6');
  await tap(page, 'Two-level parking deck');
  const was = await covers(page);
  await info.getByRole('button', { name: 'Erase' }).click();
  // the card shows the ground that opened up
  await expect(info.locator('h2')).toHaveText('Open ground');
  await tool(page, 'Erase').click();
  let p = await page.evaluate((i) => window.__merrick.roof(i), six);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#sum')).toContainText('96 buildings, 2 parking decks');
  await tool(page, 'Parking').click();
  p = await page.evaluate((i) => window.__merrick.roof(i), deck);
  await page.mouse.click(p.x, p.y);
  await expect(info.locator('h2')).toHaveText('New parking');
  expect(Math.abs((await covers(page)) - was)).toBeLessThan(200);
  await page.keyboard.press('Escape');
  // over the ground of the building that was erased
  const west = page.getByRole('button', { name: 'Stretch the west side' });
  await west.focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowUp');
  await expect.poll(() => covers(page)).toBeGreaterThan(was + 1000);
  await expect(west).toBeFocused();
  // Delete erases what is picked
  await page.keyboard.press('Delete');
  await expect(page.locator('#sum')).toContainText('96 buildings, 2 parking decks');
});

test('a second finger zooms and lets go of the building', async ({ page }) => {
  const was = await places(page),
    p = await roof(page, 'Grocery building'),
    send = (type, id, x, y) =>
      page.evaluate(([type, id, x, y]) => document.querySelector('#stage canvas').dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: x, clientY: y, bubbles: true })), [type, id, x, y]);
  await send('pointerdown', 1, p.x, p.y);
  await send('pointermove', 1, p.x + 40, p.y + 40);
  await send('pointerdown', 2, p.x + 100, p.y);
  await send('pointermove', 1, p.x + 80, p.y + 80);
  await send('pointerup', 1, p.x + 80, p.y + 80);
  await send('pointerup', 2, p.x + 100, p.y);
  expect(await places(page)).toEqual(was);
});

test('builds the transect from the plan: fits one building, fills the open lots, fits the rest, and colors by zone', async ({ page }) => {
  const info = page.locator('#info'),
    sum = page.locator('#sum'),
    fill = page.getByRole('button', { name: 'Fill open lots' }),
    all = page.getByRole('button', { name: 'Fit buildings to zones' }),
    undo = page.getByRole('button', { name: 'Undo' });
  await expect(page.locator('#panel')).toContainText('T5 is 6 to 8 floors, T4 is 4 to 6 floors, T3 is 2 to 3 floors. Parking decks have 2 levels.');
  await tap(page, 'Library Row, lot 3');
  await page.getByRole('button', { name: 'Fit to T5' }).click();
  await expect(info).toContainText('6 floors');
  await expect(page.getByRole('button', { name: 'Fit to T5' })).toHaveCount(0);
  await undo.click();
  await fill.click();
  await expect(sum).toContainText('152 buildings, 5 parking decks and 7 parking lots.');
  await expect(sum).toContainText('10 open lots to build on.');
  await expect(fill).toBeDisabled();
  await all.click();
  await expect(sum).toContainText('The tallest is 96 ft, 7 floors.');
  await expect(all).toBeDisabled();
  await page.getByRole('button', { name: 'Color by zone' }).click();
  await expect(page.getByRole('button', { name: 'Color by zone' })).toHaveAttribute('aria-pressed', 'true');
  for (const z of ['T5', 'T4', 'T3', 'Commercial', 'Parking decks']) await expect(page.locator('#legend')).toContainText(z);
  await expect(page.locator('#legend')).not.toContainText('Buildings');
  // each of the two is one step back
  await undo.click();
  await undo.click();
  await expect(sum).toHaveText('97 buildings, 3 parking decks and 7 parking lots. The tallest is 128 ft, 11 floors. 67 open lots to build on.');
});

test('shows the buildings and decks in white, and goes back to color', async ({ page }) => {
  const fills = (name) => page.evaluate((n) => window.__merrick.fills(window.__merrick.P.findIndex((b) => b.name === n)), name),
    white = page.getByRole('button', { name: 'White' }),
    legend = page.locator('#legend'),
    both = async () => [await fills('Grocery building'), await fills('Two-level parking deck')].flat();
  expect(new Set(await both()).size).toBe(2);
  for (const t of ['Buildings', 'Parking']) await expect(legend).toContainText(t);
  await white.click();
  await expect(white).toHaveAttribute('aria-pressed', 'true');
  expect(await both()).toEqual(['#ffffff', '#ffffff']);
  await expect(legend).toContainText('New buildings and decks');
  await expect(legend).not.toContainText('Parking');
  // a change keeps the building white
  await tap(page, 'Grocery building');
  await page.getByRole('button', { name: 'Add a floor' }).click();
  expect(await fills('Grocery building')).toEqual(['#ffffff']);
  await page.getByRole('button', { name: 'Color by type' }).click();
  expect(new Set(await both()).size).toBe(2);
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
  await expect(page.locator('#info')).toContainText('4 floors');
  await expect(page.locator('#sum')).toContainText('96 buildings');
});

test('loads the Merrick model with hub massing downtown', async ({ page }) => {
  await hub(page);
  await expect(page.locator('#sum')).toHaveText('57 buildings replaced on 36 lots. The tallest is 105 ft, 10 floors.');
  await expect(page.locator('#names .name.pin')).toHaveText('Merrick station');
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
    const pin = await page.locator('#names .name.pin').boundingBox();
    const right = width > 760 ? (await page.locator('#panel').boundingBox()).x : width;
    expect(pin.x).toBeGreaterThan(0);
    expect(pin.x + pin.width).toBeLessThan(right);
  });
}

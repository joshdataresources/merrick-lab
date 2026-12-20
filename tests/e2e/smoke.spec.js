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
  await expect(page.locator('#sum')).toHaveText('97 buildings, 3 parking decks and 7 parking lots. The tallest is 128 ft, 11 floors. 59 open lots with a rule to fill.');
  await expect(page.locator('#legend')).toContainText('Parking');
  await expect(tool(page, 'Select')).toHaveAttribute('aria-pressed', 'true');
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
  for (const name of ['Plan', 'Design', 'Hub massing', 'Today']) {
    await page.getByRole('button', { name, exact: true }).click();
    if (name !== 'Today') {
      // today's view keeps the lot picked in hub massing
      const p = name === 'Plan' ? await at(page, 'Fire dept') : await page.evaluate(() => window.__merrick.roof(0));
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
  await expect(page.locator('#zone')).toHaveValue('mix');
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
  await expect(info).toContainText('108 ft');
  // the zone stops at 8 floors
  await expect(page.getByRole('button', { name: 'Add a floor' })).toBeDisabled();
  await expect(info).toContainText('This zone stops here.');
  await expect(info).toContainText('As drawn96 ft, 7 floors');
  await expect(page.locator('#sum')).toContainText('1 changed.');
  await expect(page.locator('#legend')).toContainText('Buildings, changed');
  await page.reload();
  await page.waitForFunction(() => window.__merrick && window.__merrick.info().triangles > 0);
  await tap(page, 'Grocery building');
  await expect(info).toContainText('108 ft');
  await over.click();
  await expect(info).toContainText('96 ft');
  await expect(over).toBeDisabled();
  await undo.click();
  await expect(info).toContainText('108 ft');
});

test('the floor buttons work from the keyboard and stop at one floor', async ({ page }) => {
  // below its zone, and free of the rules
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await page.getByLabel('Hold buildings to the rules').uncheck();
  await page.getByRole('button', { name: 'Design', exact: true }).click();
  await tap(page, 'Commercial');
  const less = page.getByRole('button', { name: 'Remove a floor' });
  await less.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('Enter');
  await expect(less).toBeDisabled();
  await is(page, 'Building', 1);
  // focus stays on the card
  expect(await page.evaluate(() => document.getElementById('info').contains(document.activeElement))).toBe(true);
});

/** The lot under a point of the plan, or with a name, as it is now. */
const lotAt = (page, what) =>
  page.evaluate((w) => {
    const { P } = window.__merrick,
      here = P.filter((b) => b.cell && b.into === undefined);
    if (typeof w === 'string') return here.find((b) => b.name === w).id;
    const inside = ([r]) => r.reduce((odd, [x0, y0], i) => {
      const [x1, y1] = r[(i + r.length - 1) % r.length];
      return y0 > w[1] !== y1 > w[1] && w[0] < ((x1 - x0) * (w[1] - y0)) / (y1 - y0) + x0 ? !odd : odd;
    }, false);
    return here.find((b) => b.foot.some(inside)).id;
  }, what);
/** Where to tap for it. */
const at = async (page, what) => page.evaluate((i) => window.__merrick.roof(i), await lotAt(page, what));
/** A point in the design's axes on the screen, h ft up. */
const spot = (page, x, y, h = 0) => page.evaluate(([x, y, h]) => window.__merrick.at([x, y], h), [x, y, h]);
const tool = (page, name) => page.locator('#blocks').getByRole('button', { name, exact: true });
const masses = (page) => page.evaluate(() => window.__merrick.P.filter((b) => b.into === undefined && !b.cell).length);
const covers = async (page) => Number((await page.locator('#info dt', { hasText: /^(Covers|Size)$/ }).locator('+ dd').innerText()).replace(/\D/g, ''));
const HOUSE = [-690, 700], // a T3 lot with a house on it
  PINK = [-232, 1134], // the parking lot west of Merrick Ave, with an existing building on it
  SMALL = [-520, 270]; // in the block with four small buildings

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
  await is(page, 'Building', 8); // the most in its zone
  await expect(box.getByRole('button', { name: 'One floor more' })).toBeDisabled();
  await undo.click();
  await is(page, 'Building', 7);
  await expect(undo).toBeDisabled();
  // without the rules it can have any number, in one step back
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await page.getByLabel('Hold buildings to the rules').uncheck();
  await page.getByRole('button', { name: 'Design', exact: true }).click();
  await tap(page, 'Grocery building');
  await box.getByRole('spinbutton').fill('12');
  await page.keyboard.press('Enter');
  await is(page, 'Building', 12);
  await expect(info).toContainText(', 12 floors');
  await undo.click();
  await is(page, 'Building', 7);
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
  const p = await at(page, HOUSE);
  await page.mouse.click(p.x, p.y);
  await expect(info.locator('h2')).toHaveText('Lot');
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
  await expect(page.locator('#zone')).toHaveValue('mix');
  await is(page, 'Building', 6);
  await expect(page.locator('#info')).toContainText('Parking removed367 spaces');
});

const named = (page, name) => page.evaluate((n) => window.__merrick.P.findIndex((b) => b.name === n), name);
const roof = async (page, name) => page.evaluate((i) => window.__merrick.roof(i), await named(page, name));
/** Where every mass stands, as text, without the ground that opens up when one leaves it. */
const places = (page) => page.evaluate(() => window.__merrick.P.filter((b) => !b.cell).map((b) => JSON.stringify([b.layers.map((l) => l.polys), b.foot, b.up])));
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

test('every tool goes back to Select, and Select always drags', async ({ page }) => {
  const hint = page.locator('#hint'),
    was = await places(page);
  await expect(hint).toBeHidden();
  for (const name of ['Building', 'Parking', 'Cut', 'Merge', 'Erase']) {
    await tool(page, name).click();
    await expect(tool(page, name)).toHaveAttribute('aria-pressed', 'true');
    await expect(tool(page, 'Select')).toHaveAttribute('aria-pressed', 'false');
    await expect(hint).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await expect(tool(page, 'Select')).toHaveAttribute('aria-pressed', 'true');
  await expect(hint).toBeHidden();
  // a drop puts the block away, and what it made can be dragged right after
  await tool(page, 'Building').click();
  let p = await at(page, HOUSE);
  await page.mouse.click(p.x, p.y);
  await expect(tool(page, 'Select')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#info h2')).toHaveText('New building');
  await is(page, 'Building', 3);
  await expect(page.getByRole('button', { name: 'Stretch the east side' })).toBeVisible();
  const id = await page.evaluate(() => window.__merrick.sel);
  p = await page.evaluate((i) => window.__merrick.roof(i), id);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x - 60, p.y + 50, { steps: 4 });
  await expect(page.locator('#tag')).toContainText(/\d+ by \d+ ft\nMoved \d+ ft/);
  await page.mouse.up();
  await expect(page.locator('#info')).toContainText(/Moved\d+ ft/);
  expect((await places(page)).slice(0, was.length)).toEqual(was);
});

test('a lot shows its size, its zone and what can go on it', async ({ page }) => {
  const info = page.locator('#info'),
    p = await at(page, HOUSE);
  await page.mouse.move(p.x, p.y);
  await expect(page.locator('#tag')).toHaveText(/^(Up to )?\d+ by \d+ ft\n[\d,]+ sq ft$/);
  await page.mouse.click(p.x, p.y);
  await expect(info.locator('h2')).toHaveText('Lot');
  await expect(info).toContainText(/On it today\d house/);
  await expect(page.locator('#zone')).toHaveValue('T3');
  const full = await page.evaluate(() => window.__merrick.info().triangles);
  // a straight box is smaller than the whole lot, and the card can switch it back
  await page.getByRole('button', { name: 'Straight box' }).click();
  await page.getByRole('button', { name: 'Add a building' }).click();
  await is(page, 'Building', 3);
  const box = await covers(page);
  await expect(info).toContainText('This zone stops here.');
  await expect.poll(() => page.evaluate(() => window.__merrick.info().triangles)).not.toBe(full); // its house is gone
  await info.getByRole('button', { name: 'Erase' }).click();
  await page.mouse.click(p.x, p.y);
  await page.getByRole('button', { name: 'Whole lot' }).click();
  await page.getByRole('button', { name: 'Add parking' }).click();
  await is(page, 'Parking', 2);
  expect(await covers(page)).toBeGreaterThanOrEqual(box);
  await expect(info).toContainText(/ParkingAbout \d+ spaces/);
  // with the open lots switched off the card goes, and their ground can't be tapped
  await info.getByRole('button', { name: 'Erase' }).click();
  await page.getByLabel('Open lots').uncheck();
  await page.mouse.click(p.x, p.y);
  await expect(info).toBeHidden();
  // a block brings them back for as long as it is there
  await tool(page, 'Building').click();
  await page.mouse.click(p.x, p.y);
  await expect(info.locator('h2')).toHaveText('New building');
});

test('cuts the building on the slanted street into five, with taps', async ({ page }) => {
  const i = 90,
    n = await masses(page),
    b = await page.evaluate((k) => { const { layers, H } = window.__merrick.P[k]; return { r: layers[0].polys[0][0], H }; }, i),
    ys = b.r.map((p) => p[1]),
    [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  await tool(page, 'Cut').click();
  for (let k = 1; k < 5; k++) {
    const y = y0 + ((y1 - y0) * k) / 5,
      xs = b.r.flatMap(([x, v], j) => { const [x2, v2] = b.r[(j + 1) % b.r.length]; return v > y !== v2 > y ? [x + ((x2 - x) * (y - v)) / (v2 - v)] : []; }).sort((p, q) => p - q),
      p = await spot(page, (xs[0] + xs[1]) / 2, y, b.H);
    await page.mouse.move(p.x, p.y);
    // both parts are measured before the cut
    await expect(page.locator('#tag')).toHaveText(/by \d+ ft\n.*by \d+ ft/);
    await page.mouse.click(p.x, p.y);
    await expect.poll(() => masses(page)).toBe(n + k);
  }
  await expect(tool(page, 'Cut')).toHaveAttribute('aria-pressed', 'true');
  // each part is a building of its own
  await tool(page, 'Select').click();
  const p = await page.evaluate((k) => window.__merrick.roof(k), i);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#info h2')).toContainText(', part 1');
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(await masses(page)).toBe(n + 3);
});

test('cuts with a line that is drawn, or into equal parts, and merges them again', async ({ page }) => {
  const n = await masses(page),
    info = page.locator('#info'),
    b = await page.evaluate(() => { const { P } = window.__merrick, g = P.find((x) => x.name === 'Grocery building'), r = g.layers[0].polys[0][0]; return { id: g.id, H: g.H, x: r.map((p) => p[0]), y: r.map((p) => p[1]) }; }),
    top = await page.evaluate(() => { const l = window.__merrick.P.find((x) => x.name === 'Grocery building').layers.filter((x) => x.roof).pop(); return { y: l.y1, p: l.polys[0][0] }; });
  await tool(page, 'Cut').click();
  // straight through the top floor, from just inside one side to past the other
  const xs = top.p.map((p) => p[0]),
    ys = top.p.map((p) => p[1]),
    mid = (Math.min(...xs) + Math.max(...xs)) / 2,
    p = await spot(page, mid, Math.min(...ys) + 8, top.y),
    q = await spot(page, mid, Math.max(...b.y) + 30, top.y);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(q.x, q.y, { steps: 5 });
  await expect(page.locator('#tag')).toContainText('by');
  await page.mouse.up();
  await expect.poll(() => masses(page)).toBeGreaterThan(n);
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.keyboard.press('Escape');
  // from the card
  await tap(page, 'Grocery building');
  const all = await covers(page);
  await page.getByLabel('Equal parts').fill('3');
  await info.getByRole('button', { name: 'Cut', exact: true }).click();
  await expect.poll(() => masses(page)).toBe(n + 2);
  await expect(info.locator('h2')).toHaveText('Grocery building, part 1');
  expect(await covers(page)).toBeLessThan(all * 0.6);
  // a press on one and a drag over the next makes them one again
  await tool(page, 'Merge').click();
  const ids = await page.evaluate(() => window.__merrick.P.filter((x) => x.part && x.into === undefined).map((x) => x.id)),
    [a, c] = await page.evaluate((l) => l.slice(0, 2).map((i) => window.__merrick.roof(i)), ids);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(c.x, c.y, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => masses(page)).toBeLessThan(n + 2);
});

test('dragging a building over the one beside it merges the two', async ({ page }) => {
  const n = await masses(page),
    tag = page.locator('#tag'),
    a = await roof(page, 'Library Row, lot 4'),
    b = await roof(page, 'Library Row, lot 3');
  await hold(page, 'Library Row, lot 4', b.x - a.x, b.y - a.y);
  await expect(tag).toHaveText('Let go to merge with Library Row, lot 3');
  await page.mouse.up();
  await expect(page.locator('#info h2')).toHaveText('Library Row, lots 3 and 4');
  expect(await masses(page)).toBe(n - 1);
  await expect(tag).toBeHidden();
  await page.getByRole('button', { name: 'Undo' }).click();
  // from the card: a button, then a tap on the neighbor. A tap somewhere else changes nothing
  await tap(page, 'Library Row, lot 3');
  await page.getByRole('button', { name: 'Merge with a neighbor' }).click();
  await expect(page.locator('#info')).toContainText('outlined in orange');
  const g = await roof(page, 'Grocery building');
  await page.mouse.click(g.x, g.y);
  await expect(page.locator('#info h2')).toHaveText('Library Row, lot 3');
  await page.mouse.click(a.x, a.y);
  await expect(page.locator('#info h2')).toHaveText('Library Row, lots 3 and 4');
  await expect(page.locator('#sum')).toContainText('96 buildings');
});

test('the parking lot west of Merrick Ave can be mass, parking and mass, over the building there', async ({ page }) => {
  const info = page.locator('#info');
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await page.locator('#town').click();
  const id = await lotAt(page, PINK),
    r = await page.evaluate((i) => window.__merrick.P[i].foot[0][0], id),
    ys = r.map((p) => p[1]),
    [y0, y1] = [Math.min(...ys), Math.max(...ys)],
    x = PINK[0] + 10;
  await tool(page, 'Cut').click();
  for (const k of [0.3, 0.75]) {
    const [p, q] = [await spot(page, x, y0 + (y1 - y0) * k), await spot(page, x + 400, y0 + (y1 - y0) * k)];
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x - (q.x - p.x) * 0.6, p.y, { steps: 4 });
    await page.mouse.up();
  }
  const parts = await page.evaluate(() => window.__merrick.P.filter((b) => b.cell && b.cut && b.into === undefined).map((b) => b.id));
  expect(parts.length).toBeGreaterThanOrEqual(3);
  // the ends become T4, and the middle stays parking
  await page.locator('#blocks .sw', { hasText: 'T4' }).click();
  const ends = [await spot(page, x, y0 + (y1 - y0) * 0.12), await spot(page, x, y0 + (y1 - y0) * 0.9)];
  for (const p of ends) await page.mouse.click(p.x, p.y);
  await page.getByRole('button', { name: 'Design', exact: true }).click();
  // from above, so no house stands in front of a lot
  await page.locator('#look').click();
  for (const [k, name, type, n] of [[0.12, 'Building', 'Building', 4], [0.5, 'Parking', 'Parking', 2], [0.9, 'Building', 'Building', 4]]) {
    await tool(page, name).click();
    const p = await spot(page, x, y0 + (y1 - y0) * k);
    await page.mouse.click(p.x, p.y);
    await is(page, type, n);
  }
  await expect(info).toContainText('4 to 6 floors');
  await expect(page.locator('#sum')).toContainText('99 buildings, 4 parking decks');
});

test('one press covers the whole block with the four small buildings', async ({ page }) => {
  const n = await masses(page),
    block = [505, 506, 507, 509, 508]; // its five lots
  await page.locator('#town').click();
  await tool(page, 'Building').click();
  await page.locator('#look').click();
  await page.locator('#zin').click();
  const stops = await page.evaluate((l) => l.map((i) => window.__merrick.roof(i)), block);
  await page.mouse.move(stops[0].x, stops[0].y);
  await page.mouse.down();
  for (const p of [...stops.slice(1), ...stops]) await page.mouse.move(p.x, p.y, { steps: 6 });
  await page.mouse.up();
  await is(page, 'Building', 4);
  // one mass in place of the four, on every lot
  expect(await masses(page)).toBe(n - 3);
  expect(await covers(page)).toBeGreaterThan(18_500);
  await page.keyboard.press('Escape');
});

test('drags the parking block onto a lot, pulls it smaller, and puts a building on the rest', async ({ page }) => {
  const info = page.locator('#info'),
    BIG = [400, 600]; // the block that is T5 and commercial
  await tool(page, 'Clear board').click();
  await expect(page.locator('#sum')).toContainText('The board is empty.');
  const from = await tool(page, 'Parking').boundingBox(),
    to = await at(page, BIG);
  await page.mouse.move(from.x + 30, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await expect(page.locator('#chip')).toBeVisible();
  await expect(page.locator('#tag')).toContainText('2 levels');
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
  await expect(page.locator('#size')).toHaveText(/^(Up to )?\d+ by \d+ ft\n[\d,]+ sq ft\nabout \d+ spaces$/);
  await page.mouse.up();
  await expect.poll(() => covers(page)).toBeLessThan(full - 50_000);
  // the rest of the lot is open again
  await page.keyboard.press('Escape');
  await tool(page, 'Building').click();
  const rest = await page.evaluate((i) => { const r = window.__merrick.P[i].free[0][0]; const xs = r.map((p) => p[0]), ys = r.map((p) => p[1]); return window.__merrick.at([Math.max(...xs) - 20, (Math.min(...ys) + Math.max(...ys)) / 2]); }, await lotAt(page, BIG));
  await page.mouse.click(rest.x, rest.y);
  await expect(info.locator('h2')).toHaveText('New building');
  await expect(page.locator('#sum')).toContainText('1 building, 1 parking deck');
  // still there after a reload, and the design comes back in one tap
  await page.reload();
  await page.waitForFunction(() => window.__merrick && window.__merrick.info().triangles > 0);
  await expect(page.locator('#sum')).toContainText('1 building, 1 parking deck');
  await page.getByRole('button', { name: 'Back to the design' }).click();
  await expect(page.locator('#sum')).toContainText('97 buildings, 3 parking decks and 7 parking lots.');
});

test('erases with the tool and with the keyboard, and says why a house lot stays as it is', async ({ page }) => {
  await tool(page, 'Erase').click();
  const p = await roof(page, 'Boulevard, lot 6');
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#sum')).toContainText('96 buildings, 3 parking decks');
  await page.keyboard.press('Escape');
  await tap(page, 'Two-level parking deck');
  await page.keyboard.press('Delete');
  await expect(page.locator('#sum')).toContainText('96 buildings, 2 parking decks');
  // stretching from the keyboard
  await tap(page, 'Boulevard, lot 5');
  const was = await covers(page),
    south = page.getByRole('button', { name: 'Stretch the south side' }),
    east = page.getByRole('button', { name: 'Stretch the east side' });
  await east.focus();
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => covers(page)).toBeLessThan(was);
  await expect(east).toBeFocused();
  await expect(south).toBeVisible();
});

test('the plan has its rules in a table, and new buildings follow them', async ({ page }) => {
  const plan = page.getByRole('button', { name: 'Plan', exact: true }),
    design = page.getByRole('button', { name: 'Design', exact: true }),
    rule = (n) => page.getByLabel(n, { exact: true }),
    back = page.getByRole('button', { name: 'Back to the plan' });
  await plan.click();
  for (const [n, v] of [['Least floors in T5, station core', '6'], ['Most floors in T4, downtown', '6'], ['Floors of a new building in T3, residential edge', '3'], ['Most floors in T2, single family', ''], ['Levels of a new parking deck', '2']]) await expect(rule(n)).toHaveValue(v);
  await expect(back).toBeDisabled();
  await design.click();
  await tool(page, 'Building').click();
  const p = await at(page, HOUSE);
  await page.mouse.click(p.x, p.y);
  await is(page, 'Building', 3);
  await plan.click();
  await rule('Most floors in T3, residential edge').fill('2');
  await page.keyboard.press('Enter');
  // the number to start with can't be above the most
  await page.keyboard.press('Tab');
  await expect(rule('Floors of a new building in T3, residential edge')).toHaveValue('2');
  await expect(back).toBeEnabled();
  await design.click();
  await expect(page.locator('#asks')).toContainText('T3 is 2 floors');
  const i = await page.evaluate(() => window.__merrick.P.length - 1);
  expect(await page.evaluate((k) => window.__merrick.P[k].floors, i)).toBe(2);
  // it is all still there after a reload
  await page.reload();
  await page.waitForFunction(() => window.__merrick && window.__merrick.info().triangles > 0);
  expect(await page.evaluate((k) => window.__merrick.P[k].floors, i)).toBe(2);
  await plan.click();
  await back.click();
  await expect(rule('Most floors in T3, residential edge')).toHaveValue('3');
  expect(await page.evaluate((k) => window.__merrick.P[k].floors, i)).toBe(3);
});

test('paints a zone onto lots, one by one or with a drag, and changes it on the card', async ({ page }) => {
  const zone = async (q) => page.evaluate((i) => window.__merrick.P[i].zone, await lotAt(page, q));
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await page.locator('#blocks .sw', { hasText: 'T5' }).first().click();
  const row = await page.evaluate(() => window.__merrick.P.filter((b) => b.cell && b.zone === 'T3' && b.foot[0][0].every(([x, y]) => x > -770 && x < -420 && y > 600 && y < 760)).slice(0, 3).map((b) => b.id)),
    pts = await page.evaluate((l) => l.map((i) => window.__merrick.roof(i)), row);
  await page.mouse.move(pts[0].x, pts[0].y);
  await page.mouse.down();
  for (const p of pts.slice(1)) await page.mouse.move(p.x, p.y, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate((l) => l.map((i) => window.__merrick.P[i].zone), row)).toEqual(['T5', 'T5', 'T5']);
  // one step back
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(await zone(HOUSE)).toBe('T3');
  // a house lot becomes T4 on its card, and then it can be built on
  await page.keyboard.press('Escape');
  const p = await at(page, [-1150, 600]);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#zone')).toHaveValue('T2');
  await page.locator('#zone').selectOption('T4');
  await expect(page.locator('#info')).toContainText('4 to 6 floors');
  expect(await zone([-1150, 600])).toBe('T4');
});

test('fills the open lots, fits the buildings, and colors by zone', async ({ page }) => {
  const info = page.locator('#info'),
    sum = page.locator('#sum'),
    fill = page.getByRole('button', { name: 'Fill open lots' }),
    fit = page.getByRole('button', { name: 'Fit buildings to zones' }),
    undo = page.getByRole('button', { name: 'Undo' }),
    drawn = await sum.innerText();
  await expect(page.locator('#asks')).toHaveText('T5 is 6 to 8 floors, T4 is 4 to 6 floors, T3 is 2 to 3 floors. Parking decks have 2 levels.');
  await tap(page, 'Library Row, lot 3');
  await page.getByRole('button', { name: 'Fit to 6 to 8 floors' }).click();
  await expect(info).toContainText('6 floors');
  await undo.click();
  await fill.click();
  await expect(sum).toContainText('0 open lots with a rule to fill.');
  await expect(fill).toBeDisabled();
  await fit.click();
  await expect(sum).toContainText('The tallest is 96 ft, 7 floors.');
  await expect(fit).toBeDisabled();
  await page.getByRole('button', { name: 'Color by zone' }).click();
  for (const z of ['T5', 'T4', 'T3', 'Parking decks']) await expect(page.locator('#legend')).toContainText(z);
  await undo.click();
  await undo.click();
  await expect(sum).toHaveText(drawn);
});

test('puts parking and houses on the parks along Sunrise, and compares with the spaces there today', async ({ page }) => {
  const today = page.locator('#today');
  await expect(today).toHaveText('Near the train today: 1,600 spaces, your count. The board has about 205 fewer.');
  await page.getByRole('button', { name: 'All', exact: true }).click();
  let p = await at(page, 'Festival area');
  await page.mouse.click(p.x, p.y);
  await page.getByRole('button', { name: 'Add parking' }).click();
  await is(page, 'Parking', 2);
  await expect(today).toContainText(/The board has about \d+ more\./);
  await page.keyboard.press('Escape');
  p = await at(page, 'Park along Sunrise');
  await page.mouse.click(p.x, p.y);
  await page.getByRole('button', { name: 'Add a building' }).click();
  await is(page, 'Building', 3);
  await expect(page.locator('#info')).toContainText('The plan asks forNot set');
});

test('looks straight down, and the plan opens that way', async ({ page }) => {
  const cam = () => page.evaluate(() => { const c = window.__merrick.cam(); return c.pos.map((v, i) => v - c.target[i]); }),
    up = ([x, y, z]) => y / Math.hypot(x, y, z),
    start = await cam();
  await page.locator('#look').click();
  expect(up(await cam())).toBeGreaterThan(0.999);
  await page.locator('#look').click();
  (await cam()).forEach((v, i) => expect(v).toBeCloseTo(start[i], 0));
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  expect(up(await cam())).toBeGreaterThan(0.999);
  // framing it keeps looking down
  await page.locator('#town').click();
  expect(up(await cam())).toBeGreaterThan(0.999);
  await page.getByRole('button', { name: 'Design', exact: true }).click();
  (await cam()).forEach((v, i) => expect(v).toBeCloseTo(start[i], 0));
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
  // the view glides on after a turn. Framing it stops that
  await page.mouse.move(500, 600);
  await page.mouse.down();
  await page.mouse.move(700, 560, { steps: 2 });
  await page.mouse.up();
  await page.locator('#town').click();
  await page.evaluate(() => new Promise((r) => { let n = 8; const f = () => (n-- ? requestAnimationFrame(f) : r()); f(); }));
  (await cam()).pos.forEach((v, i) => expect(v).toBeCloseTo(start.pos[i], 0));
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
    for (const view of ['Plan', 'Design']) {
      await page.getByRole('button', { name: view, exact: true }).click();
      await page.locator('#town').click();
      const bar = await page.locator('#blocks').boundingBox();
      expect(bar.x).toBeGreaterThanOrEqual(0);
      expect(bar.x + bar.width).toBeLessThanOrEqual(width);
      expect(bar.height).toBeLessThan(150);
      // downtown is clear of the bar
      const p = await at(page, PINK);
      expect(p.y < bar.y || p.y > bar.y + bar.height).toBe(true);
    }
    const pin = await page.locator('#names .name.pin').boundingBox();
    const right = width > 760 ? (await page.locator('#panel').boundingBox()).x : width;
    expect(pin.x).toBeGreaterThan(0);
    expect(pin.x + pin.width).toBeLessThan(right);
  });
}

test('on a phone, what is picked can still be taken hold of between its handles', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.locator('#town').click();
  for (const name of ['Grocery building', 'Library Row, lot 3']) {
    const p = await roof(page, name);
    await page.mouse.click(p.x, p.y);
    await expect(page.locator('#info h2')).toHaveText(name);
    await expect(page.getByRole('button', { name: 'Stretch the east side' })).toBeVisible();
    for (const [dx, dy] of [[0, 0], [10, 0], [-10, 0], [0, 10]]) expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).tagName, [p.x + dx, p.y + dy]), name).toBe('CANVAS');
  }
});

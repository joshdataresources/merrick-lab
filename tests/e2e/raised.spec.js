// Parks with parking under them: any park can be raised, with steps up from the street, and the main park is one as it is drawn.
import { button, expect, lotAt, PARK, reload, spot, tap, tapId, test, turnInto } from './helpers.js';

const LOT = [400, 600]; // a big lot with streets around it
const garage = (page, id) => page.evaluate((i) => window.__merrick.garage(i), id);
const gate = (page, id) => page.evaluate((i) => window.__merrick.gate(i), id);
const ground = (page, at) => page.evaluate((p) => window.__merrick.ground(p), at);
const spaces = async (page) => +(await page.locator('#park').innerText()).match(/^About ([\d,]+) spaces/)[1].replace(',', '');
/** Turns what is on the lot into a park that is picked. */
const park = async (page, type = 'Park') => {
  await tap(page, LOT);
  await turnInto(page, type);
  return lotAt(page, LOT);
};

test('a park is raised by levels of parking, with steps up that can be left out, and goes back to the ground', async ({ page }) => {
  const id = await park(page),
    info = page.locator('#info'),
    n = page.locator('#count'),
    steps = page.getByRole('checkbox', { name: 'Steps up from the street' }),
    was = await spaces(page),
    flat = await ground(page, LOT);
  // on the ground there is nothing to climb, and no parking to dress
  await expect(n).toHaveValue('0');
  await expect(steps).toBeDisabled();
  await expect(page.locator('#facade')).toHaveCount(0);
  await expect(info).not.toContainText('Parking under it');
  await button(page, 'Add a level').click();
  await expect(n).toHaveValue('1');
  await expect(info).toContainText('Raised14 ft');
  await expect(info).toContainText('Parking under it1 level');
  await expect(steps).toBeChecked();
  const one = await garage(page, id);
  expect(one).toMatchObject({ floors: 1, steps: { wide: 25 } });
  await expect(info).toContainText(`Steps up from${one.steps.street}`);
  expect(await ground(page, LOT)).toBeCloseTo(one.top, 1);
  expect(await spaces(page)).toBeGreaterThan(was + 50);
  await expect(page.locator('#parkTip')).toHaveAttribute('data-tip', /parking under 2 parks/);
  // as high as is typed, up to the most for parking
  await n.fill('9');
  await n.press('Enter');
  await expect(n).toHaveValue('6');
  await expect(button(page, 'Add a level')).toBeDisabled();
  await n.fill('2');
  await n.press('Enter');
  await expect(info).toContainText('Raised25 ft');
  // the steps climb from the sidewalk to the lawn, never more than a foot at a time
  const { steps: s, top } = await garage(page, id),
    climb = await page.evaluate(([a, b]) => Array.from({ length: 200 }, (_, i) => window.__merrick.ground([0, 1].map((k) => a[k] + ((b[k] - a[k]) * i) / 199))), [s.from, s.to]);
  expect(climb[0]).toBeLessThan(1.5);
  expect(climb.at(-1)).toBeCloseTo(top, 1);
  for (let i = 1; i < climb.length; i++) expect(climb[i] - climb[i - 1]).toBeLessThan(1);
  // its own facade, and without steps
  await page.locator('#facade').selectOption('plants');
  await steps.uncheck();
  expect((await garage(page, id)).steps).toBe(null);
  await expect(info).not.toContainText('Steps up from Sunrise');
  await reload(page);
  await tapId(page, id);
  await expect(n).toHaveValue('2');
  await expect(steps).not.toBeChecked();
  await expect(page.locator('#facade')).toHaveValue('plants');
  // one stands up on it
  await button(page, 'Modify park design details').click();
  await button(page, 'Stand in the park').click();
  await expect(button(page, 'Go up')).toBeVisible();
  const { pos, eye } = await page.evaluate(() => window.__merrick.cam());
  expect(eye).toBeCloseTo(5.5, 1);
  expect(pos[1]).toBeGreaterThan(top + 5);
  await button(page, 'Go back up').click();
  await button(page, 'Done').click();
  // and down again
  for (let i = 0; i < 2; i++) await button(page, 'Remove a level').click();
  await expect(n).toHaveValue('0');
  await expect(button(page, 'Remove a level')).toBeDisabled();
  expect(await garage(page, id)).toBe(null);
  expect(await ground(page, LOT)).toBeCloseTo(flat, 3);
  expect(await spaces(page)).toBe(was);
  await button(page, 'Undo').click();
  expect((await garage(page, id)).floors).toBe(1);
});

test('a line sets how much of a park is raised, with steps up from the rest of it', async ({ page }) => {
  await page.locator('#look').click(); // from above
  const id = await park(page),
    info = page.locator('#info'),
    handle = button(page, 'Move the line where the parking ends');
  await expect(handle).toBeHidden();
  await button(page, 'Add a level').click();
  await expect(handle).toBeVisible();
  const all = await garage(page, id),
    most = await spaces(page);
  expect(all.deep).toBe(all.whole);
  await expect(info).toContainText(`Raised part${Math.round(all.whole)} of ${Math.round(all.whole)} ft`);
  // it is dragged in from the street, and says what that leaves while it goes
  const box = await handle.boundingBox(),
    [x, y] = [box.x + box.width / 2, box.y + box.height / 2],
    turn = await handle.locator('svg').evaluate((el) => +el.style.transform.match(/rotate\((.+)rad\)/)[1]);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - Math.cos(turn) * 60, y - Math.sin(turn) * 60, { steps: 6 });
  await expect(page.locator('#size')).toContainText(/\d+ of \d+ ft\s*about \d+ spaces/);
  await page.mouse.up();
  const part = await garage(page, id);
  expect(part.deep).toBeLessThan(all.whole - 12);
  expect(part.top).toBe(all.top);
  expect(await spaces(page)).toBeLessThan(most);
  await expect(info).toContainText(`Raised part${part.deep} of ${Math.round(all.whole)} ft`);
  await expect(info).toContainText('Steps up fromIts part at street level');
  // from the part at street level up the steps, never more than a foot at a time
  const { from, to } = part.steps,
    climb = await page.evaluate(([a, b]) => Array.from({ length: 200 }, (_, i) => window.__merrick.ground([0, 1].map((k) => a[k] + ((b[k] - a[k]) * (i - 20)) / 170))), [from, to]);
  expect(climb[0]).toBeLessThan(1.5);
  expect(climb.at(-1)).toBeCloseTo(part.top, 1);
  for (let i = 1; i < climb.length; i++) expect(climb[i] - climb[i - 1]).toBeLessThan(1);
  // with the keys too, and it is there again after a reload
  await handle.focus();
  await page.keyboard.press('ArrowLeft');
  const next = await garage(page, id);
  expect(next.deep).not.toBe(part.deep);
  await reload(page);
  expect((await garage(page, id)).deep).toBe(next.deep);
});

test('the line of the main park sets how deep its parking goes, and the park stays', async ({ page }) => {
  await page.locator('#look').click(); // from above
  const id = await lotAt(page, PARK),
    p = await spot(page, 300, -40, 26);
  await page.mouse.click(p.x, p.y);
  const handle = button(page, 'Move the line where the parking ends'),
    all = await garage(page, id),
    most = await spaces(page),
    grass = await ground(page, [300, -40]);
  await expect(page.locator('#info')).toContainText('Parking goes in290 of 290 ft');
  await handle.focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
  const part = await garage(page, id);
  expect(part.deep).toBeLessThan(all.whole);
  expect(await spaces(page)).toBeLessThan(most);
  expect(await ground(page, [300, -40])).toBe(grass);
});

test('a raised park keeps its trees where the Blender design had a parking deck', async ({ page }) => {
  const at = [-263, 165], // a deck with trees on its roof in that design
    id = await lotAt(page, at),
    // where they stand, and that they stand on the lawn
    trees = () => page.evaluate((i) => window.__merrick.treesAt(i), id);
  await tap(page, at);
  await turnInto(page, 'Park');
  const flat = await trees();
  expect(flat.length).toBeGreaterThan(8);
  await button(page, 'Add a level').click();
  await button(page, 'Add a level').click();
  const up = await trees(),
    { top } = await garage(page, id);
  // the steps and the wall around it take a few
  expect(up.length).toBeGreaterThan(flat.length * 0.6);
  for (const [, , y] of up) expect(y).toBeCloseTo(top, 0);
});

test('the opening for cars of a raised park moves like the one of a deck', async ({ page }) => {
  const id = await park(page, 'Plaza'),
    handle = button(page, 'Move the opening for cars');
  await expect(handle).toBeHidden();
  await button(page, 'Add a level').click();
  await expect(handle).toBeVisible();
  const first = await gate(page, id);
  await expect(page.locator('#info dl')).toContainText(`Cars drive in from${first.street}`);
  await handle.focus();
  await page.keyboard.press('ArrowUp');
  const second = await gate(page, id);
  expect(second.n).not.toEqual(first.n);
  await expect(page.locator('#info dl')).toContainText(`Cars drive in from${second.street}`);
  await reload(page);
  expect(await gate(page, id)).toEqual(second);
});

test('the main park has its parking, its back wall and the way in for cars, and they stay as drawn', async ({ page }) => {
  await page.locator('#look').click(); // from above
  const id = await lotAt(page, PARK),
    info = page.locator('#info'),
    p = await spot(page, 300, -40, 26);
  await page.mouse.click(p.x, p.y);
  await expect(info.locator('.ihead h2')).toHaveText('Main park');
  await expect(info).toContainText('Parking under it2 levels');
  await expect(info).toContainText(/ParkingAbout \d+ spaces/);
  await expect(info).toContainText('Cars drive in fromThe road along the station');
  await expect(page.locator('#count')).toHaveCount(0);
  await expect(button(page, 'Move the opening for cars')).toBeHidden();
  const { n, line } = await gate(page, id);
  expect(n).toEqual([0, -1]);
  expect(line[0][1]).toBeCloseTo(-255, 0);
  // cleared, the parking is gone with it
  const was = await spaces(page);
  await button(page, 'Clear').click();
  await button(page, 'Clear it').click();
  expect(await garage(page, id)).toBe(null);
  expect(await spaces(page)).toBeLessThan(was - 200);
  await button(page, 'Undo').click();
  expect(await spaces(page)).toBe(was);
});

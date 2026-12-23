import { blockAt, button, expect, HOUSE, lotAt, more, PARK, places, ready, reload, spot, tab, tapId, test, tool } from './helpers.js';

const AVE = [-90, 540]; // a building on Merrick Ave, on the plan's plain board
const cam = (page) => page.evaluate(() => window.__merrick.cam());
const fountain = (page, id) => page.evaluate((i) => window.__merrick.fountains.find((f) => f.id === i) ?? null, id);
const trees = (page, id) => page.evaluate((i) => window.__merrick.treesOn(i), id);
const tapAt = async (page, [x, y], h) => {
  const p = await spot(page, x, y, h);
  await page.mouse.click(p.x, p.y);
};

test('a park is designed on a screen of its own: with or without trees, and with a fountain that can be moved', async ({ page }) => {
  await page.locator('#look').click(); // from above, no building is in front of it
  const id = await lotAt(page, PARK),
    info = page.locator('#info'),
    before = await cam(page),
    was = await trees(page, id);
  expect(was).toBeGreaterThan(10);
  await tapAt(page, [300, -40], 26);
  await expect(info.locator('.ihead h2')).toHaveText('Main park');
  await button(page, 'Modify park design details').click();
  await expect(info.locator('.ihead h2')).toHaveText('Design the park');
  await expect(page.locator('#panel')).toBeHidden();
  await expect(page.locator('#blocks')).toBeHidden();
  // without trees, and with them again
  await page.getByRole('checkbox', { name: 'Trees', exact: true }).uncheck();
  expect(await trees(page, id)).toBe(0);
  await expect(info).toContainText('TreesNone');
  await page.getByRole('checkbox', { name: 'Trees', exact: true }).check();
  expect(await trees(page, id)).toBe(was);
  // a fountain finds its own place, and goes to the one that is tapped
  expect(await fountain(page, id)).toBe(null);
  await page.getByRole('checkbox', { name: 'Fountain', exact: true }).check();
  const first = await fountain(page, id);
  expect(first).toMatchObject({ s: 1 });
  expect(first.h).toBeGreaterThan(20); // up on the raised ground
  await expect(info).toContainText('35 ft across');
  await tapAt(page, [365, -40], 26);
  const [x, y] = (await fountain(page, id)).at;
  expect(Math.hypot(x - 365, y + 40)).toBeLessThan(3);
  expect(await trees(page, id)).toBeLessThan(was); // the ones that would hang over the water are gone
  // the stairs are no place for it
  await tapAt(page, [415, 40], 20);
  await expect(page.locator('#hint')).toContainText('The fountain does not fit there.');
  expect((await fountain(page, id)).at).toEqual([x, y]);
  // from inside the park it is right in front
  await button(page, 'Stand in the park').click();
  await expect(button(page, 'Go up')).toBeVisible();
  const eye = await cam(page);
  expect(eye.eye).toBeCloseTo(5.5, 1);
  expect(eye.pos[1]).toBeGreaterThan(25);
  const at = await spot(page, x, y, 30);
  expect(at.x).toBeGreaterThan(300);
  expect(at.x).toBeLessThan(900);
  expect(await page.evaluate(() => window.__merrick.life().drops)).toBeGreaterThan(100);
  await button(page, 'Go back up').click();
  await button(page, 'Done').click();
  await expect(page.locator('#panel')).toBeVisible();
  (await cam(page)).pos.forEach((v, i) => expect(v).toBeCloseTo(before.pos[i], 0));
  // it is kept, and Back to the plan takes it away
  await reload(page);
  expect((await fountain(page, id)).at).toEqual([x, y]);
  await more(page);
  await button(page, 'Back to the plan').click();
  expect(await fountain(page, id)).toBe(null);
  expect(await trees(page, id)).toBe(was);
});

test('the square west of the station has the fountain it is drawn with, and can do without', async ({ page }) => {
  await page.goto('/merrick-lab.html');
  await ready(page);
  const own = () => page.evaluate(() => window.__merrick.fountains.filter((f) => f.own).map((f) => f.id)),
    [id] = await own();
  await page.locator('#look').click();
  await tapAt(page, [-160, -262], 1);
  await button(page, 'Modify park design details').click();
  expect(await page.evaluate(() => window.__merrick.detail.id)).toBe(id);
  await expect(page.getByRole('checkbox', { name: 'Fountain', exact: true })).toBeChecked();
  await page.getByRole('checkbox', { name: 'Fountain', exact: true }).uncheck();
  expect(await own()).toEqual([]);
  await button(page, 'Undo').click();
  expect(await own()).toEqual([id]);
  await page.keyboard.press('Escape');
  await expect(page.locator('#blocks')).toBeVisible();
});

test('a building can be shaped from the street, where every change shows', async ({ page }) => {
  const id = await blockAt(page, AVE),
    info = page.locator('#info'),
    top = (n) => page.evaluate(([i, k]) => window.__merrick.P[i].layers.length === k && window.__merrick.skins(i).some((s) => s.startsWith('face')), [id, n]),
    before = await cam(page);
  await tapId(page, id);
  await button(page, 'Modify building design details').click();
  const close = await cam(page);
  await button(page, 'See it from the street').click();
  await expect(info.locator('.ihead h2')).toHaveText('Shape the floors'); // the panel stays
  expect((await cam(page)).eye).toBeCloseTo(5.5, 1);
  await expect(page.locator('#walls button:visible')).toHaveCount(0);
  await expect(page.locator('#dims .dim')).toHaveCount(0);
  const from = (await cam(page)).pos;
  // in real materials, and with the new floor right away
  expect(await top(6)).toBe(true);
  await info.getByRole('button', { name: '+ Floor' }).click();
  expect(await top(7)).toBe(true);
  await page.locator('#balconies').selectOption('2');
  expect(await page.evaluate((i) => window.__merrick.P[i].layers.filter((l) => l.balcony === 2).length, id)).toBeGreaterThan(0);
  expect((await cam(page)).pos).toEqual(from);
  // up again it is still being shaped, with its handles
  await button(page, 'Go back up').click();
  await expect(info.locator('.ihead h2')).toHaveText('Shape the floors');
  (await cam(page)).pos.forEach((v, i) => expect(v).toBeCloseTo(close.pos[i], 0));
  await expect(page.locator('#walls button:visible').first()).toBeVisible();
  // the Street button on the left does the same. Done leaves the shaping and stays on the street
  await page.locator('#street').click();
  await expect(button(page, 'Go up')).toBeVisible();
  await button(page, 'Done').click();
  await expect(info.locator('.ihead h2')).not.toHaveText('Shape the floors');
  expect((await cam(page)).eye).toBeCloseTo(5.5, 1);
  // the shaping also starts from here, without going anywhere
  const here = (await cam(page)).pos;
  await button(page, 'Modify building design details').click();
  expect((await cam(page)).pos).toEqual(here);
  await button(page, 'Done').click();
  await button(page, 'Go up').click();
  (await cam(page)).pos.forEach((v, i) => expect(v).toBeCloseTo(before.pos[i], 0));
  await expect(page.locator('#blocks')).toBeVisible();
});

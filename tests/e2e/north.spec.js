// True north: how the map opens, and the compass.
import { button, expect, reload, test, tool } from './helpers.js';

const SUNRISE = [[-1300, -495.6], [1300, -495.6]]; // from west to east, in the design's axes
/** How many degrees a line from west to east goes up on the screen. */
const tilt = (page, line = SUNRISE) =>
  page.evaluate((l) => {
    const [a, b] = l.map((p) => window.__merrick.at(p));
    return (Math.atan2(a.y - b.y, b.x - a.x) * 180) / Math.PI;
  }, line);
const heading = (page) => page.evaluate(() => window.__merrick.heading());
const compass = (page) => page.locator('#compass');
/** Degrees clockwise from the top of the ring to its needle, or to the sun. */
const ring = (page, part) => compass(page).evaluate((e, p) => {
  const c = e.querySelector('.ring').getBoundingClientRect(),
    d = e.querySelector(p).getBoundingClientRect(),
    [x, y] = [d.x + d.width / 2 - c.x - c.width / 2, d.y + d.height / 2 - c.y - c.height / 2];
  return ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360;
}, part);
const near = (a, b, by) => Math.abs(((a - b + 540) % 360) - 180) < by;
/** The needle or the sun is there on the ring. It is drawn with the next picture. */
const shows = async (page, part, where, by = 2) =>
  expect.poll(async () => near(await ring(page, part), typeof where === 'function' ? await where() : where, by), { message: part }).toBe(true);
const turnView = async (page, by) => {
  await tool(page, 'Orbit').click();
  const from = await page.evaluate(() => [[-300, -495], [0, 250]].map((p) => window.__merrick.at(p)).find((p) => document.elementFromPoint(p.x, p.y)?.tagName === 'CANVAS'));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + by, from.y, { steps: 6 });
  await page.mouse.up();
  await tool(page, 'Select').click();
};

test('the map opens with true north up, and Sunrise Hwy goes up to the east', async ({ page }) => {
  expect(await heading(page)).toBeCloseTo(0, 1);
  // seen at a slant it looks flatter than it is, and straight down it has its real tilt
  const slant = await tilt(page);
  expect(slant).toBeGreaterThan(6);
  expect(slant).toBeLessThan(17);
  await button(page, 'Top').click();
  expect(await heading(page)).toBeCloseTo(0, 1);
  expect(await tilt(page)).toBeCloseTo(17.08, 1);
  await button(page, 'All').click();
  expect(await tilt(page)).toBeCloseTo(17.08, 1);
  await button(page, 'Center').click();
  await button(page, 'Tilt').click();
  expect(await tilt(page)).toBeCloseTo(slant, 0);
});

test('the compass is on one card with Hide UI, covers nothing, and points to true north', async ({ page }) => {
  for (const [width, height] of [[1920, 1080], [1440, 900], [1280, 700], [1201, 700], [1200, 700], [1024, 768], [900, 640], [800, 600], [390, 844], [360, 740]]) {
    await page.setViewportSize({ width, height });
    await expect(async () => {
      const at = (s) => page.locator(s).boundingBox(),
        [card, b, art, hide, first] = await Promise.all(['#around', '#compass', '#compass svg', '#hide', '#blocks .tools:first-child'].map(at));
      for (const o of [b, hide]) expect(o.x >= card.x && o.x + o.width <= card.x + card.width + 0.5 && o.y >= card.y && o.y + o.height <= card.y + card.height + 0.5, `${width}`).toBe(true);
      expect(hide.x + hide.width <= b.x + 0.5 || hide.y + hide.height <= b.y + 0.5, `${width}`).toBe(true); // Hide UI comes first
      expect(art.width, `${width}`).toBeLessThanOrEqual(48);
      expect(Math.min(b.width, b.height), `${width}`).toBeGreaterThanOrEqual(44);
      // at the top and as high as the tools, in the middle, or right after the tools where both cards are in one row
      if (width > 760) expect([card.y, card.height, card.x].map(Math.round), `${width}`).toEqual([first.y, first.height, Math.max((width - card.width) / 2, width > 1200 ? 676 : 0)].map(Math.round));
      expect(card.x >= 0 && card.x + card.width <= width, `${width}`).toBe(true);
      for (const s of ['#blocks .tools:first-child', '#blocks .tools:last-child', '#rail', '#legend', '#panel', '#time']) {
        const o = await at(s);
        expect(o.x + o.width <= card.x + 0.5 || card.x + card.width <= o.x + 0.5 || o.y + o.height <= card.y + 0.5 || card.y + card.height <= o.y + 0.5, `${width} ${s}`).toBe(true);
      }
    }).toPass({ timeout: 3000 });
  }
  await page.setViewportSize({ width: 1440, height: 800 });
  await expect(compass(page)).toHaveText('N');
  await shows(page, '.n', 0);
  await turnView(page, 160);
  await expect.poll(() => heading(page)).not.toBeCloseTo(0, 0);
  await page.waitForTimeout(700); // it glides on for a moment
  const now = await heading(page);
  await shows(page, '.n', 360 - now);
  // the board tells the same: a step to true north goes the way of the needle
  await button(page, 'Top').click();
  await turnView(page, -120);
  await page.waitForTimeout(700);
  const a = 0.29808,
    up = await tilt(page, [[0, 0], [600 * Math.sin(a), 600 * Math.cos(a)]]);
  await shows(page, '.n', 90 - up);
});

test('a tap on the compass puts true north up, and the next one the streets', async ({ page }) => {
  await button(page, 'Top').click();
  await turnView(page, 200);
  await page.waitForTimeout(700);
  const board = await page.evaluate(() => JSON.stringify(window.__merrick.P.map((b) => [b.foot, b.H])));
  await compass(page).click();
  await expect.poll(() => tilt(page)).toBeCloseTo(17.08, 1);
  await compass(page).click();
  await expect.poll(() => tilt(page)).toBeCloseTo(0, 1);
  await compass(page).click();
  await expect.poll(() => tilt(page)).toBeCloseTo(17.08, 1);
  expect(await page.evaluate(() => JSON.stringify(window.__merrick.P.map((b) => [b.foot, b.H])))).toBe(board);
  // at a slant too, and how far it looks down stays
  await button(page, 'Tilt').click();
  await turnView(page, 90);
  await page.waitForTimeout(700);
  const high = () => page.evaluate(() => ((c) => (c.pos[1] - c.target[1]) / Math.hypot(...c.pos.map((v, i) => v - c.target[i])))(window.__merrick.cam())),
    was = await high();
  await compass(page).click();
  await expect.poll(() => heading(page).then((h) => near(h, 0, 0.2))).toBe(true);
  expect(await high()).toBeCloseTo(was, 2);
});

test('a dot on the ring shows where the sun is, and hides at night', async ({ page }) => {
  const sun = compass(page).locator('.sun'),
    slide = (h) => page.locator('#hour').fill(`${h * 60}`),
    /** Where the sun is, clockwise from true north, out of the light on the map. */
    from = () => page.evaluate(() => ((s) => ((Math.atan2(s[0], -s[2]) * 180) / Math.PI + 360) % 360)(window.__merrick.light().toSun));
  await expect(sun).toBeVisible();
  for (const h of [9, 15]) {
    await slide(h);
    await shows(page, '.sun', from);
  }
  expect(near(await from(), 225, 5)).toBe(true); // the southwest, in the afternoon
  await turnView(page, 160);
  await page.waitForTimeout(700);
  await shows(page, '.sun', async () => (await from()) - (await heading(page)));
  await slide(21);
  await expect(sun).toBeHidden();
  await slide(12);
  await expect(sun).toBeVisible();
});

test('on the street, Go up is at the top left, the compass at the top in the middle, and a tap on it turns one to face north', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 900, height: 640 });
  await button(page, 'Top').click();
  await button(page, 'Street').click();
  const at = await page.evaluate(() => window.__merrick.at([-30, 300]));
  await page.mouse.click(at.x, at.y);
  await expect(button(page, 'Go up')).toBeVisible();
  await expect(page.locator('#rail #compass')).toHaveCount(0);
  await expect(page.locator('#around #compass')).toBeVisible();
  const [up, card, says] = await Promise.all(['#rail', '#around', '#hint'].map((s) => page.locator(s).boundingBox()));
  expect([up.x, up.y, up.height].map(Math.round)).toEqual([12, 12, 68]);
  expect([card.y, card.height].map(Math.round)).toEqual([12, 68]);
  expect(Math.abs(card.x + card.width / 2 - 450)).toBeLessThan(1);
  expect(says.y).toBeGreaterThanOrEqual(card.y + card.height); // the hint is under it
  await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowRight');
  expect(near(await heading(page), 50, 1)).toBe(true);
  await shows(page, '.n', 310);
  const feet = await page.evaluate(() => window.__merrick.cam().pos);
  await compass(page).click();
  await expect.poll(() => heading(page).then((h) => near(h, 0, 0.2))).toBe(true);
  expect(await page.evaluate(() => window.__merrick.cam().pos)).toEqual(feet);
  await compass(page).click();
  expect(near(await heading(page), 0, 0.2)).toBe(true);
  await button(page, 'Go up').click();
  await expect(button(page, 'Street')).toBeVisible();
  await reload(page);
  expect(await heading(page)).toBeCloseTo(0, 1);
});

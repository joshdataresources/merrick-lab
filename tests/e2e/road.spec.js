// On the street: the wider lens, the start on the sidewalk, and cars that stop for whoever stands in the road.
import { button, expect, spot, tab, test } from './helpers.js';

const ROAD = [-13, 225], // in the northbound lane of Merrick Ave, between two crossings
  EYES = 5.5,
  M = (page, f, ...a) => page.evaluate(([f, a]) => window.__merrick[f](...a), [f, a]),
  here = (page) => page.evaluate(() => window.__merrick.here),
  /** How high the ground is where one stands. */
  level = async (page) => (await M(page, 'cam')).pos[1] - EYES;
const goDown = async (page, at) => {
  await page.locator('#look').click();
  await button(page, 'Street').click();
  const p = await spot(page, at[0], at[1]);
  await page.mouse.move(p.x, p.y);
  await page.mouse.click(p.x, p.y);
  await expect(button(page, 'Go up')).toBeVisible();
};
const press = async (page, key, n) => {
  for (let i = 0; i < n; i++) await page.keyboard.press(key);
};
/** ft from where one stands to the body of each car. */
const gaps = (page) =>
  page.evaluate(() => {
    const [px, py] = window.__merrick.here;
    return window.__merrick.cars().map(({ id, at: [x, y, dx, dy], v, long, big }) => ({
      id,
      v,
      side: Math.abs((px - x) * dy - (py - y) * dx),
      gap: Math.hypot(Math.max(0, Math.abs((px - x) * dx + (py - y) * dy) - long / 2), Math.max(0, Math.abs((px - x) * dy - (py - y) * dx) - (big ? 4.2 : 2.95))),
    })).sort((a, b) => a.gap - b.gap);
  });

test('the street has a wider lens of its own, and the map keeps the one it had', async ({ page }) => {
  await button(page, 'Persp').click(); // the usual view from above has no lens
  expect(await M(page, 'lens')).toBe(32);
  const above = await M(page, 'cam');
  await goDown(page, ROAD);
  expect(await M(page, 'lens')).toBe(55);
  // a very wide window gets less, so the buildings at its sides do not stretch
  await page.setViewportSize({ width: 2000, height: 700 });
  await expect.poll(() => M(page, 'lens')).toBeLessThan(45);
  await page.setViewportSize({ width: 1440, height: 800 });
  await expect.poll(() => M(page, 'lens')).toBe(55);
  await button(page, 'Go up').click();
  expect(await M(page, 'lens')).toBe(32);
  await page.locator('#look').click();
  (await M(page, 'cam')).pos.forEach((v, i) => expect(v).toBeCloseTo(above.pos[i], 0));
});

test('a tap on a road starts on the sidewalk beside it, and one can walk into the road from there', async ({ page }) => {
  await goDown(page, ROAD);
  const walk = await level(page),
    [x, y] = await here(page);
  expect(x).toBeGreaterThan(3);
  expect(x).toBeLessThan(25);
  expect(Math.abs(y - ROAD[1])).toBeLessThan(5);
  // to the west, where the street is a curb lower
  await press(page, 'ArrowLeft', 18);
  await press(page, 'ArrowUp', 5);
  expect(await level(page)).toBeLessThan(walk - 0.3);
  expect((await here(page))[0]).toBeLessThan(x - 20);
  // a tap on a crosswalk stays on it
  await button(page, 'Go up').click();
  await page.locator('#look').click();
  await goDown(page, [-17, 17]);
  expect(await level(page)).toBeLessThan(walk - 0.3);
  expect(Math.hypot((await here(page))[0] + 17, (await here(page))[1] - 17)).toBeLessThan(1);
});

test.describe('with the town moving', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('no car drives through someone in the road: they stop, wait, and go on afterwards', async ({ page }) => {
    test.setTimeout(60_000);
    await goDown(page, ROAD);
    await press(page, 'ArrowLeft', 18);
    await press(page, 'ArrowUp', 4);
    expect(Math.abs((await here(page))[0] - ROAD[0])).toBeLessThan(4);
    let who = null;
    await expect.poll(async () => {
      const [first] = await gaps(page);
      expect(first.gap).toBeGreaterThan(0.5);
      if (first.gap < 17 && first.v < 0.3 && first.side < 5) who = first.id;
      return who;
    }, { timeout: 40_000, intervals: [60] }).not.toBe(null);
    // it stays where it is
    for (let i = 0; i < 25; i++) {
      const [first] = await gaps(page);
      expect(first.gap).toBeGreaterThan(0.5);
      await page.waitForTimeout(60);
    }
    const car = (await gaps(page)).find((c) => c.id === who);
    expect(car.v).toBeLessThan(0.5);
    await press(page, 'ArrowDown', 6);
    await expect.poll(async () => (await gaps(page)).find((c) => c.id === who).v, { timeout: 30_000 }).toBeGreaterThan(8);
  });

  test('cars are heard on the side they come from', async ({ page }) => {
    test.setTimeout(60_000);
    await tab(page, 'Display');
    await page.locator('[data-show=sound]').check();
    await goDown(page, ROAD);
    let sides = 0;
    await expect.poll(async () => {
      const off = await page.evaluate(() => {
        const m = window.__merrick,
          [px, py] = m.here,
          cars = m.cars(),
          a = ((m.heading() + 17.08) * Math.PI) / 180, // the way one looks, in the design's axes
          list = m.voices().map((v) => {
            const [x, y] = cars.find((c) => c.id === v.id).at,
              right = (x - px) * Math.cos(a) - (y - py) * Math.sin(a);
            return { pan: v.pan, right, loud: v.loud, d: Math.hypot(x - px, y - py) };
          });
        return list.filter((v) => Math.abs(v.pan) > 0.25 && Math.abs(v.right) > 12);
      });
      for (const v of off) expect(Math.sign(v.pan), JSON.stringify(v)).toBe(Math.sign(v.right));
      return (sides += off.length);
    }, { timeout: 30_000, intervals: [100] }).toBeGreaterThan(20);
    await button(page, 'Go up').click();
    await expect.poll(() => page.evaluate(() => window.__merrick.voices().length)).toBe(0);
  });
});

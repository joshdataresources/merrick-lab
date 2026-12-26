// The cars: which bodies are drawn, from above and on the street. The browser of the tests asks for less motion, so they hold still,
// except in the last part.
import { button, colors, expect, ready, spot, tab, test } from './helpers.js';

/** How many are drawn. map: the simple ones. moving and parked: the bodies of the street and the Render look, from the plainest to the round ones close by. */
const fleet = (page) => page.evaluate(() => window.__merrick.life().fleet);
const sum = (l) => l.reduce((a, b) => a + b, 0);
const stand = async (page, x, y) => {
  await button(page, 'Street').click();
  const p = await spot(page, x, y, 0.8);
  await page.mouse.click(p.x, p.y);
  await expect(button(page, 'Go up')).toBeVisible();
};

test('the map from above keeps its simple cars', async ({ page }) => {
  expect(await fleet(page)).toEqual({ map: 110 });
});

test('in the Render look every car and every parked one has its new body', async ({ page }) => {
  const parked = await page.evaluate(() => window.__merrick.life().parked);
  await tab(page, 'Display');
  await page.locator('#render').check();
  await expect.poll(async () => (await fleet(page)).map).toBe(0);
  const f = await fleet(page);
  expect(sum(f.parked)).toBe(parked);
  expect(sum(f.moving)).toBeGreaterThan(50);
  expect(f.moving[2] + f.parked[2], 'from up here none has to be round').toBe(0);
  await page.locator('#render').uncheck();
  await expect.poll(() => fleet(page)).toEqual({ map: 110 });
});

test('on the street the cars close by are round, and those behind one are left out', async ({ page }) => {
  await stand(page, 0, 200); // Merrick Ave
  const parked = await page.evaluate(() => window.__merrick.life().parked),
    seen = [];
  for (let i = 0; i < 8; i++) {
    seen.push(await fleet(page));
    for (let k = 0; k < 6; k++) await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(80);
  }
  expect(seen.every((f) => f.map === 0 && sum(f.parked) === parked)).toBe(true);
  expect(Math.max(...seen.map((f) => f.moving[2]))).toBeGreaterThan(0);
  expect(Math.min(...seen.map((f) => sum(f.moving)))).toBeLessThan(60);
  expect(new Set(seen.map((f) => sum(f.moving))).size).toBeGreaterThan(3); // the ones that are drawn change with where one looks
});

test('parked cars get finer when one comes closer', async ({ page }) => {
  await stand(page, 0, 800); // no parking near here
  await expect.poll(async () => (await fleet(page)).parked.slice(1)).toEqual([0, 0]);
  await button(page, 'Go up').click();
  await expect.poll(async () => (await fleet(page)).map).toBe(110);
  await stand(page, 0, 200); // across from a deck
  await expect.poll(async () => sum((await fleet(page)).parked.slice(1))).toBeGreaterThan(10);
  await button(page, 'Go up').click();
  await expect.poll(async () => (await fleet(page)).map).toBe(110);
});

test.describe('while the town moves', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('a car that goes by leaves no faint copy of itself behind', async ({ page }) => {
    // a clock of its own, so the pictures can be looked at one at a time
    await page.clock.install({ time: new Date('2026-09-22T12:00:00') });
    await page.reload();
    await page.clock.runFor(400);
    await ready(page);
    await stand(page, 0, 200); // Merrick Ave
    await page.clock.pauseAt(new Date('2026-09-22T13:00:00')); // it would go on by itself between the steps, and skip pictures
    for (let i = 0; i < 22; i++) await page.keyboard.press('ArrowLeft'); // to the shops on the other side
    const now = () => page.evaluate(() => ({ still: Math.round(window.__merrick.still() * 144), cars: window.__merrick.cars() })),
      off = ({ at: [x, y] }) => Math.hypot(x, y - 200),
      /** Just inside the back of a car, 3 ft up, or so many ft behind that. */
      tail = ({ at: [x, y, dx, dy], long }, more = 0) => spot(page, x - dx * (long / 2 - 1 + more), y - dy * (long / 2 - 1 + more), 3),
      /** A car that goes by in the middle of the picture. */
      passing = async () => {
        for (const c of (await now()).cars) {
          if (c.v < 15 || off(c) > 60) continue;
          const p = await tail(c);
          if (p.x > 250 && p.x < 850 && p.y > 300 && p.y < 700) return c;
        }
      };
    let car;
    for (let i = 0; i < 400 && !(car = await passing()); i++) await page.clock.runFor(100);
    expect(car, 'a car goes by').toBeTruthy();
    // a small turn starts the picture over. The first ones are quick, and from the tenth the finished one comes through
    await page.keyboard.press('ArrowLeft');
    let quick, back, road, s;
    for (let i = 0; i < 80 && !(s?.still >= 18); i++) {
      await page.clock.runFor(16);
      s = await now();
      if (s.still !== 9) continue;
      const c = s.cars.find((q) => q.id === car.id);
      [quick, back, road] = [await page.screenshot(), await tail(c), await tail(c, 6)];
    }
    expect(quick, 'the ninth picture was seen').toBeTruthy();
    const fading = await page.screenshot();
    expect((await tail(s.cars.find((c) => c.id === car.id))).x, 'the car has gone on').not.toBeCloseTo(back.x, -1);
    // the finished picture, once the road is empty
    await page.clock.runFor(2500);
    for (let i = 0; i < 100 && (await now()).cars.some((c) => off(c) < 90); i++) await page.clock.runFor(200);
    const [was, then, clean] = await Promise.all([quick, fading, await page.screenshot()].map((png) => colors(page, png, [back, road]))),
      // the finished picture is a little darker or lighter all over, so the road behind the car tells what is right
      ghost = ([a, b]) => Math.hypot(...a.map((v, k) => v - (clean[0][k] * b[k]) / clean[1][k]));
    expect(ghost(was), 'the car was there').toBeGreaterThan(60);
    expect(ghost(then), 'and is not there any more').toBeLessThan(15);
  });
});

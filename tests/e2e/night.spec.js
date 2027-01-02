// The street up close, in the Render look: what stands there is all drawn, and nobody ends up inside a lawn.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { button, colors, expect, reload, spot, tab, test } from './helpers.js';

/** Goes down to a place on the board, in the Render look. */
const stand = async (page, [x, y]) => {
  await button(page, 'Street').click();
  const p = await spot(page, x, y, 0.8);
  await page.mouse.click(p.x, p.y);
  await expect(button(page, 'Go up')).toBeVisible();
};
const BACK = [415, -275]; // the sidewalk south of the main park, in front of the way in for cars

test('behind the main park a tap into the garage does not lift one up onto the lawn', async ({ page }) => {
  await page.locator('#look').click(); // from above
  await stand(page, BACK);
  const eye = () => page.evaluate(() => window.__merrick.cam().pos[1]),
    was = await eye(),
    p = await spot(page, 415, -235, 1); // on the floor of the garage, with the park over it
  expect(was).toBeLessThan(8);
  await page.mouse.click(p.x, p.y);
  expect(await eye()).toBeCloseTo(was, 1);
  // the paving along it can still be walked to
  for (let i = 0; i < 18; i++) await page.keyboard.press('ArrowRight');
  const q = await spot(page, 445, -277, 0.8);
  await page.mouse.click(q.x, q.y);
  expect(await page.evaluate(() => window.__merrick.here[0])).toBeGreaterThan(435);
  expect(await eye()).toBeCloseTo(was, 0);
});

test.describe('while the town moves', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('nothing is left out of the still picture of the Render look', async ({ page }) => {
    const said = [];
    // the browser says so when it skips something, such as the parked cars
    page.on('console', (m) => /GL_INVALID|Feedback loop/.test(m.text()) && said.push(m.text()));
    await stand(page, [22, 300]);
    await expect.poll(() => page.evaluate(() => window.__merrick.still()), { timeout: 60_000 }).toBeGreaterThan(0.1);
    expect(said).toEqual([]);
  });
});

test.describe('at night', () => {
  test.beforeEach(async ({ page }) => {
    await tab(page, 'Display');
    await page.locator('#time [data-pick="night"]').click();
    await page.locator('#render').check();
  });
  const lamps = (page) => page.evaluate(() => window.__merrick.lamps());
  const still = (page) => expect.poll(() => page.evaluate(() => window.__merrick.still()), { timeout: 60_000 }).toBeGreaterThanOrEqual(1);
  /** How bright some places on the screen are, 0 to 255. */
  const bright = async (page, places) => (await colors(page, await page.screenshot(), places)).map(([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b);

  test('a street lamp lights the ground under it, and by day it does not', async ({ page }) => {
    await page.locator('[data-show=life]').uncheck(); // so nobody walks through the picture
    await page.locator('[data-show=trees]').uncheck(); // and by day no crown has its shadow there
    await stand(page, [22, 300]);
    // under the next lamp up the street, and on the same sidewalk between it and the one who looks
    const [x, y, h] = await page.evaluate(() => {
        const { here, lamps } = window.__merrick;
        return lamps().filter((q) => q[3] === 0 && Math.abs(q[0] - here[0]) < 30 && q[1] > here[1] + 45).sort((a, b) => a[1] - b[1])[0];
      }),
      places = await Promise.all([y, y - 34].map((b) => spot(page, x + 9, b, h)));
    await still(page);
    const [under, between] = await bright(page, places);
    expect(under).toBeGreaterThan(1.5 * between);
    await page.locator('#time [data-pick="day"]').click();
    await still(page);
    const [a, b] = await bright(page, places);
    expect(a / b, `${[under, between, a, b]}`).toBeLessThan(1.3);
  });

  test('the parks and the station have lamps of their own, which go with the park', async ({ page }) => {
    const all = await lamps(page),
      park = (list) => list.filter(([, , h, kind]) => kind === 1 && h > 20).length;
    expect(all.filter(([, , , kind]) => kind === 0).length).toBeGreaterThan(300);
    // they light the lawns, the plaza and the way down to the station, and never stand close together
    expect(park(all)).toBeGreaterThan(50);
    const up = all.filter(([, , h, kind]) => kind === 1 && h > 20),
      near = ([x, y, h], ft) => up.filter((q) => Math.abs(q[2] - h) < 6 && Math.hypot(q[0] - x, q[1] - y) < ft).length;
    for (const l of up) expect(near(l, 21)).toBe(1);
    expect(near([400, -140, 25], 30)).toBeGreaterThan(1);
    expect(near([400, -205, 23], 30)).toBeGreaterThan(1);
    // those of the square with the fountain stand in it, and not in the way of its paths
    const square = all.filter(([x, , h, kind]) => kind === 1 && h < 20 && x < 0);
    expect(square.length).toBeGreaterThan(3);
    for (const [x, y] of square) {
      expect([x, y, x > -174 && x < -75 && y > -273 && y < -179]).toEqual([x, y, true]);
      expect([x, y, Math.abs(x + 125) > 5 && Math.abs(y + 226) > 4]).toEqual([x, y, true]);
    }
    expect(all.filter(([, , h, kind]) => kind === 2 && h > 15).length).toBeGreaterThan(8);
    await page.getByLabel('Main park', { exact: true }).uncheck();
    await expect.poll(async () => park(await lamps(page))).toBe(0);
    await page.getByLabel('Main park', { exact: true }).check();
    await expect.poll(async () => park(await lamps(page))).toBe(park(all));
  });

  test.describe('in a small window', () => {
  test.use({ viewport: { width: 1000, height: 620 } });
  test('an export has the lamps and the same lit windows each time, and none of it in its lines or depth', async ({ page }) => {
    test.slow();
    const save = async () => {
      const [d] = await Promise.all([page.waitForEvent('download'), button(page, 'Export view').click()]),
        dir = mkdtempSync(join(tmpdir(), 'merrick-'));
      await d.saveAs(join(dir, 'v.zip'));
      execFileSync('unzip', ['-qq', join(dir, 'v.zip'), '-d', dir]);
      await expect(button(page, 'Export view')).toBeEnabled();
      return (n) => readFileSync(join(dir, `${n}.png`));
    };
    /** Which part of two pictures is not the same, 0 to 1. */
    const apart = (a, b) =>
      page.evaluate(async (two) => {
        const [p, q] = await Promise.all(two.map(async (src) => {
          const i = new Image();
          i.src = `data:image/png;base64,${src}`;
          await i.decode();
          const c = new OffscreenCanvas(i.width, i.height).getContext('2d');
          c.drawImage(i, 0, 0);
          return c.getImageData(0, 0, i.width, i.height).data;
        }));
        let n = 0;
        for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 24) n++;
        return n / (p.length / 4);
      }, [a, b].map((v) => v.toString('base64')));
    const open = async () => {
      for (let i = 0; i < 4; i++) await page.locator('#zin').click();
    };
    await open();
    const first = await save();
    await reload(page);
    await tab(page, 'Display');
    if (!(await page.locator('#render').isChecked())) await page.locator('#render').check();
    await page.locator('[data-show=life]').uncheck();
    await open();
    const again = await save();
    expect(await apart(first('render'), again('render'))).toBeLessThan(0.0005);
    await page.locator('#time [data-pick="day"]').click();
    const day = await save();
    expect(await apart(first('render'), day('render'))).toBeGreaterThan(0.5);
    for (const n of ['lines', 'depth']) expect([again(n), day(n)].every((v) => v.equals(first(n))), n).toBe(true);
  });
  });
});

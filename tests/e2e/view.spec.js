import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { button, DECK, expect, look as style, places, reload, spot, tab, tapId, test } from './helpers.js';

const WALK = [22, 300], // on the sidewalk of Merrick Ave
  cam = (page) => page.evaluate(() => window.__merrick.cam()),
  tapAt = async (page, [x, y], h = 0.8) => {
    const p = await spot(page, x, y, h);
    await page.mouse.click(p.x, p.y);
  };
/** Steps onto the sidewalk with a height for the eyes, in the plain look, which is quick to draw in a test. */
const goDown = async (page, ft = '5') => {
  await tab(page, 'Display');
  await page.locator('#eye').fill(ft);
  await page.keyboard.press('Enter');
  await page.locator('#look').click();
  await page.locator('#street').click();
  await expect(page.locator('#hint')).toContainText('Tap a sidewalk or a street');
  await tapAt(page, WALK);
  await expect(button(page, 'Go up')).toBeVisible();
};
/** What is in an exported file. */
const exported = async (page) => {
  const [d] = await Promise.all([page.waitForEvent('download'), button(page, 'Export view').click()]),
    dir = mkdtempSync(join(tmpdir(), 'merrick-'));
  expect(d.suggestedFilename()).toMatch(/^merrick-view-\d{4}-\d\d-\d\d-\d{6}\.zip$/);
  await d.saveAs(join(dir, 'v.zip'));
  execFileSync('unzip', ['-qq', join(dir, 'v.zip'), '-d', dir]);
  return { text: readFileSync(join(dir, 'camera.txt'), 'utf8'), png: (n) => readFileSync(join(dir, `${n}.png`)) };
};
/** Some colors of a picture: [share that is white, share that is black, how many different ones]. */
const colors = (page, png) =>
  page.evaluate(async (src) => {
    const i = await createImageBitmap(await (await fetch(src)).blob()),
      c = new OffscreenCanvas(i.width, i.height),
      g = c.getContext('2d');
    g.drawImage(i, 0, 0);
    const d = g.getImageData(0, 0, i.width, i.height).data,
      all = new Set();
    let white = 0,
      black = 0;
    for (let k = 0; k < d.length; k += 4) {
      if (d[k] > 250 && d[k + 1] > 250 && d[k + 2] > 250) white++;
      if (d[k] < 5 && d[k + 1] < 5 && d[k + 2] < 5) black++;
      all.add((d[k] << 16) | (d[k + 1] << 8) | d[k + 2]);
    }
    return { w: i.width, h: i.height, white: (4 * white) / d.length, black: (4 * black) / d.length, kinds: all.size };
  }, `data:image/png;base64,${png.toString('base64')}`);

test('the street camera stands at 5.5 ft for everyone, and keeps a height the user types', async ({ page }) => {
  await page.locator('#look').click();
  await page.locator('#street').click();
  await expect(page.locator('#hint')).toContainText('Tap a sidewalk or a street');
  await tapAt(page, WALK);
  await expect(button(page, 'Go up')).toBeVisible();
  expect((await cam(page)).eye).toBeCloseTo(5.5, 5);
  await button(page, 'Go up').click();
  await tab(page, 'Display');
  await expect(page.locator('#eye')).toHaveValue('5.5');
  await page.locator('#eye').fill('900');
  await page.keyboard.press('Enter');
  await expect(page.locator('#eye')).toHaveValue('5.5'); // not a height for eyes
  await page.locator('#eye').fill('5.2');
  await page.keyboard.press('Enter');
  await reload(page);
  await tab(page, 'Display');
  await expect(page.locator('#eye')).toHaveValue('5.2');
  // an empty field goes back to the height for everyone
  await page.locator('#eye').fill('');
  await page.keyboard.press('Enter');
  await expect(page.locator('#eye')).toHaveValue('5.5');
});

test('stands on a tapped sidewalk, looks around, walks, and goes back up to the same view', async ({ page }) => {
  await page.locator('#look').click();
  const above = await cam(page),
    was = await places(page);
  await page.locator('#look').click();
  await goDown(page);
  const a = await cam(page);
  expect(a.iso).toBe(false);
  expect(a.pos[1]).toBeCloseTo(5.8, 1); // 5 ft over a sidewalk that is 0.8 ft up
  await expect(page.locator('#blocks')).toBeHidden();
  await page.locator('#render').uncheck();
  // a drag turns the head and does not move the feet, or anything on the board
  const before = await spot(page, 22, 700, 5);
  await page.mouse.move(600, 420);
  await page.mouse.down();
  await page.mouse.move(700, 430, { steps: 4 });
  await page.mouse.up();
  const after = await spot(page, 22, 700, 5);
  expect(after.x - before.x).toBeGreaterThan(80);
  expect((await cam(page)).pos).toEqual(a.pos);
  // the arrow keys walk
  await page.locator('#stage canvas').hover();
  await page.evaluate(() => document.activeElement.blur());
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowUp');
  const b = await cam(page);
  expect(Math.hypot(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2])).toBeCloseTo(15, 0);
  // a building can be picked and changed from here, without handles in the way
  await page.mouse.click(930, 300);
  await expect(page.locator('#info')).toContainText('floors');
  await expect(button(page, 'Stretch the east side')).toBeHidden();
  await button(page, 'Go up').click();
  expect(await places(page)).toEqual(was);
  const back = await cam(page);
  back.pos.forEach((v, i) => expect(v).toBeCloseTo(above.pos[i], 0));
  await expect(page.locator('#blocks')).toBeVisible();
});

test('the street button lights the streets and shows a target where one would stand', async ({ page }) => {
  const mark = (name) => page.evaluate((n) => window.__merrick.mark(n), name);
  await page.locator('#look').click();
  expect(await mark('streets')).toBe(false);
  await page.locator('#street').click();
  expect(await mark('streets')).toBe(true);
  const walk = await spot(page, -22, 700),
    yard = await spot(page, 415, -90);
  await page.mouse.move(walk.x, walk.y);
  await expect.poll(() => mark('target')).toBe(true);
  await page.mouse.move(yard.x, yard.y); // in the park there is nowhere to stand
  await expect.poll(() => mark('target')).toBe(false);
  await page.keyboard.press('Escape');
  expect(await mark('streets')).toBe(false);
});

test('the bike path is level with the sidewalk it runs in, a curb above the street', async ({ page }) => {
  const up = (at) => page.evaluate((p) => window.__merrick.ground(p), at),
    [walk, bike, street] = [await up([16, 600]), await up([9.4, 600]), await up([-22, 600])];
  expect(bike).toBeCloseTo(walk, 5);
  expect(bike).toBeGreaterThan(street + 0.4);
  // and that is where the eyes are when one stands there
  await page.locator('#look').click();
  await page.locator('#street').click();
  await tapAt(page, [16, 600]);
  await expect(button(page, 'Go up')).toBeVisible();
  expect((await cam(page)).pos[1]).toBeCloseTo(walk + 5.5, 5);
});

test('does not stand on a roof or on a lot', async ({ page }) => {
  await tab(page, 'Display');
  await page.locator('#eye').fill('5');
  await page.keyboard.press('Enter');
  await page.locator('#look').click();
  for (const at of [DECK, [480, -60]]) {
    if (!(await page.evaluate(() => window.__merrick.tool === 'stand'))) await page.locator('#street').click();
    await tapAt(page, at, 0);
    await expect(page.locator('#hint')).toContainText('There is no sidewalk or street there.');
    await expect(button(page, 'Go up')).toHaveCount(0);
  }
});

test('the render look has daylight that follows the day and the time', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await tab(page, 'Display');
  await page.getByLabel('Daylight and real materials', { exact: true }).check();
  await expect(page.locator('#legend')).toBeHidden();
  // pictures pile up while the view holds still, and start over when the light changes
  await expect.poll(() => page.evaluate(() => window.__merrick.still()), { timeout: 60_000 }).toBeGreaterThan(0.01);
  const id = await page.evaluate(() => window.__merrick.P.find((b) => b.deck && b.into === undefined).id);
  expect(await page.evaluate((i) => window.__merrick.fills(i), id)).toHaveLength(1);
  await expect(page.locator('#clock')).toHaveText('3:00 pm');
  // the same part of the town: light at 9:30 am, dark at 6:30 pm in December
  const tone = async () => {
      await expect.poll(() => page.evaluate(() => window.__merrick.still()), { timeout: 60_000 }).toBeGreaterThan(0.01);
      const shot = (await page.screenshot({ clip: { x: 340, y: 230, width: 130, height: 200 } })).toString('base64');
      return page.evaluate(async (s) => {
        const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob()),
          g = new OffscreenCanvas(i.width, i.height).getContext('2d');
        g.drawImage(i, 0, 0);
        return g.getImageData(0, 0, i.width, i.height).data.reduce((a, v, k) => (k % 4 === 3 ? a : a + v), 0) / (i.width * i.height * 3);
      }, shot);
    };
  await page.locator('#hour').fill(`${9.5 * 60}`);
  await expect(page.locator('#clock')).toHaveText('9:30 am');
  const morning = await tone();
  await page.locator('#hour').fill(`${18.5 * 60}`);
  await page.locator('#day').selectOption('dec');
  await expect(page.locator('#clock')).toHaveText('6:30 pm');
  expect(await tone()).toBeLessThan(0.5 * morning);
  await page.getByLabel('Daylight and real materials', { exact: true }).uncheck();
  await expect(page.locator('#legend')).toBeVisible();
});

test('switching the render look off while it is still working shows the plain board again', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await tab(page, 'Display');
  const look = page.getByLabel('Daylight and real materials', { exact: true }),
    frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))),
    picture = async () => {
      await frame();
      // the board between the two columns, over the legend
      return (await page.screenshot({ clip: { x: 310, y: 130, width: 170, height: 380 } })).toString('base64');
    },
    /** How many points of two pictures are not the same color. */
    apart = (a, b) =>
      page.evaluate(async ([a, b]) => {
        const [p, q] = await Promise.all([a, b].map(async (s) => {
          const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob()),
            g = new OffscreenCanvas(i.width, i.height).getContext('2d');
          g.drawImage(i, 0, 0);
          return g.getImageData(0, 0, i.width, i.height).data;
        }));
        let n = 0;
        for (let k = 0; k < p.length; k += 4) if (Math.abs(p[k] - q[k]) + Math.abs(p[k + 1] - q[k + 1]) + Math.abs(p[k + 2] - q[k + 2]) > 6) n++;
        return n;
      }, [a, b]);
  await page.mouse.move(0, 0);
  const was = await picture();
  // with the keyboard. After the mouse, Space is for moving the view
  await page.keyboard.press('Tab');
  await look.focus();
  await page.keyboard.press('Space');
  await expect(look).toBeChecked();
  await page.waitForFunction(() => window.__merrick.still() > 0, null, { timeout: 60_000 });
  await page.keyboard.press('Space');
  await expect(look).not.toBeChecked();
  await page.evaluate(() => document.activeElement.blur());
  // a point or two may round another way
  expect(await apart(await picture(), was)).toBeLessThan(12);
});

test('exports a render, lines and depth of one size, with the place of the camera', async ({ page }) => {
  await tab(page, 'Display');
  // something picked and colored, which has to stay out of the pictures
  await tapId(page, await page.evaluate(() => window.__merrick.P.find((b) => b.deck && b.ramp && b.into === undefined).id));
  await style(page, 'Zone color');
  const view = await cam(page),
    was = await places(page),
    { text, png } = await exported(page),
    [render, lines, depth] = await Promise.all(['render', 'lines', 'depth'].map((n) => colors(page, png(n))));
  for (const p of [render, lines, depth]) expect([p.w, p.h]).toEqual([1440, 800]);
  expect(text).toContain('Pictures: 1440 by 800 pixels');
  expect(text).toContain('Lens: none.');
  expect(text).toMatch(/Latitude: 40\.6\d{5}\nLongitude: -73\.5\d{5}\n/);
  expect(text).not.toMatch(/NaN|undefined|null|Infinity/);
  expect(render.kinds).toBeGreaterThan(500);
  expect(lines.white).toBeGreaterThan(0.6);
  expect(lines.white).toBeLessThan(0.97);
  expect(depth.kinds).toBeGreaterThan(100);
  expect(depth.kinds).toBeLessThanOrEqual(256); // grays only
  expect(depth.black).toBeGreaterThan(0.02); // what is past the board
  // everything on the screen is as it was
  expect([await places(page), await cam(page)]).toEqual([was, view]);
  await expect(page.locator('#info .ihead h2')).toHaveText('Foreman Pl and Fisher Ave');
  await expect(button(page, 'Export view')).toBeEnabled();
  await expect(button(page, 'Zone color')).toHaveAttribute('aria-pressed', 'true');
});

test('the camera file from the street has the eye height, the way it looks and the lens', async ({ page }) => {
  await goDown(page, '5.4');
  await page.locator('#render').uncheck();
  const { text } = await exported(page);
  expect(text).toContain('Height above the ground: 5.4 ft');
  expect(text).toMatch(/Direction: (0|360|359)(\.\d)? degrees from north, north/); // as the view from above
  expect(text).toMatch(/Lens: 55\.0 degrees from top to bottom, 86\.\d from side to side/);
  await expect(button(page, 'Go up')).toBeVisible();
});

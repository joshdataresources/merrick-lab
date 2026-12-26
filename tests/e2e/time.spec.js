import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sunAt, towardSun } from '../../src/look/sun.js';
import { button, expect, reload, spot, tab, test, timeIs } from './helpers.js';

const light = (page) => page.evaluate(() => window.__merrick.light()),
  clock = (page) => page.locator('#clock'),
  slide = (page, hour) => page.locator('#hour').fill(`${Math.round(hour * 60)}`),
  /** The mean color of the middle of the picture, where only the town is. The names over it are part of the interface. */
  tone = async (page) => {
    await page.addStyleTag({ content: '#names, #legend { visibility: hidden }' });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const png = (await page.screenshot({ clip: { x: 420, y: 200, width: 560, height: 360 } })).toString('base64');
    return page.evaluate(async (src) => {
      const i = await createImageBitmap(await (await fetch(src)).blob()),
        g = new OffscreenCanvas(i.width, i.height).getContext('2d');
      g.drawImage(i, 0, 0);
      const d = g.getImageData(0, 0, i.width, i.height).data,
        s = [0, 0, 0];
      for (let k = 0; k < d.length; k += 4) for (let c = 0; c < 3; c++) s[c] += d[k + c];
      return s.map((v) => (4 * v) / d.length);
    }, `data:image/png;base64,${png}`);
  },
  sum = (c) => c[0] + c[1] + c[2],
  panelIs = (page) => page.locator('#panel').evaluate((e) => (getComputedStyle(e).color.match(/\d+/g).slice(0, 3).reduce((a, v) => a + +v, 0) > 380 ? 'dark' : 'light')),
  goDown = async (page) => {
    await page.locator('#look').click();
    await page.locator('#street').click();
    const p = await spot(page, 22, 300, 0.8);
    await page.mouse.click(p.x, p.y);
    await expect(button(page, 'Go up')).toBeVisible();
  };

test('a dark device darkens the panels and never the town', async ({ page }) => {
  const day = await tone(page);
  expect(await panelIs(page)).toBe('light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => panelIs(page)).toBe('dark');
  const same = await tone(page);
  for (let i = 0; i < 3; i++) expect(Math.abs(same[i] - day[i])).toBeLessThan(1.5);
  await reload(page);
  expect(await panelIs(page)).toBe('dark');
  const again = await tone(page);
  for (let i = 0; i < 3; i++) expect(Math.abs(again[i] - day[i])).toBeLessThan(1.5);
  expect(await light(page)).toMatchObject({ day: 'sep', hour: 15, night: 0 });
});

test('the interface is light, dark or like the device, and remembers it', async ({ page }) => {
  await tab(page, 'Display');
  await expect(button(page, 'Match device')).toHaveAttribute('aria-pressed', 'true');
  const day = await tone(page);
  await button(page, 'Dark').click();
  await expect(button(page, 'Dark')).toHaveAttribute('aria-pressed', 'true');
  expect(await panelIs(page)).toBe('dark');
  expect(Math.abs(sum(await tone(page)) - sum(day))).toBeLessThan(4);
  await reload(page);
  expect(await panelIs(page)).toBe('dark');
  await page.emulateMedia({ colorScheme: 'dark' });
  await tab(page, 'Display');
  await button(page, 'Light').click();
  expect(await panelIs(page)).toBe('light');
  await button(page, 'Match device').click();
  expect(await panelIs(page)).toBe('dark');
});

test('one time for the map and the street, kept when going down and back up', async ({ page }) => {
  await timeIs(page, '3:00 pm');
  await slide(page, 20.5);
  await timeIs(page, '8:30 pm');
  await goDown(page);
  await expect(clock(page)).toBeVisible();
  await timeIs(page, '8:30 pm');
  expect(await light(page)).toMatchObject({ hour: 20.5, night: 1 });
  await page.locator('#hour').fill(`${9 * 60}`);
  await button(page, 'Go up').click();
  await timeIs(page, '9:00 am');
  expect(await light(page)).toMatchObject({ hour: 9, night: 0 });
  // there is no second place for it
  await tab(page, 'Display');
  await expect(page.locator('#panel #hour, #panel #day')).toHaveCount(0);
});

test('the time that was picked last comes back in that browser', async ({ page }) => {
  await page.locator('#day').selectOption('dec');
  await slide(page, 13.25);
  await reload(page);
  await timeIs(page, '1:15 pm');
  await expect(page.locator('#day')).toHaveValue('dec');
  expect(await light(page)).toMatchObject({ day: 'dec', hour: 13.25 });
});

test('the shadows on the map come from the real sun, and there are none at night', async ({ page }) => {
  for (const [day, hour] of [['sep', 15], ['jun', 9], ['dec', 12]]) {
    await page.locator('#day').selectOption(day);
    await slide(page, hour);
    const { toSun, sun } = await light(page),
      real = towardSun(sunAt(day, hour));
    for (let i = 0; i < 3; i++) expect(toSun[i], `${day} ${hour}`).toBeCloseTo(real[i], 4);
    expect(sun).toBeGreaterThan(0.3);
  }
  const at = [];
  await page.locator('#day').selectOption('sep');
  for (const h of [12, 19 + 1 / 12, 22]) {
    await slide(page, h);
    at.push([await tone(page), (await light(page)).sun]);
  }
  expect(at[2][1]).toBe(0);
  expect(sum(at[0][0])).toBeGreaterThan(1.8 * sum(at[2][0]));
  expect(sum(at[1][0])).toBeLessThan(sum(at[0][0]));
  expect(sum(at[1][0])).toBeGreaterThan(sum(at[2][0]));
});

test('quick picks go by the sun of the day, and so do the colors of the slider', async ({ page }) => {
  await expect(page.locator('#time [data-pick]')).toHaveText(['Sunrise', 'Day', 'Golden hour', 'Dusk', 'Night']);
  for (const [name, time, night] of [['Sunrise', '6:45 am', 0], ['Day', '12:45 pm', 0], ['Golden hour', '6:15 pm', 0], ['Dusk', '7:05 pm', null], ['Night', '8:25 pm', 1]]) {
    await button(page, name).click();
    await timeIs(page, time);
    await expect(page.locator('#time [aria-pressed="true"]')).toHaveText([name]);
    const n = (await light(page)).night;
    if (night === null) expect(n > 0.2 && n < 0.8).toBe(true);
    else expect(n).toBe(night);
  }
  const sky = () => page.locator('#time').evaluate((e) => ['--rise', '--set'].map((v) => +e.style.getPropertyValue(v))),
    sep = await sky();
  expect(sep.map((v) => v * 24)).toEqual([expect.closeTo(6.75, 1), expect.closeTo(18.8, 1)]);
  await page.locator('#day').selectOption('jun');
  const jun = await sky();
  expect(jun[0]).toBeLessThan(sep[0]);
  expect(jun[1]).toBeGreaterThan(sep[1]);
});

test('the time is a list of the 24 hours, and shows whatever time is set', async ({ page }) => {
  const lines = () => clock(page).locator('option').allTextContents(),
    knob = () => page.locator('#hour').inputValue();
  await expect(page.getByLabel('Date', { exact: true })).toHaveValue('sep');
  expect((await lines()).length).toBe(24);
  expect([(await lines())[0], (await lines())[12], (await lines())[23]]).toEqual(['12:00 am', '12:00 pm', '11:00 pm']);
  // an hour that is chosen moves the slider and the light
  await page.getByLabel('Time', { exact: true }).selectOption('6:00 pm');
  expect((await light(page)).hour).toBe(18);
  expect(await knob()).toBe('1080');
  // a time between two hours has its place in the list for as long as it is set
  await slide(page, 17.25);
  await timeIs(page, '5:15 pm');
  expect((await lines()).slice(16, 20)).toEqual(['4:00 pm', '5:00 pm', '5:15 pm', '6:00 pm']);
  await button(page, 'Dusk').click();
  await timeIs(page, '7:05 pm');
  expect((await lines()).slice(18, 21)).toEqual(['6:00 pm', '7:00 pm', '7:05 pm']);
  expect((await lines()).length).toBe(25);
  await clock(page).selectOption('8:00 pm');
  expect((await lines()).length).toBe(24);
  // both ends of the slider are midnight
  for (const h of [0, 24]) {
    await slide(page, h);
    await timeIs(page, '12:00 am');
  }
  // the arrow keys go hour by hour
  await clock(page).selectOption('9:00 am');
  await slide(page, 9.5);
  await clock(page).selectOption('10:00 am');
  expect((await light(page)).hour).toBe(10);
  // it follows while the day is played, and opens at the time that was set
  await button(page, 'Play the day').click();
  await expect.poll(async () => (await lines()).length).toBe(25);
  await clock(page).dispatchEvent('pointerdown');
  await expect(button(page, 'Play the day')).toBeVisible();
  await timeIs(page, '10:00 am');
});

test('Play the day runs from sunrise to sunset and goes back to the time that was set', async ({ page }) => {
  await slide(page, 11);
  const play = button(page, 'Play the day'),
    hours = [];
  await play.click();
  await expect(button(page, 'Stop')).toBeVisible();
  for (let i = 0; i < 5; i++) {
    hours.push((await light(page)).hour);
    await page.waitForTimeout(400);
  }
  expect(hours[0]).toBeLessThan(9);
  for (let i = 1; i < 5; i++) expect(hours[i]).toBeGreaterThan(hours[i - 1]);
  await expect(play).toBeVisible({ timeout: 40_000 });
  expect((await light(page)).hour).toBe(11);
  // stopping by hand goes back too, and taking hold of the time stays where it is put
  await play.click();
  await page.waitForTimeout(300);
  await button(page, 'Stop').click();
  expect((await light(page)).hour).toBe(11);
  await play.click();
  await page.waitForTimeout(300);
  await slide(page, 17);
  await expect(play).toBeVisible();
  expect((await light(page)).hour).toBe(17);
});

test('the time is under the panel and as wide, can always be reached and covers nothing', async ({ page }) => {
  for (const [width, height] of [[1440, 800], [1280, 720], [1110, 700], [1024, 768], [900, 700], [800, 600], [768, 1024], [390, 844], [360, 740]]) {
    await page.setViewportSize({ width, height });
    const at = (s) => page.locator(s).boundingBox();
    // what stands over the colors' key moves a moment after it gets a second row
    await expect(async () => {
      const [bar, panel] = [await at('#time'), await at('#panel')];
      expect([bar.x, bar.width].map(Math.round), `${width}`).toEqual([panel.x, panel.width].map(Math.round));
      if (width > 760) expect(bar.y, `${width}`).toBeGreaterThanOrEqual(panel.y + panel.height + 8);
      for (const s of ['#rail', '#panel', '#legend', '#blocks', '#around']) {
        const b = await at(s);
        expect(b.x + b.width <= bar.x + 0.5 || bar.x + bar.width <= b.x + 0.5 || b.y + b.height <= bar.y + 0.5 || bar.y + bar.height <= b.y + 0.5, `${width} ${s}`).toBe(true);
      }
    }).toPass({ timeout: 3000 });
    const bar = await at('#time');
    expect(bar.x, `${width}`).toBeGreaterThanOrEqual(0);
    expect(bar.x + bar.width, `${width}`).toBeLessThanOrEqual(width);
    // nothing in it is cut off or on top of something else
    expect(await page.locator('#time').evaluate((e) => e.scrollWidth - e.clientWidth), `${width}`).toBeLessThanOrEqual(0);
    for (const s of ['#day', '#play', '#hour', '#clock', '[data-pick="night"]']) {
      const b = await at(`#time ${s}`);
      expect(b.x >= bar.x && b.x + b.width <= bar.x + bar.width && b.y >= bar.y && b.y + b.height <= bar.y + bar.height, `${width} ${s}`).toBe(true);
    }
  }
});

test('an export has the time that is set, and the same lines by day and at night', async ({ page }) => {
  test.slow();
  await tab(page, 'Display');
  const save = async () => {
    const [d] = await Promise.all([page.waitForEvent('download'), button(page, 'Export view').click()]),
      dir = mkdtempSync(join(tmpdir(), 'merrick-'));
    await d.saveAs(join(dir, 'v.zip'));
    execFileSync('unzip', ['-qq', join(dir, 'v.zip'), '-d', dir]);
    await expect(button(page, 'Export view')).toBeEnabled();
    return (n) => readFileSync(join(dir, n));
  };
  const day = await save();
  await slide(page, 21);
  const night = await save();
  expect(day('camera.txt').toString()).toContain('Day and time: September 22, 3:00 pm\nSun: 39.8 degrees over the horizon');
  expect(night('camera.txt').toString()).toMatch(/Day and time: September 22, 9:00 pm\nSun: 2\d\.\d degrees under the horizon/);
  for (const n of ['lines.png', 'depth.png']) expect(night(n).equals(day(n)), n).toBe(true);
  expect(night('render.png').equals(day('render.png'))).toBe(false);
  expect(await light(page)).toMatchObject({ hour: 21, night: 1 });
});

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { blockAt, button, expect, look, tab, tapId, test } from './helpers.js';

const AVE = [60, -60]; // a T5 block on the east side of Merrick Ave, near the middle of the view. Only the street is in front of it
/** One in that row without balconies, which would hang over the windows, and with nothing of the interface over its front. Not every building in the common style has them. */
const bare = async (page) => {
  for (const y of [350, 310, 270, 230, 190, 150, 110, 70, 30, -10, -60, -110]) {
    const id = await blockAt(page, [60, y]),
      clear = id !== null && (await page.evaluate((i) => {
        const { P, at } = window.__merrick,
          r = P[i].foot[0][0],
          west = Math.min(...r.map((q) => q[0])),
          ys = r.filter((q) => q[0] < west + 1).map((q) => q[1]);
        return ys.every((v) => [0, 85].every((h) => { const p = at([west, v], h); return document.elementFromPoint(p.x, p.y)?.tagName === 'CANVAS'; }));
      }, id));
    if (clear && [1, 4].includes(id % 5)) return id;
  }
  throw new Error('no building without balconies there');
};

/**
 * For each upper floor of a block: how much the light changes along its west wall, through the windows and just above them.
 * shops: how much of the ground floor is as dark as glass, at the height of a head and under the ledges.
 */
const rows = async (page, id, shops = false) => {
  const png = (await page.screenshot()).toString('base64');
  return page.evaluate(
    async ([src, i, low]) => {
      const img = await createImageBitmap(await (await fetch(src)).blob()),
        c = new OffscreenCanvas(img.width, img.height),
        g = c.getContext('2d', { willReadFrequently: true }),
        k = img.width / innerWidth,
        { P, at } = window.__merrick,
        b = P[i],
        r = b.foot[0][0],
        west = Math.min(...r.map((q) => q[0])),
        ys = r.filter((q) => q[0] < west + 1).map((q) => q[1]),
        [y0, y1] = [Math.min(...ys) + 4, Math.max(...ys) - 4];
      g.drawImage(img, 0, 0);
      const along = (h) =>
          Array.from({ length: 160 }, (_, n) => {
            const p = at([west, y0 + ((y1 - y0) * n) / 159], h),
              d = g.getImageData(Math.round(p.x * k), Math.round(p.y * k), 1, 1).data;
            return 0.3 * d[0] + 0.59 * d[1] + 0.11 * d[2];
          }),
        change = (h) => {
          const v = along(h),
            m = v.reduce((a, x) => a + x, 0) / v.length;
          return Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / v.length);
        };
      if (low) {
        // the wall over the shops has no glass
        const wall = along(13).sort((a, b) => a - b)[80];
        return [6.5, 1.5].map((h) => along(h).filter((v) => v < wall * 0.7).length / 160);
      }
      return b.layers.filter((l) => l.y0 > 0).map((l) => [change(l.y0 + 5.7), change(l.y0 + 10.1)]);
    },
    [`data:image/png;base64,${png}`, id, shops],
  );
};
const settled = (page) => page.waitForFunction(() => window.__merrick.still() > 0.01);

test('every upper floor has its row of windows, also a new one, and the plain looks have none', async ({ page }) => {
  test.slow(); // several pictures in the Render look, without a graphics card
  await page.setViewportSize({ width: 1300, height: 640 });
  await tab(page, 'Display');
  await page.locator('[data-show=trees]').uncheck();
  await page.locator('[data-show=names]').uncheck();
  await page.locator('[data-show=life]').uncheck(); // no street lamp in front of the wall
  for (let i = 0; i < 5; i++) await page.locator('#zin').click();
  const id = await bare(page),
    windows = (r) => r.filter(([through, above]) => through > 12 && through > 3 * above).length;
  await page.mouse.move(650, 630);
  // the usual view has painted fronts, and the white one is plain
  const skins = () => page.evaluate((i) => window.__merrick.skins(i), id);
  expect((await skins()).sort()).toEqual([expect.stringMatching(/^front common \d$/), expect.stringMatching(/^shops common \d$/)]);
  await look(page, 'White mass');
  await page.mouse.move(650, 630);
  expect(await skins()).toEqual(['white']);
  expect(windows(await rows(page, id))).toBe(0);
  await look(page, 'Materials');
  await page.locator('#render').check();
  await settled(page);
  expect(windows(await rows(page, id))).toBe(5);
  // shop windows between pieces of front wall, and a wall under them that only the doors go through
  const [head, foot] = await rows(page, id, true);
  expect(head).toBeGreaterThan(0.3);
  expect(head).toBeLessThan(0.85);
  expect(foot).toBeLessThan(head / 2);
  // the white look and the zone colors stay plain massing, in this light too
  for (const key of ['White mass', 'Zone color']) {
    await look(page, key);
    await settled(page);
    expect(windows(await rows(page, id)), key).toBe(0);
    await look(page, 'Materials');
  }
  await tapId(page, id);
  await page.locator('#more').click();
  await page.keyboard.press('Escape');
  await settled(page);
  expect(windows(await rows(page, id))).toBe(6);
});

test('each style paints a building its own way in the Render look', async ({ page }) => {
  const id = await blockAt(page, AVE),
    skins = () => page.evaluate((i) => window.__merrick.skins(i), id),
    face = (list) => list.find((n) => n.startsWith('face '));
  await tapId(page, id);
  await tab(page, 'Display');
  await page.locator('#render').check();
  expect(face(await skins())).toMatch(/^face common \d$/);
  for (const [to, shops] of [['townhouses', true], ['office', true], ['apartments', false]]) {
    await page.locator('#style').selectOption(to);
    await expect.poll(async () => face(await skins())).toMatch(new RegExp(`^face ${to} \\d$`));
    expect((await skins()).includes(`glass ${to}`), to).toBe(shops);
  }
});

test('an exported view has the low walls of the decks in its lines, and plain massing in its depth', async ({ page }) => {
  test.slow(); // two exports, without a graphics card
  await page.setViewportSize({ width: 1000, height: 560 });
  const save = async () => {
    const [d] = await Promise.all([page.waitForEvent('download'), button(page, 'Export view').click()]),
      dir = mkdtempSync(join(tmpdir(), 'merrick-'));
    await d.saveAs(join(dir, 'v.zip'));
    execFileSync('unzip', ['-qq', join(dir, 'v.zip'), '-d', dir]);
    return (n) => readFileSync(join(dir, `${n}.png`));
  };
  await tab(page, 'Display');
  await page.locator('[data-show=trees]').uncheck();
  // the deck west of Merrick Ave is in the middle of the view
  for (let i = 0; i < 4; i++) await page.locator('#zin').click();
  const plain = await save();
  await page.locator('#render').check();
  const real = await save();
  expect(real('depth').equals(plain('depth'))).toBe(true);
  expect(real('lines').equals(plain('lines'))).toBe(false);
  expect(real('render').equals(plain('render'))).toBe(false);
});

test('an exported view has no cars, people or lamps in it', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 560 });
  const save = async () => {
    const [d] = await Promise.all([page.waitForEvent('download'), button(page, 'Export view').click()]),
      dir = mkdtempSync(join(tmpdir(), 'merrick-'));
    await d.saveAs(join(dir, 'v.zip'));
    execFileSync('unzip', ['-qq', join(dir, 'v.zip'), '-d', dir]);
    return (n) => readFileSync(join(dir, `${n}.png`));
  };
  await tab(page, 'Display');
  for (let i = 0; i < 6; i++) await page.locator('#zin').click();
  expect(await page.evaluate(() => window.__merrick.life().shown)).toBe(true);
  // the first picture after a zoom can have a point or two of another shade, with the town life or without
  await save();
  const lively = await save();
  expect(await page.evaluate(() => window.__merrick.life().shown)).toBe(true); // it is back on the board
  await page.locator('[data-show=life]').uncheck();
  const empty = await save();
  for (const n of ['render', 'lines', 'depth']) expect(lively(n).equals(empty(n)), n).toBe(true);
  // and no lit streets, when one was about to pick where to stand
  await page.locator('#street').click();
  const lit = await save();
  expect(await page.evaluate(() => window.__merrick.tool)).toBe('select');
  for (const n of ['render', 'lines', 'depth']) expect(lit(n).equals(empty(n)), n).toBe(true);
});

// The ground and the trees of the Render look, seen from above.
import { readFileSync } from 'node:fs';
import { pairs } from '../../src/layout/clip.js';
import { along, ground, roadsFrom } from '../../src/life/roads.js';
import { colors, expect, flat, tab, test } from './helpers.js';

const design = JSON.parse(readFileSync(new URL('../../src/data/design.json', import.meta.url))),
  road = ground(design.land.road.map((p) => p.map(pairs))),
  // 4.4 ft beside the middle of a lane there is no oil and no track of a tire
  places = roadsFrom(design.ways, design.base.map((v) => v / 10), road).lanes.flatMap((l) =>
    Array.from({ length: Math.floor(l.len / 14) }, (_, i) => along(l, 8 + 14 * i)).map(([x, y, dx, dy]) => [0, 4.4, -4.4].map((o) => [x + dy * o, y - dx * o])),
  );
const bright = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
/** How much darker the middle of the lanes is than beside it, over many places in view where all three are plain asphalt. */
async function oil(page) {
  const at = await page.evaluate((list) => {
      const clear = ({ x, y }) => document.elementFromPoint(x, y)?.tagName === 'CANVAS';
      return list.map((p) => p.map((q) => window.__merrick.at(q))).filter((p) => p.every((q) => q.x > 5 && q.y > 5 && q.x < innerWidth - 5 && q.y < innerHeight - 5 && clear(q))).slice(0, 400);
    }, places),
    seen = await colors(page, await page.screenshot(), at.flat()),
    gray = ([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b) < 26,
    ratios = [];
  for (let i = 0; i < seen.length; i += 3) {
    const [mid, a, b] = seen.slice(i, i + 3),
      side = (bright(a) + bright(b)) / 2;
    // not where a crown, a shadow or paint covers one of them
    if ([mid, a, b].every(gray) && Math.abs(bright(a) - bright(b)) < 6 && bright(mid) > side * 0.6 && bright(mid) < side * 1.3) ratios.push(bright(mid) / side);
  }
  ratios.sort((a, b) => a - b);
  return { n: ratios.length, mid: ratios[ratios.length >> 1] };
}

test('tires and oil leave their marks on the streets in the Render look, and the map stays plain', async ({ page }) => {
  await flat(page, 0);
  for (let i = 0; i < 4; i++) await page.locator('#zin').click();
  await page.waitForTimeout(300);
  const plain = await oil(page);
  await tab(page, 'Display');
  await page.locator('#render').check();
  await expect.poll(() => page.evaluate(() => window.__merrick.still()), { timeout: 30000 }).toBe(1);
  const worn = await oil(page);
  expect(plain.n).toBeGreaterThan(20);
  expect(worn.n).toBeGreaterThan(20);
  expect(plain.mid).toBeGreaterThan(0.985);
  expect(worn.mid, 'faint, but there').toBeLessThan(0.97);
  expect(worn.mid).toBeGreaterThan(0.75);
});

test('the Render look has the same trees as the map, and leaves the map as it was', async ({ page }) => {
  const trees = () => page.evaluate(() => JSON.stringify(window.__merrick.trees)),
    map = () => page.screenshot({ clip: { x: 420, y: 90, width: 600, height: 520 } }); // clear of the panels
  await tab(page, 'Display');
  await page.mouse.move(700, 400);
  const before = await trees();
  let shot;
  // the first one can be from before the page has settled
  await expect.poll(async () => {
    const last = shot;
    shot = await map();
    return !!last?.equals(shot);
  }, { intervals: [300] }).toBe(true);
  await page.locator('#render').check();
  await expect.poll(() => page.evaluate(() => window.__merrick.still())).toBeGreaterThan(0.02);
  expect(await trees()).toBe(before);
  await page.locator('#render').uncheck();
  await page.mouse.move(700, 400);
  await expect.poll(async () => (await map()).equals(shot), { timeout: 15000 }).toBe(true);
});

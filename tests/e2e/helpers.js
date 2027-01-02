import { expect, test as base } from '@playwright/test';

/** Opens the app before each test, and fails a test that leaves an error in the console. */
export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    // fonts come from the web. Tests run without them.
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ contentType: 'text/css', body: '' }));
    // the tests start from the plan's plain blocks, not from the user's layout
    await page.goto('/merrick-lab.html?plain');
    await ready(page);
    await use(page);
    expect(errors, 'console or page errors').toEqual([]);
  },
});
export { expect };

export const ready = (page) => page.waitForFunction(() => window.__merrick && window.__merrick.info().triangles > 0);
export const reload = async (page) => {
  await page.reload();
  await ready(page);
};

/** Places on the board, in the design's axes, in ft. */
export const HOUSE = [-690, 700], // a T3 lot
  SLANTED = [-506, 1050], // a T3 lot on the slanted street
  PINK = [-232, 1134], // the parking lot west of Merrick Ave, with a building that stays
  SINGLE = [-1150, 600], // a T2 lot
  BIG = [400, 600], // the lot that is T5 and commercial
  DECK = [-250, 160], // the deck lot with room for a ramp
  PARK = [415, -90]; // the main park

/** The lot at a place, or with a name, as it is now. */
export const lotAt = (page, what) =>
  page.evaluate((w) => {
    const { P } = window.__merrick,
      here = P.filter((b) => b.cell && b.into === undefined);
    if (typeof w === 'string') return here.find((b) => b.name === w).id;
    const inside = ([r]) => r.reduce((odd, [x0, y0], i) => {
      const [x1, y1] = r[(i + r.length - 1) % r.length];
      return y0 > w[1] !== y1 > w[1] && w[0] < ((x1 - x0) * (w[1] - y0)) / (y1 - y0) + x0 ? !odd : odd;
    }, false);
    return here.find((b) => b.foot.some(inside)).id;
  }, what);
/** The block on the lot at a place, or nothing. */
export const blockAt = async (page, what) => {
  const id = await lotAt(page, what);
  return page.evaluate((i) => window.__merrick.P.find((b) => !b.cell && b.into === undefined && !b.up && b.cells.includes(i))?.id ?? null, id);
};
export const roof = (page, id) => page.evaluate((i) => window.__merrick.roof(i), id);
export const block = (page, id) => page.evaluate((i) => { const { name, floors, deck, lot, H, zone, up, at, into, cells, on } = window.__merrick.P[i]; return { name, floors, deck, lot, H, zone, up, at, into, cells, on }; }, id);
export const tapId = async (page, id) => {
  const p = await roof(page, id);
  await page.mouse.click(p.x, p.y);
  return p;
};
/** Taps the block on a lot, or the lot when it is open. */
export const tap = async (page, what) => {
  const id = (await blockAt(page, what)) ?? (await lotAt(page, what));
  await tapId(page, id);
  await expect.poll(() => page.evaluate(() => window.__merrick.sel)).toBe(id);
  return id;
};
/** A point of the board on the screen, h ft up. */
export const spot = (page, x, y, h = 0) => page.evaluate(([x, y, h]) => window.__merrick.at([x, y], h), [x, y, h]);
/** Looks straight down with the streets up, and so many steps further away: two show the houses in the west beside the card, three the open lots there. */
export const flat = async (page, out = 2) => {
  await page.locator('#look').click();
  await page.locator('#compass').click();
  for (let i = 0; i < out; i++) await page.locator('#zout').click();
};
export const tool = (page, name) => page.locator('#blocks, #rail').getByRole('button', { name, exact: true });
/** The list of hours shows this time. */
export const timeIs = (page, t) => expect.poll(() => page.locator('#clock').evaluate((e) => e.selectedOptions[0].textContent)).toBe(t);
export const tab = (page, name) => page.getByRole('tab', { name, exact: true }).click();
/** What the tools work on: 'Edit buildings' or 'Edit lots', on the Build tab. */
export const layer = async (page, name) => {
  await tab(page, 'Build');
  await page.getByRole('button', { name, exact: true }).click();
};
/** Opens the fold with what is needed now and then, on the Build tab. */
export const more = async (page) => {
  await tab(page, 'Build');
  if (!(await page.locator('#extra').evaluate((e) => e.open))) await page.locator('#extra summary').click();
};
/** Shows downtown again: the button for the whole model goes back to it when it is pressed once more. */
export const center = async (page) => {
  if (!(await page.locator('#all').innerText()).startsWith('Center')) await page.locator('#all').click();
  await page.locator('#all').click();
};
/** The zones on the board, or the materials again. */
export const look = async (page, name) => {
  await tab(page, 'Display');
  await page.getByRole('button', { name, exact: true }).click();
};
export const button = (page, name) => page.getByRole('button', { name, exact: true });
export const masses = (page) => page.evaluate(() => window.__merrick.P.filter((b) => b.into === undefined && !b.cell).length);
/** Where every block stands, as text. */
export const places = (page) => page.evaluate(() => window.__merrick.P.filter((b) => !b.cell).map((b) => JSON.stringify([b.layers.map((l) => l.polys), b.foot, b.up, b.into ?? null])));
const TYPE = { Building: 'building', Parking: 'deck', Park: 'park' },
  KIND = { Park: 'park', Plaza: 'plaza', Arboretum: 'arboretum', Trails: 'trails' };
/** The type on the card, and its number of floors or levels. */
export const is = async (page, type, n) => {
  await expect(page.locator('#type')).toHaveValue(TYPE[type]);
  await expect(page.locator('#count')).toHaveValue(`${n}`);
};
/** Picks a type, and for a park its kind on the second menu. */
export const turnInto = async (page, type) => {
  const at = page.locator('#type');
  if (!KIND[type]) return at.selectOption(TYPE[type]);
  if ((await at.inputValue()) !== 'park') await at.selectOption('park');
  await page.locator('#parkType').selectOption(KIND[type]);
};
/** A checkbox of the design of a park. */
export const has = (page, name) => page.locator('#info').getByRole('checkbox', { name, exact: true });
/** The row that opens under the tools of a card, for the tool that is picked. */
export const opts = (page) => page.locator('#blocks .opts:visible');
/** Presses at one point and drags to another. Leaves the button down. */
export const drag = async (page, from, to, steps = 6) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps });
};
/** The way a handle points on the screen, in radians. */
export const way = async (handle) => parseFloat((await handle.evaluate((e) => e.firstElementChild.style.transform)).match(/rotate\((.*)rad/)[1]);
/** Pulls a handle on a lot line or a wall by some px along the way it points. */
export const pull = async (page, handle, px) => {
  const b = await handle.boundingBox(),
    a = await way(handle),
    [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  await drag(page, { x, y }, { x: x + Math.cos(a) * px, y: y + Math.sin(a) * px });
};
/** Sq ft of ground under the block, from the model. */
export const covers = (page, id) =>
  page.evaluate((i) => {
    const b = window.__merrick.P[i],
      area = (r) => Math.abs(r.reduce((a, [x, y], k) => { const [u, v] = r[(k + 1) % r.length]; return a + x * v - u * y; }, 0)) / 2;
    return (b.lot || b.cell ? b.foot : b.layers[0].polys).reduce((a, p) => a + area(p[0]) - p.slice(1).reduce((s, h) => s + area(h), 0), 0);
  }, id);
/** Sq ft of a block that is over a street, a sidewalk or the main park. */
export const overEdge = (page, id) => page.evaluate((i) => window.__merrick.off(i), id);
/** The colors of a picture at some places, red, green and blue from 0 to 255: of 9 by 9 points around each, the one in the middle by brightness. */
export const colors = (page, png, places) =>
  page.evaluate(async ([src, at]) => {
    const i = new Image();
    i.src = `data:image/png;base64,${src}`;
    await i.decode();
    const c = new OffscreenCanvas(innerWidth, innerHeight).getContext('2d'),
      l = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
    c.drawImage(i, 0, 0, innerWidth, innerHeight);
    return at.map(({ x, y }) => {
      const d = c.getImageData(Math.round(x) - 4, Math.round(y) - 4, 9, 9).data;
      return Array.from({ length: 81 }, (_, k) => [...d.slice(k * 4, k * 4 + 3)]).sort((a, b) => l(a) - l(b))[40];
    });
  }, [png.toString('base64'), places]);

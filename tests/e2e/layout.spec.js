// The tool cards, the card of what is picked, the panel and the view, and the objects that came with them.
import { block, blockAt, button, covers, DECK, drag, expect, HOUSE, is, layer, lotAt, masses, places, reload, SLANTED, spot, tab, tap, tapId, test, tool } from './helpers.js';

const WIDE = [-90, 540], // a lot on Merrick Ave with room for trees beside a fountain
  box = (page, sel) => page.locator(sel).boundingBox(),
  hint = (page) => page.locator('#hint'),
  title = (page) => page.locator('#info .ihead h2'),
  over = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height,
  parks = (page) => page.evaluate(() => window.__merrick.P.filter((c) => c.cell && c.into === undefined && c.zone === 'park').map((c) => c.id));

test('what is picked shows on the left under the tools, and the panel on the right stays where it is', async ({ page }) => {
  const [tools, objects] = await Promise.all([0, 1].map((k) => page.locator('#blocks .tools').nth(k).boundingBox())),
    panel = await box(page, '#panel'),
    rail = await box(page, '#rail');
  expect(objects.x).toBeGreaterThan(tools.x + tools.width);
  await tap(page, HOUSE);
  const card = await box(page, '#info');
  expect(card.x).toBeCloseTo(tools.x, 0);
  expect(card.width).toBeCloseTo(tools.width, 0);
  expect(card.y).toBeGreaterThan(tools.y + tools.height);
  expect(card.x + card.width).toBeLessThan(panel.x);
  expect(await box(page, '#panel')).toEqual(panel);
  expect(await box(page, '#rail')).toEqual(rail);
  for (const s of ['#rail', '#blocks', '#legend', '#around', '#time']) expect(over(card, await box(page, s)), s).toBe(false);
  // the longest card scrolls and leaves the view alone
  await page.setViewportSize({ width: 1024, height: 600 });
  expect(over(await box(page, '#info'), await box(page, '#rail'))).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(600);
});

test('every card is where the user drew it', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 900 });
  const at = async (s) => Object.values(await box(page, s)).map((v) => Math.round(v));
  for (const [s, want] of [
    ['#blocks .tools:first-child', [12, 12, 320, 68]],
    ['#blocks .tools:last-child', [344, 12, 320, 68]],
    ['#around', [676, 12, 68, 68]],
    ['#rail', [12, 760, 320, 128]],
    ['#panel', [1028, 12, 320, 734]],
    ['#time', [1028, 758, 320, 130]],
  ]) expect(await at(s), s).toEqual(want);
  await expect(page.locator('#blocks h2')).toHaveCount(0);
  for (const s of ['#blocks', '#rail']) for (const b of await page.locator(`${s} button`).all()) expect((await b.boundingBox()).width).toBe(76);
  for (const b of await page.locator('#blocks svg, #rail svg').all()) expect(await b.evaluate((e) => [e.getBoundingClientRect().width, e.getBoundingClientRect().height])).toEqual([22, 22]);
});

const SIZES = [[1920, 1080], [1440, 900], [1440, 800], [1280, 720], [1110, 700], [1100, 760], [1024, 768], [961, 700], [960, 700], [900, 700], [896, 640], [800, 600], [768, 1024], [390, 844], [360, 740]];
test('the colors are explained at the bottom middle, and the key covers nothing', async ({ page }) => {
  await tap(page, HOUSE);
  for (const look of ['materials', 'zones']) {
    if (look === 'zones') {
      await page.setViewportSize({ width: 1440, height: 900 });
      await tab(page, 'Display');
      await button(page, 'Zone color').click();
      await expect(page.locator('#legend')).toContainText('Edge of the transect');
    }
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      await expect(async () => {
        const key = await box(page, '#legend');
        expect(Math.abs(key.x + key.width / 2 - width / 2), `${look} ${width}`).toBeLessThan(1);
        for (const s of ['#rail', '#panel', '#time', '#info', '#blocks', '#around']) expect(over(key, await box(page, s)), `${look} ${width} ${s}`).toBe(false);
        if (width <= 760) return expect(key.y, `${look} ${width}`).toBeLessThan(20);
        expect(height - key.y - key.height, `${look} ${width}`).toBeCloseTo(12, 0);
        // all of it can be read
        expect(await page.locator('#legend').evaluate((e) => [e.scrollWidth - e.clientWidth, e.scrollHeight - e.clientHeight]), `${look} ${width}`).toEqual([0, 0]);
        // and what is picked still has room to be read
        expect((await box(page, '#info')).height, `${look} ${width}`).toBeGreaterThan(200);
      }).toPass({ timeout: 3000 });
    }
  }
});

test('the Park tool makes a lot a park, takes off what stands there, and Clear gives the lot back', async ({ page }) => {
  const lot = await lotAt(page, HOUSE),
    was = await places(page),
    n = await masses(page);
  await page.locator('#look').click();
  const p = await spot(page, ...HOUSE);
  await tool(page, 'Park').click();
  await expect(hint(page)).toContainText('Tap a lot for the park');
  await page.mouse.click(p.x, p.y);
  await expect(tool(page, 'Select')).toHaveAttribute('aria-pressed', 'true');
  await expect(title(page)).toHaveText('Park, 51 Smith St, 11566');
  await expect(page.locator('#putP')).toHaveAttribute('aria-pressed', 'true');
  expect(await masses(page)).toBe(n - 1);
  expect(await parks(page)).toContain(lot);
  await expect.poll(() => page.evaluate((i) => window.__merrick.treesOn(i), lot)).toBeGreaterThan(0);
  await reload(page);
  expect(await parks(page)).toContain(lot);
  await tapId(page, lot);
  await page.locator('#endPark').click();
  expect((await block(page, lot)).zone).toBe('T3');
  await button(page, 'Undo').click();
  await button(page, 'Undo').click();
  expect(await places(page)).toEqual(was);
  // the main park and the streets are left alone
  await page.locator('#look').click();
  await tool(page, 'Park').click();
  const q = await spot(page, 480, -60);
  await page.mouse.click(q.x, q.y);
  await expect(button(page, 'Undo')).toBeDisabled();
});

test('the card turns a building into parking or a park, and back', async ({ page }) => {
  await tap(page, SLANTED);
  await is(page, 'Building', 3);
  await page.locator('#putP').click();
  await expect(title(page)).toHaveText('Park');
  await page.locator('#putB').click();
  await is(page, 'Building', 3);
  await page.locator('#putD').click();
  await is(page, 'Parking', 2);
});

test('the headers are as clear as the rest, and nothing scrolls behind them', async ({ page }) => {
  await tap(page, HOUSE);
  const look = (sel) => page.locator(sel).evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).backdropFilter]);
  for (const sel of ['#info .ihead', '#panel > header']) expect(await look(sel), sel).toEqual(['rgba(0, 0, 0, 0)', 'none']);
  await page.setViewportSize({ width: 1024, height: 600 });
  for (const sel of ['#info', '#panel']) {
    const [card, head] = [page.locator(sel), page.locator(`${sel} > :first-child`)],
      at = await head.boundingBox();
    const body = await card.locator('.body').evaluate((e) => ((e.scrollTop = 1e4), [e.scrollTop, e.getBoundingClientRect().top]));
    expect(body[0], sel).toBeGreaterThan(0);
    expect(body[1], sel).toBeGreaterThanOrEqual(at.y + at.height - 1);
    expect(await head.boundingBox(), sel).toEqual(at);
  }
  // a change on the card draws it again, and it stays where it was scrolled to
  const top = () => page.locator('#info .body').evaluate((e) => e.scrollTop);
  await page.locator('#info .body').evaluate((e) => (e.scrollTop = 40));
  await page.locator('#more').click({ force: true });
  expect(await top()).toBe(40);
});

test('the panel says on every tab where the streets and addresses are from', async ({ page }) => {
  for (const t of ['Build', 'Zones', 'Display', 'Today']) {
    await tab(page, t);
    const credit = page.locator('#panel .credit');
    await expect(credit).toContainText('© OpenStreetMap contributors');
    await expect(credit.getByRole('link')).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright');
  }
});

test('parking decks are gray', async ({ page }) => {
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    const c = await page.evaluate(() => { const e = document.createElement('i'); e.style.color = 'var(--deck)'; document.body.append(e); const v = getComputedStyle(e).color.match(/\d+/g).map(Number); e.remove(); return v; });
    expect(Math.max(...c) - Math.min(...c), `${colorScheme} ${c}`).toBeLessThan(12);
  }
});

test('the card says Object type over its tabs, and the address or the street of a building', async ({ page }) => {
  await tap(page, HOUSE);
  const head = page.locator('#info .body h3').first();
  await expect(head).toHaveText('Object type');
  expect((await head.boundingBox()).y).toBeLessThan((await box(page, '#putB')).y);
  await expect(page.getByRole('group', { name: 'Object type' })).toBeVisible();
  // the address its lot has today
  await expect(title(page)).toHaveText('51 Smith St, 11566');
  await page.keyboard.press('Escape');
  // this one has none, so it is called after its street
  await tap(page, [60, 600]);
  await expect(title(page)).toHaveText('Merrick Ave');
  await page.locator('#putP').click();
  await expect(title(page)).toHaveText('Park, Merrick Ave');
});

test('paths and a fountain go into the park that is picked, and the trees make room', async ({ page }) => {
  const lot = await lotAt(page, WIDE),
    paths = () => page.evaluate((i) => window.__merrick.P[i].paths ?? false, lot),
    trees = () => page.evaluate((i) => window.__merrick.treesOn(i), lot);
  await button(page, 'Paths').click();
  await expect(hint(page)).toContainText('Pick a park on the board first.');
  await tap(page, WIDE);
  await page.locator('#putP').click();
  await expect.poll(trees).toBeGreaterThan(0);
  await button(page, 'Paths').click();
  await expect(button(page, 'Paths')).toHaveAttribute('aria-pressed', 'true');
  expect(await paths()).toBe(true);
  await button(page, 'Fountain').click();
  await expect(button(page, 'Fountain')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate((i) => window.__merrick.fountains.some((f) => f.id === i), lot)).toBe(true);
  expect(await trees()).toBeGreaterThan(0);
  // the same switches are in the design of the park
  await button(page, 'Modify park design details').click();
  await expect(page.locator('#parkPaths')).toBeChecked();
  await expect(page.locator('#parkFountain')).toBeChecked();
  await page.locator('#parkPaths').uncheck();
  expect(await paths()).toBe(false);
  await button(page, 'Done').click();
  await expect(button(page, 'Paths')).toHaveAttribute('aria-pressed', 'false');
});

test('a label can be put on the board, renamed, moved and taken off, and it is kept', async ({ page }) => {
  const labels = () => page.evaluate(() => window.__merrick.labels.map((l) => [l.text, ...l.at])),
    own = (name) => page.locator('#names').getByRole('button', { name: `Label ${name}`, exact: true });
  await tool(page, 'Label').click();
  await page.mouse.click(640, 420);
  await expect(page.getByLabel('Label', { exact: true }).and(page.locator('input'))).toBeFocused();
  await page.keyboard.type('Food hall');
  await page.keyboard.press('Enter');
  await expect(own('Food hall')).toBeVisible();
  await expect(tool(page, 'Select')).toHaveAttribute('aria-pressed', 'true');
  const [[, x, y]] = await labels();
  await reload(page);
  expect(await labels()).toEqual([['Food hall', x, y]]);
  await own('Food hall').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Market');
  await page.keyboard.press('Enter');
  const b = await own('Market').boundingBox(),
    from = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  await tool(page, 'Label').click();
  await drag(page, from, { x: from.x + 90, y: from.y + 40 });
  await page.mouse.up();
  await expect.poll(async () => (await labels())[0][1]).not.toBe(x);
  // a name with nothing in it is no label
  await page.mouse.click(560, 520);
  await page.keyboard.press('Enter');
  expect((await labels()).length).toBe(1);
  await page.keyboard.press('Escape');
  await tool(page, 'Erase').click();
  await own('Market').click();
  expect(await labels()).toEqual([]);
  await button(page, 'Undo').click();
  expect((await labels()).length).toBe(1);
});

test('Reset board goes back to how the board opens, and Undo brings the changes back', async ({ page }) => {
  const was = await places(page),
    reset = button(page, 'Reset board');
  await expect(reset).toBeDisabled();
  await tap(page, HOUSE);
  await page.locator('#less').click();
  await page.keyboard.press('Escape');
  await button(page, 'Clear board').click();
  const mine = await places(page);
  await reset.click();
  expect(await places(page)).toEqual(was);
  await expect(reset).toBeDisabled();
  await button(page, 'Undo').click();
  expect(await places(page)).toEqual(mine);
});

test('the levels of parking are set on its card, and on the Zones tab for what is new', async ({ page }) => {
  await expect(page.locator('#tools')).toContainText('Divide building');
  await expect(page.locator('#panel')).not.toContainText('Define parking');
  await tapId(page, await blockAt(page, DECK));
  await is(page, 'Parking', 2);
  await page.locator('#more').click();
  await is(page, 'Parking', 3);
  await expect(page.locator('#info')).not.toContainText('Lot coverage'); // up close, as for a building
  await expect(button(page, 'Modify parking design details')).toBeEnabled();
  await page.keyboard.press('Escape');
  await tab(page, 'Zones');
  const start = page.getByLabel('Levels of a new parking deck', { exact: true });
  await expect(start).toHaveValue('2');
  await start.fill('3');
  await start.press('Enter');
  await tap(page, HOUSE);
  await page.locator('#putD').click();
  await is(page, 'Parking', 3);
});

test('a lot is cut into equal parts from the Build tab, and only with one picked', async ({ page }) => {
  await layer(page, 'Edit lots');
  await page.locator('#look').click();
  const lot = await lotAt(page, HOUSE),
    size = await covers(page, lot),
    cells = () => page.evaluate(() => window.__merrick.P.filter((c) => c.cell && c.into === undefined).length),
    n = await cells(),
    p = await spot(page, ...HOUSE);
  await page.mouse.click(p.x, p.y);
  await expect(title(page)).toHaveText('Lot, 51 Smith St, 11566');
  await page.getByLabel('Equal parts', { exact: true }).fill('3');
  await button(page, 'Cut across the longer way').click();
  await expect.poll(cells).toBe(n + 2);
  expect(await covers(page, lot)).toBeLessThan(size * 0.45);
  await button(page, 'Undo').click();
  await page.keyboard.press('Escape');
  await button(page, 'Cut across the longer way').click();
  await expect(tool(page, 'Cut')).toHaveAttribute('aria-pressed', 'true');
  expect(await cells()).toBe(n);
});

test('commercial lots and parking have the numbers of the user, in gray, and T2 has none to set', async ({ page }) => {
  const rule = (n) => page.getByLabel(n, { exact: true });
  await tab(page, 'Zones');
  for (const [n, v] of [['Least floors in Commercial', '1'], ['Most floors in Commercial', '8'], ['Floors of a new building in Commercial', '2'], ['Least levels of parking', '0'], ['Most levels of parking', '6']]) {
    await expect(rule(n)).toHaveValue('');
    await expect(rule(n)).toHaveAttribute('placeholder', v);
  }
  await expect(rule('Most floors in T2, single family')).toBeDisabled();
  // a building that is put on a commercial lot starts with two, and stops at eight
  await tap(page, HOUSE);
  await page.locator('#zone').selectOption('commercial');
  if (await page.locator('#putB').getAttribute('aria-pressed') !== 'true') await page.locator('#putB').click();
  await page.locator('#count').fill('30');
  await page.keyboard.press('Enter');
  await is(page, 'Building', 8);
});

test('Cmd Z or Ctrl Z takes the last change back, and not while typing', async ({ page }) => {
  await tap(page, HOUSE);
  await page.locator('#less').click();
  await is(page, 'Building', 2);
  await page.locator('#count').focus();
  await page.keyboard.press('ControlOrMeta+z');
  await is(page, 'Building', 2);
  await page.locator('#putB').focus();
  await page.keyboard.press('ControlOrMeta+z');
  await is(page, 'Building', 3);
});

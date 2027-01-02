// What the floors of a building are for: on its card, floor by floor, on the Build tab and in color.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { block, button, expect, reload, roof, tab, tapId, test } from './helpers.js';

/** Taps a T4 building that has nothing in front of its roof, and gives its number. */
const pickT4 = async (page) => {
  const ids = await page.evaluate(() => window.__merrick.P.filter((b) => !b.cell && b.into === undefined && !b.deck && !b.lot && !b.up && b.zone === 'T4' && b.floors >= 4).map((b) => b.id));
  for (const id of ids) {
    const p = await roof(page, id);
    if (!(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', p))) continue;
    await tapId(page, id);
    if ((await page.evaluate(() => window.__merrick.sel)) === id) return id;
  }
  throw new Error('no T4 building to tap');
};
/** The use that was set for each floor. Without one it goes with the building. */
const uses = (page, id) => page.evaluate((i) => window.__merrick.P[i].layers.map((l) => l.use ?? null), id);
/** The numbers of a list of facts by their names, in sq ft or as they are. */
const facts = (page, list) =>
  page.locator(list).evaluate((dl) => Object.fromEntries([...dl.querySelectorAll('dt')].map((t) => [t.textContent.trim(), t.nextElementSibling.textContent.trim()])));
const n = (text) => +text.replace(/[^\d]/g, '');
const SHOPS = '#useShops',
  F1 = '#usePark1',
  F2 = '#usePark2';
/** Shops, Parking F1 and Parking F2. */
const ticked = (page) => page.locator('#info .boxes input:not(#useSingle, #drive)').evaluateAll((l) => l.map((x) => x.checked));
const none = (n) => Array(n).fill(null);
const up = 'Modify building design details';

test('a building gets shops and parking with three checkboxes that always show, and each one is a step for Undo', async ({ page }) => {
  const id = await pickT4(page),
    info = page.locator('#info'),
    was = await block(page, id),
    n0 = was.floors;
  await expect(info).toContainText('Ground floor uses');
  await expect(info.locator('.boxes label')).toHaveText(['Shops', 'Single store', 'Parking F1', 'Parking F2']);
  // its shop fronts are there from the start, so nobody has to turn them on one by one
  expect(await ticked(page)).toEqual([true, false, false]);
  let f = await facts(page, '#info dl');
  expect(n(f.Shops) + n(f.Homes)).toBe(n(f['Floor area']));
  await expect(info).not.toContainText('Ramp not drawn');
  await page.locator(F1).check();
  expect(await uses(page, id)).toEqual(['shops', 'parking', ...none(n0 - 2)]);
  const now = await block(page, id);
  expect(now.floors).toBe(n0); // it is still a building, a hair lower as parking has the height of a deck level
  expect(now.deck || now.lot).toBeFalsy();
  expect(was.H - now.H).toBeCloseTo(0.2, 2);
  await expect(info).toContainText('Ramp not drawn. Spaces are approximate.');
  await expect(page.locator(F1)).toBeFocused();
  // what is written adds up to the floor area, to the last sq ft
  f = await facts(page, '#info dl');
  expect(n(f.Shops) + n(f.Homes) + n(f.Parking)).toBe(n(f['Floor area']));
  expect(f.Offices).toBeUndefined();
  expect(f['Parking spaces']).toMatch(/^About \d+$/);
  await page.locator(F2).check();
  expect(await uses(page, id)).toEqual(['shops', 'parking', 'parking', ...none(n0 - 3)]);
  // the first floor of parking goes with the second one
  await page.locator(F1).uncheck();
  expect(await ticked(page)).toEqual([true, false, false]);
  await page.locator(F2).check();
  expect(await ticked(page)).toEqual([true, true, true]);
  // without shops the parking is on the ground, and with nothing ticked it is homes all through
  await page.locator(SHOPS).uncheck();
  expect(await uses(page, id)).toEqual(['parking', 'parking', ...none(n0 - 2)]);
  await page.locator(F1).uncheck();
  expect(await ticked(page)).toEqual([false, false, false]);
  f = await facts(page, '#info dl');
  expect(f.Homes).toBe(f['Floor area']);
  expect(await page.evaluate((i) => window.__merrick.skins(i).map((s) => s.replace(/ \d$/, '')), id)).toEqual(['front common']);
  // or offices, when that is its use
  await page.locator('#main').selectOption('offices');
  f = await facts(page, '#info dl');
  expect(f.Offices).toBe(f['Floor area']);
  expect(f.Homes).toBeUndefined();
  // it is kept, and Undo takes it back in as many steps as it took
  await reload(page);
  expect((await uses(page, id)).slice(1)).toEqual(none(n0 - 1));
  while (await button(page, 'Undo').isEnabled()) await button(page, 'Undo').click();
  expect(await block(page, id)).toEqual(was);
  expect(await uses(page, id)).toEqual(none(n0));
});

test('the style and the use of a building are picked apart, and neither changes the other', async ({ page }) => {
  const id = await pickT4(page),
    info = page.locator('#info'),
    main = page.locator('#main'),
    style = page.locator('#style'),
    skins = () => page.evaluate((i) => window.__merrick.skins(i).map((s) => s.replace(/ \d$/, '')).sort(), id),
    size = () => page.evaluate((i) => [window.__merrick.P[i].floors, window.__merrick.P[i].H, JSON.stringify(window.__merrick.P[i].layers.map((l) => l.polys))], id),
    was = await size(),
    homes = await facts(page, '#info dl');
  await expect(info.locator('label[for=main]')).toHaveText('Use');
  await expect(info.locator('label[for=style]')).toHaveText('Style');
  await expect(main.locator('option')).toHaveText(['Homes', 'Offices']);
  await expect(main).toHaveValue('homes');
  // every style keeps the homes and the shops, also the two that brought other uses along before
  const drawn = { townhouses: ['front townhouses', 'shops townhouses'], office: ['front office', 'shops office'], apartments: ['front apartments', 'shops apartments'], stucco: ['front stucco', 'shops stucco'], modern: ['front modern', 'shops modern'] };
  for (const [s, fronts] of Object.entries(drawn)) {
    await style.focus();
    await style.selectOption(s);
    await expect(style).toBeFocused();
    expect(await skins()).toEqual(fronts);
    await expect(main).toHaveValue('homes');
    expect(await facts(page, '#info dl')).toEqual(homes);
    expect(await ticked(page)).toEqual([true, false, false]);
  }
  // and the use keeps the style
  await main.focus();
  await main.selectOption('offices');
  await expect(main).toBeFocused();
  await expect(style).toHaveValue('modern');
  expect(await skins()).toEqual(drawn.modern);
  const offices = await facts(page, '#info dl');
  expect([offices.Shops, offices.Offices, offices.Homes]).toEqual([homes.Shops, homes.Homes, undefined]);
  expect(await size()).toEqual(was);
  await reload(page);
  await tapId(page, id);
  await expect(main).toHaveValue('offices');
  await expect(style).toHaveValue('modern');
  // one step each for Undo
  await button(page, 'Undo').click();
  await expect(main).toHaveValue('homes');
  await expect(style).toHaveValue('modern');
  await button(page, 'Undo').click();
  await expect(style).toHaveValue('stucco');
  // a floor with a use of its own makes it mixed, and a pick gives all of them the same
  await button(page, up).click();
  await page.locator('#use').selectOption('offices');
  await button(page, 'Done').click();
  await expect(main.locator('option:checked')).toHaveText('Mixed');
  await main.selectOption('homes');
  await expect(main.locator('option')).toHaveText(['Homes', 'Offices']);
  expect(await facts(page, '#info dl')).toEqual(homes);
});

test('a board from before keeps the uses that came with its styles, until one is picked', async ({ page }) => {
  const id = await pickT4(page),
    main = page.locator('#main'),
    skins = () => page.evaluate((i) => window.__merrick.skins(i).map((s) => s.replace(/ \d$/, '')).sort(), id);
  for (const [style, use, fronts] of [['office', 'offices', ['front office', 'shops office']], ['apartments', 'homes', ['front apartments']]]) {
    await page.locator('#style').selectOption(style);
    // the same change, the way it was saved then
    await page.evaluate((to) => localStorage.setItem('merrick-lab-one-board-3', localStorage.getItem('merrick-lab-one-board-3').replace(/\[\{.*\}\]/, JSON.stringify([to]))), { do: 'style', id, to: style });
    await reload(page);
    await tapId(page, id);
    await expect(main).toHaveValue(use);
    expect(await skins()).toEqual(fronts);
  }
  // from here on the two are apart: no shops come back with the style, and the homes stay
  await page.locator('#style').selectOption('stucco');
  expect(await skins()).toEqual(['front stucco']);
  await expect(main).toHaveValue('homes');
});

test('a floor of parking needs a floor over it', async ({ page }) => {
  await pickT4(page);
  await page.locator('#count').fill('4');
  await page.locator('#count').press('Enter');
  await expect(page.locator(F2)).toBeEnabled();
  await tab(page, 'Zones');
  await page.locator('#hold').uncheck();
  await page.locator('#count').fill('3');
  await page.locator('#count').press('Enter');
  await expect(page.locator(F1)).toBeEnabled();
  await expect(page.locator(F2)).toBeDisabled();
  await expect(page.locator('.boxes label').nth(3)).toHaveAttribute('title', 'This needs 4 floors.');
  await page.locator(SHOPS).uncheck();
  await expect(page.locator(F2)).toBeEnabled();
});

test('the buttons of a building stay in view while its card scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  await pickT4(page);
  const body = page.locator('#info > .body'),
    main = button(page, up),
    clear = page.locator('#info .foot #erase'),
    where = async () => [await main.boundingBox(), await clear.boundingBox()],
    card = await page.locator('#info').boundingBox(),
    before = await where();
  expect(await body.evaluate((b) => b.scrollHeight - b.clientHeight)).toBeGreaterThan(40);
  for (const b of before) expect(b.y + b.height).toBeLessThanOrEqual(card.y + card.height);
  await body.evaluate((b) => (b.scrollTop = b.scrollHeight));
  await expect(page.locator('#info')).toContainText('Walk to the station');
  expect(await where()).toEqual(before);
  // the shape on the lot is set up close now, and not on this card
  await expect(page.locator('#info')).not.toContainText('Lot coverage');
});

test('the checkboxes stand two by two and the buttons in one row, also on an iPad', async ({ page }) => {
  for (const [width, height] of [[1440, 900], [1024, 768], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await reload(page);
    await pickT4(page);
    for (const [list, rows] of [['#info .boxes label', 2], ['#info .foot .btn', 1]]) {
      const tops = await page.locator(list).evaluateAll((l) => l.map((x) => Math.round(x.getBoundingClientRect().top)));
      expect(new Set(tops).size, `${list} at ${width}`).toBe(rows);
    }
  }
});

test('the checkboxes and the lot coverage are up close too', async ({ page }) => {
  const id = await pickT4(page),
    info = page.locator('#info'),
    n0 = (await block(page, id)).floors;
  await button(page, up).click();
  expect(await ticked(page)).toEqual([true, false, false]);
  await page.locator(F1).check();
  expect(await uses(page, id)).toEqual(['shops', 'parking', ...none(n0 - 2)]);
  await expect(page.locator(F1)).toBeFocused();
  // the note on parking is with the explanation here
  await expect(info).not.toContainText('Ramp not drawn');
  await button(page, 'About ground floor uses').click();
  await expect(page.locator('#tip')).toContainText('Ramp not drawn. Spaces are approximate.');
  await page.mouse.move(700, 500);
  await expect(info).toContainText('Lot coverage');
  await expect(page.locator('#shapeLot')).toBeChecked();
  const size = () => page.evaluate((i) => window.__merrick.P[i].box !== undefined, id);
  await page.getByLabel('Straight box', { exact: true }).check();
  expect(await size()).toBe(true);
  expect(await uses(page, id)).toEqual(['shops', 'parking', ...none(n0 - 2)]);
  await page.getByLabel('Fill lot', { exact: true }).check();
  expect(await size()).toBe(false);
  await button(page, 'Done').click();
  expect(await ticked(page)).toEqual([true, true, false]);
});

test('a use is picked for one floor, for one and all above, or for all, and shows from outside', async ({ page }) => {
  const id = await pickT4(page),
    info = page.locator('#info'),
    skins = () => page.evaluate((i) => window.__merrick.skins(i).map((s) => s.replace(/ \d$/, '')).sort(), id),
    { floors, H } = await block(page, id),
    pick = (floor, scope) => page.locator(`.stack [data-floor="${floor}"]`).click().then(() => info.getByRole('button', { name: scope, exact: true }).click());
  expect(await skins()).toEqual(['front common', 'shops common']);
  await button(page, up).click();
  await expect(page.locator('#use')).toHaveValue('');
  await expect(page.locator('#use option:checked')).toHaveText('As the building, Homes');
  await pick(0, 'One by one');
  await expect(page.locator('#use option:checked')).toHaveText('As the building, Shops');
  await pick(0, 'All');
  await expect(page.locator('#use option:checked')).toHaveText('As the building');
  await expect(page.locator('#use option[value=parking]')).toBeDisabled(); // two floors at most
  await page.locator('#use').selectOption('homes');
  expect(await uses(page, id)).toEqual(Array(floors).fill('homes'));
  expect(await skins()).toEqual(['front common']); // no shops on the street
  await pick(1, 'Above');
  await page.locator('#use').selectOption('offices');
  await pick(1, 'One by one');
  await page.locator('#use').selectOption('parking');
  expect(await uses(page, id)).toEqual(['homes', 'parking', ...Array(floors - 2).fill('offices')]);
  expect((await block(page, id)).H).toBeCloseTo(H - 0.2, 2);
  expect(await skins()).toEqual(['deck', 'front common', 'inside']); // open, and dark inside
  // an open floor has no windows or balconies to pick
  await expect(page.locator('#face')).toBeDisabled();
  await expect(page.locator('#balconies')).toBeDisabled();
  await expect(page.locator('.stack [data-floor="1"]')).toHaveAccessibleName(/^Floor 2, Parking, [\d,]+ sq ft$/);
  expect(await ticked(page)).toEqual([false, true, false]);
  await pick(0, 'All');
  await expect(page.locator('#use option:checked')).toHaveText('Mixed');
  // a new floor is for what the one under it is for
  await info.getByRole('button', { name: '+ Floor' }).click();
  expect((await uses(page, id)).at(-1)).toBe('offices');
  // shops upstairs have shop windows and no doors
  await pick(floors, 'One by one');
  await page.locator('#use').selectOption('shops');
  expect(await skins()).toEqual(['deck', 'front common', 'inside', 'store common']);
  await page.locator('#use').selectOption('');
  expect((await uses(page, id)).at(-1)).toBeNull();
});

test('the Build tab adds up the floors by use, and counts homes only with a size', async ({ page }) => {
  const list = () => facts(page, '#uses'),
    size = page.locator('#homeSize'),
    park = async () => n((await page.locator('#park').innerText()).split('sq ft')[0].split('spaces,')[1]);
  await expect(size).toHaveValue('');
  // every building counts from the start
  const before = await list(),
    parkBefore = await park();
  expect(n(before.Shops) + n(before.Homes)).toBe(n(before['Floor area']));
  expect(before['Not set']).toBeUndefined();
  const id = await pickT4(page);
  await page.locator(F1).check();
  const card = await facts(page, '#info dl'),
    on = await list();
  expect(on.Parking).toBe(card.Parking);
  expect(on.Shops).toBe(before.Shops);
  expect(Math.abs(n(before.Homes) - n(on.Homes) - n(card.Parking))).toBeLessThanOrEqual(1);
  expect(n(on.Shops) + n(on.Homes) + n(on.Parking)).toBe(n(on['Floor area']));
  // its parking joins the parking of the decks and lots
  expect(Math.abs((await park()) - parkBefore - n(card.Parking))).toBeLessThanOrEqual(1);
  expect(on['Number of homes']).toBeUndefined();
  expect(card['Number of homes']).toBeUndefined();
  await size.fill('1000');
  await size.press('Enter');
  expect((await facts(page, '#info dl'))['Number of homes']).toBe(`About ${Math.floor(n(card.Homes) / 1000)}`);
  // whole homes in each building, so a little less than the area says
  const many = n((await list())['Number of homes']);
  expect(many).toBeLessThanOrEqual(n(on.Homes) / 1000);
  expect(many).toBeGreaterThan(n(on.Homes) / 1000 - 139);
  await reload(page);
  await expect(size).toHaveValue('1000');
  // a size that is none goes back, and an empty field takes the count away
  await size.fill('0');
  await size.press('Enter');
  await expect(size).toHaveValue('1000');
  await size.fill('');
  await size.press('Enter');
  expect((await list())['Number of homes']).toBeUndefined();
  expect((await uses(page, id))[0]).toBe('shops');
});

test('colors floors by use over any look, with a legend, and not in an export', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 700 });
  const save = async () => {
    const [d] = await Promise.all([page.waitForEvent('download'), button(page, 'Export view').click()]),
      dir = mkdtempSync(join(tmpdir(), 'merrick-'));
    await d.saveAs(join(dir, 'v.zip'));
    execFileSync('unzip', ['-qq', join(dir, 'v.zip'), '-d', dir]);
    return (name) => readFileSync(join(dir, `${name}.png`));
  };
  const id = await pickT4(page),
    skins = () => page.evaluate((i) => window.__merrick.skins(i).sort(), id),
    legend = page.locator('#legend'),
    toggle = page.locator('#show-uses');
  await page.locator(F1).check();
  await page.locator('#infoX').click();
  await tab(page, 'Display');
  await page.locator('[data-show=trees]').uncheck(); // the Render look has other trees
  await save(); // the first picture after a zoom can have a point or two of another shade
  const plain = await save();
  await toggle.check();
  await expect.poll(skins).toEqual(['inside', 'uhomes', 'uparking', 'ushops']);
  await expect(legend).toHaveText('ShopsHomesOfficesParking');
  await expect(page.locator('[data-look][aria-pressed=true]')).toHaveCount(0);
  const colored = await save();
  for (const name of ['render', 'lines', 'depth']) expect(colored(name).equals(plain(name)), name).toBe(true);
  await expect.poll(skins).toEqual(['inside', 'uhomes', 'uparking', 'ushops']); // and it is on again
  await page.locator('#render').check();
  await expect(legend).toBeVisible();
  // the open floor is as high and as wide in the Render look
  expect((await save())('depth').equals(plain('depth'))).toBe(true);
  await page.locator('#render').uncheck();
  // another look takes its place
  await page.locator('[data-look=zones]').click();
  await expect(toggle).not.toBeChecked();
  expect(await skins()).toEqual(['inside', 'zT4']);
  await expect(legend).toContainText('Edge of the transect');
});

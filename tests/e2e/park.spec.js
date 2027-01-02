import { block, blockAt, button, expect, flat, has, lotAt, more, PARK, ready, reload, spot, tap, tapId, test, tool, turnInto } from './helpers.js';

const AVE = [-90, 540]; // a building on Merrick Ave, on the plan's plain board
const cam = (page) => page.evaluate(() => window.__merrick.cam());
const fountain = (page, id) => page.evaluate((i) => window.__merrick.fountains.find((f) => f.id === i) ?? null, id);
const trees = (page, id) => page.evaluate((i) => window.__merrick.treesOn(i), id);
const tapAt = async (page, [x, y], h) => {
  const p = await spot(page, x, y, h);
  await page.mouse.click(p.x, p.y);
};

test('a park is designed on a screen of its own: with or without trees, and with a fountain that can be moved', async ({ page }) => {
  await page.locator('#look').click(); // from above, no building is in front of it
  const id = await lotAt(page, PARK),
    info = page.locator('#info'),
    before = await cam(page),
    was = await trees(page, id);
  expect(was).toBeGreaterThan(10);
  await tapAt(page, [300, -40], 26);
  await expect(info.locator('.ihead h2')).toHaveText('Main park');
  await button(page, 'Modify park design details').click();
  await expect(info.locator('.ihead h2')).toHaveText('Design the park');
  await expect(page.locator('#panel')).toBeHidden();
  await expect(page.locator('#blocks')).toBeHidden();
  // without trees, and with them again
  await has(page, 'Trees').uncheck();
  expect(await trees(page, id)).toBe(0);
  await expect(info).toContainText('TreesNone');
  await has(page, 'Trees').check();
  expect(await trees(page, id)).toBe(was);
  // it has the paths and the layout it is drawn with
  await expect(has(page, 'Paths')).toBeChecked();
  await expect(has(page, 'Paths')).toBeDisabled();
  await expect(button(page, 'Shuffle the layout')).toBeDisabled();
  await expect(info).toContainText('The paths are the ones from your Blender design.');
  // a fountain finds its own place, and goes to the one that is tapped
  expect(await fountain(page, id)).toBe(null);
  await has(page, 'Fountain').check();
  const first = await fountain(page, id);
  expect(first).toMatchObject({ s: 1 });
  expect(first.h).toBeGreaterThan(20); // up on the raised ground
  await expect(info).toContainText('35 ft across');
  await tapAt(page, [365, -40], 26);
  const [x, y] = (await fountain(page, id)).at;
  expect(Math.hypot(x - 365, y + 40)).toBeLessThan(3);
  expect(await trees(page, id)).toBeLessThan(was); // the ones that would hang over the water are gone
  // the stairs are no place for it
  await tapAt(page, [415, 40], 20);
  await expect(page.locator('#hint')).toContainText('The fountain does not fit there.');
  expect((await fountain(page, id)).at).toEqual([x, y]);
  // from inside the park it is right in front
  await button(page, 'Stand in the park').click();
  await expect(button(page, 'Go up')).toBeVisible();
  const eye = await cam(page);
  expect(eye.eye).toBeCloseTo(5.5, 1);
  expect(eye.pos[1]).toBeGreaterThan(25);
  const at = await spot(page, x, y, 30);
  expect(at.x).toBeGreaterThan(300);
  expect(at.x).toBeLessThan(900);
  expect(await page.evaluate(() => window.__merrick.life().drops)).toBeGreaterThan(100);
  await button(page, 'Go back up').click();
  await button(page, 'Done').click();
  await expect(page.locator('#panel')).toBeVisible();
  (await cam(page)).pos.forEach((v, i) => expect(v).toBeCloseTo(before.pos[i], 0));
  // it is kept, and Back to the plan takes it away
  await reload(page);
  expect((await fountain(page, id)).at).toEqual([x, y]);
  await more(page);
  await button(page, 'Back to the plan').click();
  expect(await fountain(page, id)).toBe(null);
  expect(await trees(page, id)).toBe(was);
});

test('the square west of the station has the fountain it is drawn with, and can do without', async ({ page }) => {
  await page.goto('/merrick-lab.html');
  await ready(page);
  const own = () => page.evaluate(() => window.__merrick.fountains.filter((f) => f.own).map((f) => f.id)),
    [id] = await own();
  await flat(page, 1);
  await tapAt(page, [-160, -262], 1);
  await button(page, 'Modify park design details').click();
  expect(await page.evaluate(() => window.__merrick.detail.id)).toBe(id);
  await expect(has(page, 'Fountain')).toBeChecked();
  await has(page, 'Fountain').uncheck();
  expect(await own()).toEqual([]);
  await button(page, 'Undo').click();
  expect(await own()).toEqual([id]);
  await page.keyboard.press('Escape');
  await expect(page.locator('#blocks')).toBeVisible();
});

test('a new park has everything in a place of its own, and a click puts it in others', async ({ page }) => {
  const lot = await lotAt(page, AVE),
    info = page.locator('#info'),
    plan = () => page.evaluate((i) => window.__merrick.plan(i), lot);
  await tap(page, AVE);
  await turnInto(page, 'Park');
  await button(page, 'Modify park design details').click();
  await expect(info.locator('.ihead h2')).toHaveText('Design the park');
  await expect(info.getByRole('checkbox')).toHaveCount(6);
  await expect(has(page, 'Bushes')).not.toBeChecked();
  for (const name of ['Trees', 'Paths', 'Benches']) await expect(has(page, name)).toBeChecked();
  const first = await plan();
  expect(first.paths.length).toBeGreaterThan(0);
  expect(first.benches.length).toBeGreaterThan(2);
  // the same things, in other places
  await button(page, 'Shuffle the layout').click();
  await expect(button(page, 'Shuffle the layout')).toBeFocused();
  const second = await plan();
  expect(second.paths).not.toEqual(first.paths);
  expect(second.benches).not.toEqual(first.benches);
  expect([!!second.fountain, !!second.gazebo]).toEqual([!!first.fountain, !!first.gazebo]);
  await button(page, 'Undo').click();
  expect(await plan()).toEqual(first);
  await button(page, 'Redo').click();
  expect(await plan()).toEqual(second);
  // one thing out leaves the paths where they are
  await has(page, 'Benches').uncheck();
  expect(await plan()).toMatchObject({ paths: second.paths, benches: [] });
  await expect(info.locator('dl')).not.toContainText('Benches');
  await has(page, 'Paths').uncheck();
  expect((await plan()).paths).toEqual([]);
  await has(page, 'Paths').check();
  await has(page, 'Benches').check();
  expect(await plan()).toEqual(second);
  await button(page, 'Done').click();
  await reload(page);
  expect(await plan()).toEqual(second);
});

test('a type has its own name and its own ground in the design, also on the street', async ({ page }) => {
  const lot = await lotAt(page, AVE),
    info = page.locator('#info');
  await tap(page, AVE);
  await turnInto(page, 'Plaza');
  await button(page, 'Modify park design details').click();
  await expect(info.locator('.ihead h2')).toHaveText('Design the plaza');
  await expect(has(page, 'Paving')).toBeChecked(); // a plaza is paved all over
  await expect(has(page, 'Gazebo')).not.toBeChecked();
  await expect(info).toContainText('TypePlaza');
  await button(page, 'Stand in the plaza').click();
  await expect(button(page, 'Go up')).toBeVisible();
  expect((await cam(page)).eye).toBeCloseTo(5.5, 1);
  // no lamp of the park is right in front of the eyes
  await expect.poll(() => page.evaluate(() => window.__merrick.lamps().filter((l) => l[3] === 1).length)).toBeGreaterThan(5);
  expect(await page.evaluate(() => Math.min(...window.__merrick.lamps().filter((l) => l[3] === 1).map((l) => Math.hypot(l[0] - window.__merrick.here[0], l[1] - window.__merrick.here[1]))))).toBeGreaterThan(10);
  // what is shuffled here shows here
  const from = await page.evaluate((i) => window.__merrick.plan(i).benches, lot);
  await button(page, 'Shuffle the layout').click();
  expect(await page.evaluate((i) => window.__merrick.plan(i).benches, lot)).not.toEqual(from);
  await button(page, 'Go back up').click();
  await button(page, 'Done').click();
  await turnInto(page, 'Trails');
  await button(page, 'Modify park design details').click();
  await expect(info.locator('.ihead h2')).toHaveText('Design the trails');
  await expect(button(page, 'Stand on the trails')).toBeVisible();
});

test('a park from before there were types keeps its look until something changes', async ({ page }) => {
  await page.goto('/merrick-lab.html');
  await ready(page);
  const at = [103, -653], // a park of the plan, south of Sunrise Hwy
    id = await lotAt(page, at),
    old = await page.evaluate((i) => window.__merrick.P[i], id),
    was = await trees(page, id);
  expect([old.kind, old.seed, old.paths, old.benches]).toEqual([undefined, undefined, undefined, undefined]);
  await flat(page, 3);
  await tapAt(page, at, 1);
  await button(page, 'Modify park design details').click();
  for (const name of ['Paths', 'Benches', 'Fountain', 'Gazebo']) await expect(has(page, name)).not.toBeChecked();
  expect(await trees(page, id)).toBe(was);
  // the first thing that is added brings the curved paths along
  await has(page, 'Paths').check();
  expect(await page.evaluate((i) => window.__merrick.P[i], id)).toMatchObject({ kind: 'park', paths: true });
  expect((await page.evaluate((i) => window.__merrick.plan(i), id)).paths[0][0].length).toBeGreaterThan(60); // many short sides
  await button(page, 'Undo').click();
  expect(await trees(page, id)).toBe(was);
});

test('the Park tool puts down grass, a path, trees or the full layout, also on a park that is there', async ({ page }) => {
  const id = await lotAt(page, AVE),
    park = () => page.evaluate((i) => { const { zone, trees = true, paths = false, benches = false, fountain = false, gazebo = false } = window.__merrick.P[i]; return [zone, trees, paths, benches, !!(fountain || gazebo)]; }, id),
    start = (name) => page.locator('#blocks').getByRole('button', { name, exact: true });
  await page.locator('#look').click();
  for (const [name, has] of [['Grass', [false, false, false, false]], ['Path', [false, true, false, false]], ['Trees', [true, false, false, false]], ['Full layout', [true, true, true, true]]]) {
    await tool(page, 'Park').click();
    await start(name).click();
    await expect(start(name)).toHaveAttribute('aria-pressed', 'true');
    const p = await spot(page, ...AVE);
    await page.mouse.move(p.x, p.y);
    await expect(page.locator('#tag')).toContainText('A park');
    await page.mouse.click(p.x, p.y);
    await expect(page.locator('#type')).toHaveValue('park');
    expect(await park(), name).toEqual(['park', ...has]);
    const n = await trees(page, id);
    if (has[0]) expect(n, name).toBeGreaterThan(0);
    else expect(n, name).toBe(0);
    expect((await page.evaluate((i) => window.__merrick.plan(i).paths.length, id)) > 0, name).toBe(has[1]);
  }
  // the same again changes nothing, and the one that is picked stays picked
  await tool(page, 'Park').click();
  await expect(start('Full layout')).toHaveAttribute('aria-pressed', 'true');
  await tapAt(page, AVE);
  await expect(page.locator('#hint')).toContainText('This is a park already.');
  for (const name of ['Trees', 'Path', 'Grass']) {
    await button(page, 'Undo').click();
    expect((await park())[1], name).toBe(name === 'Trees');
  }
});

test('a park goes from winding paths to right angles and back, with the shuffle in both, and the next one is like it', async ({ page }) => {
  const id = await lotAt(page, AVE),
    info = page.locator('#info'),
    plan = (i = id) => page.evaluate((k) => window.__merrick.plan(k), i),
    way = (name) => info.getByRole('group', { name: 'Arrangement' }).getByRole('button', { name, exact: true }),
    // how many different ways the sides of its paths run that are longer than 2 ft
    ways = ({ paths }) => new Set(paths.flat().flatMap((r) => r.map((p, i) => [p, r[(i + 1) % r.length]])).filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 4.5).map(([a, b]) => Math.round(((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI + 360) % 90) % 90)).size;
  await tap(page, AVE);
  await turnInto(page, 'Park');
  await button(page, 'Modify park design details').click();
  await expect(way('Organic')).toHaveAttribute('aria-pressed', 'true');
  const first = await plan();
  await way('Right angles').click();
  await expect(way('Right angles')).toHaveAttribute('aria-pressed', 'true');
  await expect(way('Right angles')).toBeFocused();
  const straight = await plan();
  expect(ways(straight)).toBeLessThan(4);
  expect([!!straight.fountain, !!straight.gazebo]).toEqual([!!first.fountain, !!first.gazebo]);
  expect(await trees(page, id)).toBeGreaterThan(0);
  await button(page, 'Shuffle the layout').click();
  const second = await plan();
  expect(second.paths).not.toEqual(straight.paths);
  expect(ways(second)).toBeLessThan(4);
  await button(page, 'Undo').click();
  await way('Organic').click();
  expect(await plan()).toEqual(first);
  await way('Right angles').click();
  await button(page, 'Done').click();
  await reload(page);
  expect(await plan()).toEqual(straight);
  // the two parks of the Blender design keep their layout
  await tapId(page, await lotAt(page, PARK));
  await button(page, 'Modify park design details').click();
  for (const name of ['Organic', 'Right angles']) await expect(way(name)).toBeDisabled();
});

test('the next new park is laid out like the last one that was switched', async ({ page }) => {
  const [id, next] = [await lotAt(page, AVE), await lotAt(page, [60, 600])];
  await tap(page, AVE);
  await turnInto(page, 'Park');
  await button(page, 'Modify park design details').click();
  await button(page, 'Right angles').click();
  await button(page, 'Done').click();
  await tool(page, 'Park').click();
  await button(page, 'Path').click();
  await page.locator('#look').click();
  await tapAt(page, [60, 600]);
  await expect(tool(page, 'Select')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate((i) => window.__merrick.P[i], next)).toMatchObject({ zone: 'park', square: true, trees: false, paths: true });
  expect(next).not.toBe(id);
});

test('a building can be shaped from the street, where every change shows', async ({ page }) => {
  const id = await blockAt(page, AVE),
    info = page.locator('#info'),
    top = (n) => page.evaluate(([i, k]) => window.__merrick.P[i].layers.length === k && window.__merrick.skins(i).some((s) => s.startsWith('face')), [id, n]),
    before = await cam(page);
  await tapId(page, id);
  await button(page, 'Modify building design details').click();
  const close = await cam(page);
  await button(page, 'See it from the street').click();
  await expect(info.locator('.ihead h2')).toHaveText('Shape the floors'); // the panel stays
  expect((await cam(page)).eye).toBeCloseTo(5.5, 1);
  await expect(page.locator('#walls button:visible')).toHaveCount(0);
  await expect(page.locator('#dims .dim')).toHaveCount(0);
  const from = (await cam(page)).pos;
  // in real materials, and with the new floor right away
  expect(await top(6)).toBe(true);
  await info.getByRole('button', { name: '+ Floor' }).click();
  expect(await top(7)).toBe(true);
  await page.locator('#balconies').selectOption('2');
  expect(await page.evaluate((i) => window.__merrick.P[i].layers.filter((l) => l.balcony === 2).length, id)).toBeGreaterThan(0);
  expect((await cam(page)).pos).toEqual(from);
  // up again it is still being shaped, with its handles
  await button(page, 'Go back up').click();
  await expect(info.locator('.ihead h2')).toHaveText('Shape the floors');
  (await cam(page)).pos.forEach((v, i) => expect(v).toBeCloseTo(close.pos[i], 0));
  await expect(page.locator('#walls button:visible').first()).toBeVisible();
  // the Street button on the left does the same. Done leaves the shaping and stays on the street
  await page.locator('#street').click();
  await expect(button(page, 'Go up')).toBeVisible();
  await button(page, 'Done').click();
  await expect(info.locator('.ihead h2')).not.toHaveText('Shape the floors');
  expect((await cam(page)).eye).toBeCloseTo(5.5, 1);
  // the shaping also starts from here, without going anywhere
  const here = (await cam(page)).pos;
  await button(page, 'Modify building design details').click();
  expect((await cam(page)).pos).toEqual(here);
  await button(page, 'Done').click();
  await button(page, 'Go up').click();
  (await cam(page)).pos.forEach((v, i) => expect(v).toBeCloseTo(before.pos[i], 0));
  await expect(page.locator('#blocks')).toBeVisible();
});

test('a park is erased with the Erase tool or on its card, and the main park asks first', async ({ page }) => {
  await page.locator('#all').click();
  const parks = () => page.evaluate(() => window.__merrick.P.filter((c) => c.cell && c.into === undefined && c.zone === 'park').map((c) => c.id)),
    main = await lotAt(page, PARK),
    strip = await lotAt(page, 'Park along Sunrise'),
    square = await lotAt(page, [-130, -225]); // drawn in the Blender design, with paths of its own
  await tool(page, 'Erase').click();
  await tapId(page, strip);
  expect(await parks()).not.toContain(strip);
  expect((await block(page, strip)).zone).toBe('public');
  expect(await trees(page, strip)).toBe(0);
  await button(page, 'Undo').click();
  expect(await parks()).toContain(strip);
  // the main park is not gone by one tap
  await tapId(page, main);
  await expect(page.locator('#info')).toContainText('Clear the main park?');
  expect(await parks()).toContain(main);
  await button(page, 'Keep it').click();
  await tool(page, 'Select').click();
  await tapId(page, square);
  await page.locator('#clearPark').click();
  expect(await parks()).not.toContain(square);
  expect(await trees(page, square)).toBe(0);
  await reload(page);
  expect(await parks()).not.toContain(square);
  // and with the Delete key on a park that is picked
  await page.locator('#all').click();
  await tapId(page, strip);
  await page.keyboard.press('Delete');
  expect(await parks()).not.toContain(strip);
});

import { BIG, block, blockAt, button, covers, DECK, drag, expect, HOUSE, is, lotAt, masses, PARK, places, ready, reload, roof, SINGLE, spot, tab, tap, tapId, test, tool } from './helpers.js';

const layer = (page, name) => page.locator('#blocks').getByRole('button', { name, exact: true }).click(),
  AVE = [60, -60]; // a T5 block on the east side of Merrick Ave
/** The way a handle points on the screen, in radians. */
const way = async (handle) => parseFloat((await handle.evaluate((e) => e.firstElementChild.style.transform)).match(/rotate\((.*)rad/)[1]);
/** Pulls a handle on a lot line or a wall by some px along the way it points. */
const pull = async (page, handle, px) => {
  const b = await handle.boundingBox(),
    a = await way(handle),
    [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  await drag(page, { x, y }, { x: x + Math.cos(a) * px, y: y + Math.sin(a) * px });
};

test('the switch in the bar says whether buildings or lots are worked on, and the same place stays picked', async ({ page }) => {
  const id = await tap(page, HOUSE),
    lot = await lotAt(page, HOUSE),
    n = await masses(page),
    sel = () => page.evaluate(() => window.__merrick.sel);
  await expect(button(page, 'Buildings')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#info .ihead h2')).toHaveText('Building, T3');
  await layer(page, 'Lots');
  expect(await sel()).toBe(lot);
  await expect(page.locator('#info .ihead h2')).toHaveText('Lot, T3');
  await expect(page.locator('#info')).toContainText('On itBuilding, 3 floors');
  await expect(tool(page, 'Erase')).toBeDisabled();
  await expect(button(page, 'Pull the roof up or down')).toBeHidden();
  // a cut goes through the lot, and its plain block is cut with it
  await page.locator('#look').click();
  await tool(page, 'Cut').click();
  const p = await roof(page, id);
  await page.mouse.move(p.x, p.y);
  await expect(page.locator('#tag')).toContainText('Cut the lot');
  await page.mouse.click(p.x, p.y);
  await expect.poll(() => masses(page)).toBe(n + 1);
  await button(page, 'Undo').click();
  await layer(page, 'Buildings');
  await page.mouse.move(p.x, p.y + 1);
  await expect(page.locator('#tag')).toContainText('Cut the building');
  // there is nothing to cut on an open lot, and it says where to go
  const q = await spot(page, ...SINGLE);
  await page.mouse.click(q.x, q.y);
  await expect(page.locator('#hint')).toContainText('No building here. Pick Lots in the bar to cut the lot.');
  await page.keyboard.press('Escape');
  await tapId(page, id);
  await button(page, 'Edit the lot').click();
  await expect(button(page, 'Lots')).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Work on the building').click();
  await is(page, 'Building', 3);
});

test('a cut can be turned 90 degrees, with the button, the R key and on the card', async ({ page }) => {
  const id = await blockAt(page, HOUSE),
    n = await masses(page),
    sizes = async () => (await page.locator('#tag').innerText()).split('\n').slice(1),
    dims = (ids) => page.evaluate((l) => l.map((i) => { const r = window.__merrick.P[i].layers[0].polys[0][0]; return [0, 1].map((k) => Math.round(Math.max(...r.map((q) => q[k])) - Math.min(...r.map((q) => q[k])))); }), ids),
    made = async () => page.evaluate(([i, k]) => window.__merrick.P.filter((b) => !b.cell && b.into === undefined && (b.id === i || b.id >= k)).map((b) => b.id), [id, await page.evaluate(() => window.__merrick.P.length - 1)]);
  await page.locator('#look').click();
  const p = await roof(page, id);
  await tool(page, 'Cut').click();
  await page.mouse.move(p.x, p.y);
  const one = await sizes();
  await page.keyboard.press('r');
  await expect(button(page, 'Turn 90°')).toHaveAttribute('aria-pressed', 'true');
  const two = await sizes();
  expect(two).not.toEqual(one);
  await page.mouse.click(p.x, p.y);
  await expect.poll(() => masses(page)).toBe(n + 1);
  const turned = await dims(await made());
  await button(page, 'Undo').click();
  await button(page, 'Turn 90°').click();
  await page.mouse.move(p.x + 1, p.y);
  await page.mouse.click(p.x, p.y);
  await expect.poll(() => masses(page)).toBe(n + 1);
  const straight = await dims(await made());
  // the parts share one side one way, and the other side the other way
  expect(Math.abs(turned[0][0] - turned[1][0]) < 3).not.toBe(Math.abs(straight[0][0] - straight[1][0]) < 3);
  await button(page, 'Undo').click();
  await page.keyboard.press('Escape');
  await tapId(page, id);
  await page.locator('#info').getByRole('button', { name: 'Cut the other way' }).click();
  await expect.poll(() => masses(page)).toBe(n + 1);
});

test('merging goes on with taps, shows what it gives, and says why two can not be merged', async ({ page }) => {
  const n = await masses(page),
    row = await page.evaluate(() => {
      const { P } = window.__merrick, box = (m) => [0, 1].flatMap((k) => { const v = m.layers[0].polys[0][0].map((p) => p[k]); return [Math.min(...v), Math.max(...v)]; }),
        all = P.filter((m) => !m.cell && m.into === undefined && !m.deck && box(m)[0] > 0 && box(m)[1] < 180 && box(m)[2] > 130 && box(m)[3] < 760).map((m) => ({ id: m.id, b: box(m) })).sort((a, b) => a.b[2] - b.b[2]);
      return all.slice(2, 5).map((m) => m.id);
    });
  await page.locator('#look').click();
  await tool(page, 'Merge').click();
  const pts = [];
  for (const i of row) pts.push(await roof(page, i));
  await page.mouse.click(pts[0].x, pts[0].y);
  await expect(page.locator('#hint')).toContainText('outlined in violet');
  await page.mouse.click(pts[1].x, pts[1].y);
  await expect.poll(() => masses(page)).toBe(n - 1);
  // the next tap adds one more, without starting over
  await page.mouse.click(pts[2].x, pts[2].y);
  await expect.poll(() => masses(page)).toBe(n - 2);
  await expect(page.locator('#info .ihead h2')).toHaveText('Building on 3 lots');
  await button(page, 'Undo').click();
  await button(page, 'Undo').click();
  // a drag shows what they become before it is let go
  await drag(page, pts[0], pts[1], 8);
  await expect(page.locator('#tag')).toContainText('2 buildings become one');
  // and over something it can't take in, it says why
  const deck = await roof(page, await blockAt(page, DECK));
  await page.mouse.move(deck.x, deck.y, { steps: 3 });
  await expect(page.locator('#tag')).toContainText("Can't merge these");
  await page.mouse.move(pts[1].x, pts[1].y, { steps: 3 });
  await page.mouse.up();
  await expect.poll(() => masses(page)).toBe(n - 1);
});

test('the whole school is on its lot, which can be edited: its lines move, and so can its zone', async ({ page }) => {
  await page.goto('/merrick-lab.html');
  await ready(page);
  const school = await page.evaluate(() => window.__merrick.P.find((b) => b.cell && b.into === undefined && b.name === 'School' && b.zone === 'public').id),
    size = () => page.evaluate((i) => { const r = window.__merrick.P[i].foot[0][0]; return Math.abs(r.reduce((a, [x, y], k) => { const [u, v] = r[(k + 1) % r.length]; return a + x * v - u * y; }, 0)) / 2; }, school);
  await page.locator('#look').click();
  for (let i = 0; i < 2; i++) await page.locator('#zout').click(); // clear of the bar with the tools
  await layer(page, 'Lots');
  const p = await spot(page, 200, 980);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#info .ihead h2')).toHaveText('School');
  const was = await size(),
    lines = page.locator('#walls button:visible');
  await expect(lines.first()).toBeVisible();
  // there are streets around the yard, other than on its north side: the longer line there goes up, onto the lot behind it
  const handles = await lines.all();
  let line = handles[0];
  for (const h of handles) if ((await h.boundingBox()).x > (await line.boundingBox()).x) line = h;
  await pull(page, line, 14);
  await expect(page.locator('#tag')).toContainText('Lot');
  await expect(page.locator('#tag')).toContainText('+');
  await page.mouse.up();
  await expect.poll(size).toBeGreaterThan(was + 500);
  await expect(page.locator('#info .ihead h2')).toHaveText('School'); // it stays picked
  await button(page, 'Undo').click();
  expect(await size()).toBeCloseTo(was, 0);
  await expect(page.locator('#zone')).toHaveValue('public');
  await page.locator('#zone').selectOption('T4');
  await expect(page.locator('#info .ihead h2')).toHaveText('Lot, T4');
  await expect(button(page, 'Add a building')).toBeVisible();
});

test('shapes a building floor by floor inside its envelope', async ({ page }) => {
  const id = await blockAt(page, AVE),
    info = page.locator('#info'),
    floors = () => page.locator('.stack [role=option]').allInnerTexts().then((l) => l.map((t) => +t.split('\n').pop().replace(/[^\d]/g, ''))),
    before = await page.evaluate(() => window.__merrick.cam()),
    was = await places(page);
  await tapId(page, id);
  await button(page, 'Shape the floors').click();
  await expect(info.locator('.ihead h2')).toHaveText('Shape the floors');
  await expect(page.locator('#panel')).toBeHidden();
  await expect(page.locator('#blocks')).toBeHidden();
  await expect(page.locator('#dims')).toContainText('Envelope: 8 floors, 95 ft');
  await expect(page.locator('.stack .ghost')).toHaveCount(2); // two more floors would fit
  await expect(info).toContainText('The zone allows6 to 8 floors, 95 ft');
  await expect(info).toContainText('Envelope used75%');
  // floors 5 and 6 are picked at the start. In steps them back
  await expect(page.locator('.stack [aria-selected=true]')).toHaveCount(2);
  const full = await floors(),
    walls = page.locator('#walls button:visible');
  const angle = await way(walls.first()),
    same = async () => { for (const h of await walls.all()) if (Math.abs((await way(h)) - angle) < 0.02) return h; };
  await pull(page, walls.first(), -50);
  await expect(page.locator('#tag')).toContainText(/Floors 5 to 6\n.*\n[\d,]+ sq ft \(−[\d,]+\)/);
  await page.mouse.up();
  const stepped = await floors(); // the top floor comes first
  expect(stepped[0]).toBeLessThan(full[0] - 100);
  expect(stepped.slice(2)).toEqual(full.slice(2));
  expect((await block(page, id)).floors).toBe(6);
  // out again stops at the envelope
  await pull(page, await same(), 400);
  await page.mouse.up();
  for (const [i, v] of (await floors()).entries()) expect(Math.abs(v - full[i])).toBeLessThan(60);
  await button(page, 'Undo').click();
  expect(await floors()).toEqual(stepped);
  // windows and balconies of their own, on the picked floors only
  await page.locator('.stack [data-floor="0"]').click();
  await info.getByRole('button', { name: 'This one' }).click();
  await page.locator('#face').selectOption('office');
  await page.locator('.stack [data-floor="2"]').click();
  await page.locator('#balconies').selectOption('2');
  expect(await page.evaluate((i) => window.__merrick.P[i].layers.map((l) => [l.face ?? null, l.balcony ?? null]), id)).toEqual([['office', null], [null, null], [null, 2], [null, null], [null, null], [null, null]]);
  // a floor more, within the envelope
  await info.getByRole('button', { name: '+ Floor' }).click();
  await expect(page.locator('.stack [role=option]')).toHaveCount(7);
  await button(page, 'Done').click();
  await expect(page.locator('#panel')).toBeVisible();
  await expect(info).toContainText('Floor area');
  (await page.evaluate(() => window.__merrick.cam())).pos.forEach((v, i) => expect(v).toBeCloseTo(before.pos[i], 0));
  // it is still there after a reload, and undo takes all of it back
  const now = await places(page);
  await reload(page);
  expect(await places(page)).toEqual(now);
  while (await button(page, 'Undo').isEnabled()) await button(page, 'Undo').click();
  expect(await places(page)).toEqual(was);
});

test('Escape leaves the shaping, and a part of a wall can be moved alone', async ({ page }) => {
  const id = await blockAt(page, AVE);
  await tapId(page, id);
  await button(page, 'Shape the floors').click();
  await page.locator('#info').getByRole('button', { name: 'All', exact: true }).click();
  await page.locator('#info').getByRole('button', { name: 'Middle' }).click();
  const sides = () => page.evaluate((i) => window.__merrick.P[i].layers[3].polys[0][0].length, id),
    n = await sides();
  await pull(page, page.locator('#walls button:visible').first(), -40);
  await page.mouse.up();
  expect(await sides()).toBe(n + 4); // a recess
  await page.keyboard.press('Escape');
  await expect(page.locator('#blocks')).toBeVisible();
  expect(await page.evaluate(() => window.__merrick.detail)).toBe(null);
});

test('explanations show on hover, with the keyboard and with a tap, and not in the panel itself', async ({ page }) => {
  const tip = page.locator('#tip');
  await expect(page.locator('#panel')).not.toContainText('Puts a plain block on every lot');
  await button(page, 'Fill from rules').hover({ force: true });
  await expect(tip).toContainText('Puts a plain block on every lot');
  await page.mouse.move(400, 500);
  await expect(tip).toBeHidden();
  await tool(page, 'Merge').hover();
  await expect(tip).toContainText('Tap two buildings side by side');
  await layer(page, 'Lots');
  await tool(page, 'Merge').hover();
  await expect(tip).toContainText('Tap two lots side by side');
  await page.mouse.move(400, 500);
  // a tap on the ? opens it, and does not flip the switch beside it
  const q = button(page, 'About Main park');
  await q.click();
  await expect(tip).toContainText('Off clears it');
  await expect(page.getByLabel('Main park', { exact: true })).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(tip).toBeHidden();
});

test('the town holds still where less motion is asked for, and can be switched off', async ({ page }) => {
  const life = () => page.evaluate(() => window.__merrick.life());
  const a = await life();
  expect(a.cars).toBeGreaterThan(80);
  expect(a.people).toBeGreaterThan(200);
  expect(a.parked).toBeGreaterThan(100);
  expect(a.shown).toBe(true);
  await page.waitForTimeout(500);
  expect((await life()).time).toBe(a.time);
  await tab(page, 'Display');
  await page.locator('[data-show=life]').uncheck();
  await expect.poll(async () => (await life()).shown).toBe(false);
  // parking that is taken off the board takes its cars along
  await page.locator('[data-show=life]').check();
  await tab(page, 'Build');
  await button(page, 'Clear board').click();
  await expect.poll(async () => (await life()).parked).toBe(0);
  expect(PARK.length + BIG.length).toBe(4);
  expect(await covers(page, await lotAt(page, HOUSE))).toBeGreaterThan(400);
});

test.describe('with motion', () => {
  test.use({ reducedMotion: 'no-preference' });
  test('cars drive, people come out when one zooms in, and the sound can be switched on', async ({ page }) => {
    const life = () => page.evaluate(() => window.__merrick.life()),
      a = await life();
    await expect.poll(async () => (await life()).time, { timeout: 40_000 }).toBeGreaterThan(a.time + 0.4);
    const b = await life();
    expect(b.first).not.toEqual(a.first);
    expect(b.close).toBe(false);
    for (let i = 0; i < 5; i++) await page.locator('#zin').click();
    await expect.poll(async () => (await life()).close).toBe(true);
    await tab(page, 'Display');
    await page.locator('[data-show=sound]').check();
    await page.waitForTimeout(400);
    await page.locator('[data-show=sound]').uncheck();
    // a block that is put down comes up from the ground, and stands at its height
    await tapId(page, await blockAt(page, AVE));
    await page.locator('#more').click();
    await is(page, 'Building', 7);
  });
});

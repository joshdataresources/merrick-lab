// What is around parking, picked on the card, the opening where cars drive in, and the lines of the spaces.
import { block, button, DECK, drag, expect, HOUSE, look, places, pull, reload, roof, spot, tab, tap, tapId, test, turnInto, way } from './helpers.js';

const trim = (page, id) => page.evaluate((i) => window.__merrick.trim(i), id);
const LEAVES = [0, 1, 2].map((i) => `deckleaf${i}`),
  HAS = {
    brick: ['deck', 'deckbrick', 'deckrail', 'deckstone', 'inside', 'paint-white'],
    fins: ['deck', 'deckbase', 'deckfin', 'deckfin-b', 'inside', 'paint-white'],
    plants: ['deck', 'deckbase', ...LEAVES, 'deckplanter', 'deckrail', 'inside', 'paint-white'],
    panels: ['deck', 'deckbase', 'deckpanel', 'deckpanel-b', 'deckrail', 'inside', 'paint-white'],
  };

test('each deck has a menu with its facades on its card, and starts with brick', async ({ page }) => {
  const id = await tap(page, DECK),
    menu = page.locator('#info').getByRole('combobox', { name: 'Facade' }),
    was = await block(page, id),
    facts = await page.locator('#info dl').innerText();
  await expect(menu).toHaveValue('brick');
  await expect(menu.locator('option')).toHaveText(['Brick', 'Slats', 'Wood fins', 'Plants', 'Metal panels', 'Match neighbors']);
  expect(await trim(page, id)).toEqual(HAS.brick);
  const others = await page.evaluate((i) => window.__merrick.P.filter((b) => b.deck && b.into === undefined && b.id !== i).map((b) => b.id), id);
  for (const to of ['fins', 'plants', 'panels']) {
    await menu.focus();
    await menu.selectOption(to);
    await expect(menu).toHaveValue(to);
    await expect(menu).toBeFocused(); // so the arrow keys go on to the next one
    expect(await trim(page, id), to).toEqual(HAS[to]);
    // no height, footprint, level or space goes with it, and the other decks keep theirs
    expect(await block(page, id)).toEqual(was);
    expect(await page.locator('#info dl').innerText()).toBe(facts);
    for (const i of others) expect(await trim(page, i)).toEqual(HAS.brick);
  }
  await button(page, 'Undo').click();
  await expect(menu).toHaveValue('plants');
  await reload(page);
  expect(await tap(page, DECK)).toBe(id);
  await expect(menu).toHaveValue('plants');
  // a paved lot has only its lines
  await page.locator('#count').fill('0');
  await page.locator('#count').press('Enter');
  await expect(menu).toHaveCount(0);
  expect(await trim(page, id)).toEqual(['paint-white']);
});

test('plain massing shows no facade and no lines, and says so on the card', async ({ page }) => {
  const id = await tap(page, DECK),
    note = page.locator('#info .note', { hasText: 'facade' });
  await expect(note).toHaveCount(0);
  for (const name of ['White mass', 'Zone color']) {
    await look(page, name);
    expect(await trim(page, id), name).toEqual([]);
    await expect(note).toHaveText('White mass and the colors of zones and floor uses show no facade.');
    await look(page, 'Materials');
  }
  expect(await trim(page, id)).toEqual(HAS.brick);
});

test('the Render look and the night show the same facades', async ({ page }) => {
  test.slow();
  const id = await tap(page, DECK),
    menu = page.locator('#facade');
  await tab(page, 'Display');
  await page.locator('#render').check();
  for (const to of ['brick', 'fins', 'plants', 'panels']) {
    if (to !== 'brick') await menu.selectOption(to);
    expect(await trim(page, id), to).toEqual([...HAS[to].map((n) => (n === 'deck' ? 'concrete' : n)), 'deckfloor', 'decktop'].sort());
    await expect.poll(() => page.evaluate(() => window.__merrick.still())).toBeGreaterThan(0.01); // it draws without an error
  }
  await page.locator('#render').uncheck();
  await page.locator('[data-pick="night"]').click();
  await expect.poll(() => trim(page, id)).toEqual(HAS.panels);
});

/** Taps a T4 building that has nothing in front of its roof and gives it parking, with or without shops under it. */
async function parkIn(page, shops) {
  const ids = await page.evaluate(() => window.__merrick.P.filter((b) => !b.cell && b.into === undefined && !b.deck && !b.lot && !b.up && b.zone === 'T4' && b.floors >= 4).map((b) => b.id));
  for (const id of ids) {
    const p = await roof(page, id);
    if (!(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', p))) continue;
    await tapId(page, id);
    if ((await page.evaluate(() => window.__merrick.sel)) !== id) continue;
    await page.locator('#useShops').setChecked(shops);
    await page.locator('#usePark1').check();
    if (shops || (await gate(page, id))) return id;
  }
  throw new Error('no building to tap');
}
const gate = (page, id) => page.evaluate((i) => window.__merrick.gate(i), id);
const mid = ({ line: [p, q] }) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
const FANS = /^Only about \d+% of each parking level is open to the air\. A real one would need fans\.$/;
const FRONTS = ['Match building', 'Slats', 'Metal panels', 'Plants', 'Brick', 'Wood fins'];
/** What is around the parking of a building, without the numbers of its colors and without the rim of its roof, which has the walls of its floors. */
const plain = (has) => [...new Set(has.map((s) => s.replace(/ \d$/, '')))].filter((s) => !s.startsWith('front '));

test('parking in a building goes on with its walls until another style is picked, with slats to choose from', async ({ page }) => {
  const id = await parkIn(page, true),
    info = page.locator('#info'),
    menu = info.getByRole('combobox', { name: 'Parking style' }),
    slats = info.getByRole('combobox', { name: 'Slats' }),
    was = await block(page, id),
    facts = (await info.locator('dl').innerText()).replace(/Cars drive in from\n.*\n/, '');
  await expect(menu).toHaveValue('match');
  await expect(menu.locator('option')).toHaveText(FRONTS);
  await expect(slats).toHaveValue('horizontal');
  await expect(slats.locator('option')).toHaveText(['Horizontal', 'Vertical', 'Angled']);
  // wide openings let in enough air
  await expect(info.locator('.note', { hasText: 'fans' })).toHaveCount(0);
  // cars drive in through a piece of the shops, until that is turned off
  const open = page.getByRole('checkbox', { name: 'Car opening' });
  await expect(open).toBeChecked();
  expect(await gate(page, id)).not.toBe(null);
  await expect(info.locator('dl')).toContainText('Cars drive in');
  await open.uncheck();
  expect(await gate(page, id)).toBe(null);
  await expect(info.locator('dl')).not.toContainText('Cars drive in');
  for (const style of ['townhouses', 'office', 'apartments', 'common']) {
    await page.locator('#style').selectOption(style);
    expect(plain(await trim(page, id)), style).toEqual(['deckslat', 'deckstone', `park ${style}`]);
  }
  for (const to of ['vertical', 'angled']) {
    await slats.focus();
    await slats.selectOption(to);
    await expect(slats).toHaveValue(to);
    await expect(slats).toBeFocused();
    expect(await block(page, id)).toEqual(was);
    expect(await info.locator('dl').innerText()).toBe(facts);
  }
  for (const to of ['panels', 'plants', 'brick', 'fins']) {
    await menu.selectOption(to);
    expect((await trim(page, id)).some((s) => s.startsWith('park ')), to).toBe(false);
    await expect(slats).toHaveCount(0);
    expect(await block(page, id)).toEqual(was);
    expect(await info.locator('dl').innerText()).toBe(facts);
  }
  await menu.selectOption('match');
  await expect(slats).toHaveValue('angled');
  await button(page, 'Undo').click();
  await expect(menu).toHaveValue('fins');
  // and it goes with the parking
  await page.locator('#usePark1').uncheck();
  await expect(menu).toHaveCount(0);
});

test('two parking floors each have a style, and one menu gives all of them the same', async ({ page }) => {
  const id = await parkIn(page, false),
    info = page.locator('#info'),
    [all, one, two] = ['All floors', 'Parking F1', 'Parking F2'].map((name) => info.getByRole('combobox', { name }));
  await expect(all).toHaveCount(0);
  await page.locator('#usePark2').check();
  for (const m of [all, one, two]) await expect(m).toHaveValue('match');
  const was = await block(page, id);
  await two.focus();
  await two.selectOption('fins');
  await expect(one).toHaveValue('match');
  await expect(two).toBeFocused();
  await expect(all.locator('option:checked')).toHaveText('Mixed');
  const has = await trim(page, id);
  for (const name of ['deckslat', 'deckfin']) expect(has).toContain(name);
  expect(await block(page, id)).toEqual(was);
  await reload(page);
  await tapId(page, id);
  await expect(one).toHaveValue('match');
  await expect(two).toHaveValue('fins');
  await all.selectOption('plants');
  for (const m of [all, one, two]) await expect(m).toHaveValue('plants');
  await expect(all.locator('option')).toHaveText(FRONTS);
  expect((await trim(page, id)).some((s) => /slat|fin/.test(s))).toBe(false);
  // both in one step
  await button(page, 'Undo').click();
  await expect(one).toHaveValue('match');
  await expect(two).toHaveValue('fins');
  // F1 keeps its own when F2 goes
  await one.selectOption('brick');
  await page.locator('#usePark2').uncheck();
  await expect(info.getByRole('combobox', { name: 'Parking style' })).toHaveValue('brick');
});

test('a board from before there were slats looks the same until a style is picked there', async ({ page }) => {
  const id = await parkIn(page, true);
  // the same changes, the way they were saved then
  await page.evaluate(() => {
    const key = 'merrick-lab-one-board-3',
      saved = JSON.parse(localStorage.getItem(key));
    for (const o of saved.changes) {
      delete o.slats;
      delete o.drive;
    }
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await reload(page);
  await tapId(page, id);
  const menu = page.locator('#front');
  await expect(menu.locator('option')).toHaveText(['Earlier match', ...FRONTS]);
  await expect(menu).toHaveValue('windows');
  await expect(page.locator('#slats')).toHaveCount(0);
  await expect(page.locator('#info .note', { hasText: 'fans' })).toHaveText(FANS);
  expect(plain(await trim(page, id))).toEqual(['deckstone', 'park common']); // the stone is on the rim of the roof
  await menu.selectOption('match');
  await expect(menu.locator('option')).toHaveText(FRONTS);
  await expect(page.locator('#slats')).toHaveValue('horizontal');
  expect(plain(await trim(page, id))).toEqual(['deckslat', 'deckstone', 'park common']);
  await button(page, 'Undo').click();
  await expect(menu).toHaveValue('windows');
});

test('a deck can take the walls of the closest building on its block, with slats', async ({ page }) => {
  const id = await tap(page, DECK),
    menu = page.locator('#facade');
  await expect(page.locator('#slats')).toHaveCount(0);
  await menu.selectOption('neighbors');
  expect(plain(await trim(page, id))).toEqual(['deck', 'deckslat', 'deckstone', 'inside', 'paint-white', 'park common']); // the ramp is plain
  await expect(page.locator('#info .note', { hasText: 'fans' })).toHaveCount(0);
  await page.locator('#slats').selectOption('vertical');
  await reload(page);
  expect(await tap(page, DECK)).toBe(id);
  await expect(menu).toHaveValue('neighbors');
  await expect(page.locator('#slats')).toHaveValue('vertical');
});

test('the opening for cars can be dragged along the wall and to another street, is saved, and Undo puts it back', async ({ page }) => {
  const id = await tap(page, DECK),
    handle = button(page, 'Move the opening for cars'),
    first = await gate(page, id),
    fact = page.locator('#info dl');
  await expect(fact).toContainText('Cars drive in from');
  await expect(fact).toContainText(first.street);
  await expect(handle).toBeVisible();
  const box = await handle.boundingBox(),
    from = { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    m = mid(first),
    along = [-first.n[1], first.n[0]],
    on = (p) => spot(page, p[0], p[1]);
  await drag(page, from, await on([m[0] + along[0] * 40, m[1] + along[1] * 40]));
  await expect(page.locator('#size')).toContainText('24 ft wide');
  // what the hover says is not in the way while it is dragged
  await page.waitForTimeout(500);
  await expect(page.locator('#tip')).toBeHidden();
  await page.mouse.up();
  const second = await gate(page, id);
  expect(Math.hypot(mid(second)[0] - m[0], mid(second)[1] - m[1])).toBeGreaterThan(25);
  expect(second.street).toBe(first.street);
  // the size of the deck and the others stay
  await reload(page);
  expect(await gate(page, id)).toEqual(second);
  await tapId(page, id);
  // Escape lets it go where it was
  const at = await handle.boundingBox();
  await drag(page, { x: at.x + at.width / 2, y: at.y + at.height / 2 }, await on(m));
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await gate(page, id)).toEqual(second);
  // the arrow keys move it along, and up and down to the next wall on a street
  await handle.focus();
  await page.keyboard.press('ArrowUp');
  const third = await gate(page, id);
  expect(third.n).not.toEqual(second.n);
  await expect(handle).toBeFocused();
  await page.keyboard.press('ArrowRight');
  const fourth = await gate(page, id);
  expect(fourth.n.map((v) => v.toFixed(3))).toEqual(third.n.map((v) => v.toFixed(3)));
  expect(Math.hypot(mid(fourth)[0] - mid(third)[0], mid(fourth)[1] - mid(third)[1])).toBeGreaterThan(3);
  for (const g of [third, second, first]) {
    await button(page, 'Undo').click();
    expect(await gate(page, id)).toEqual(g);
  }
  // plain massing shows no opening, so there is nothing to drag
  await look(page, 'White mass');
  await expect(handle).toBeHidden();
});

test('a building with shops below its parking has an opening for cars that can be dragged, and one from before has none', async ({ page }) => {
  const id = await parkIn(page, true),
    open = page.getByRole('checkbox', { name: 'Car opening' }),
    handle = button(page, 'Move the opening for cars'),
    was = await block(page, id),
    first = await gate(page, id);
  await expect(handle).toBeVisible();
  const box = await handle.boundingBox(),
    m = mid(first),
    to = await spot(page, m[0] - first.n[1] * 50, m[1] + first.n[0] * 50),
    back = await spot(page, m[0] + first.n[1] * 50, m[1] - first.n[0] * 50),
    far = () => gate(page, id).then((g) => Math.hypot(mid(g)[0] - m[0], mid(g)[1] - m[1]));
  for (const p of [to, back]) {
    if ((await far()) > 10) break;
    const b = await handle.boundingBox();
    await drag(page, { x: b.x + box.width / 2, y: b.y + box.height / 2 }, p);
    await page.mouse.up();
  }
  expect(await far()).toBeGreaterThan(10);
  // the building and its floor areas stay as they were
  expect(await block(page, id)).toEqual(was);
  const second = await gate(page, id);
  await reload(page);
  await tapId(page, id);
  await expect(open).toBeChecked();
  expect(await gate(page, id)).toEqual(second);
  // the same changes, the way they were saved before there were openings
  await page.evaluate(() => {
    const key = 'merrick-lab-one-board-3',
      saved = JSON.parse(localStorage.getItem(key));
    saved.changes = saved.changes.filter((o) => o.do !== 'gate');
    for (const o of saved.changes) delete o.drive;
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await reload(page);
  await tapId(page, id);
  await expect(open).not.toBeChecked();
  await expect(handle).toBeHidden();
  expect(await gate(page, id)).toBe(null);
});

const ramp = (page, id) => page.evaluate((i) => window.__merrick.ramp(i), id);
test('a deck has a ramp up to the top, inside or on a side where it can be dragged, or none', async ({ page }) => {
  const id = await tap(page, DECK),
    menu = page.locator('#info').getByRole('combobox', { name: 'Ramp' }),
    handle = button(page, 'Move the ramp'),
    was = await block(page, id),
    facts = await page.locator('#info dl').innerText(),
    same = async () => {
      expect(await block(page, id)).toEqual(was);
      // the street that cars come from is another one once that opening is moved
      const but = (t) => t.replace(/Cars drive in from\n.*\n/, '');
      expect(but(await page.locator('#info dl').innerText())).toBe(but(facts));
    };
  await expect(menu.locator('option')).toHaveText(['Inside', 'On a side', 'None']);
  await expect(menu).toHaveValue('inside');
  expect((await ramp(page, id)).on).toBe('inside');
  await expect(handle).toBeHidden();
  const inside = await page.evaluate(() => window.__merrick.info().triangles);
  await menu.selectOption('none');
  expect(await ramp(page, id)).toBe(null);
  expect(await page.evaluate(() => window.__merrick.info().triangles)).not.toBe(inside);
  await same();
  await menu.selectOption('side');
  await expect(menu).toHaveValue('side');
  expect((await ramp(page, id)).on).toBe('side');
  await expect(handle).toBeVisible();
  await same();
  // to the wall across, once cars no longer drive in through the middle of that
  await button(page, 'Move the opening for cars').focus();
  await page.keyboard.press('ArrowUp');
  const first = await ramp(page, id),
    m = [0, 1].map((k) => (first.line[0][k] + first.line[1][k]) / 2),
    other = (r) => [0, 1].map((k) => (r.line[0][k] + r.line[1][k]) / 2);
  await handle.focus();
  await page.keyboard.press('ArrowUp');
  const second = await ramp(page, id);
  expect(Math.hypot(other(second)[0] - m[0], other(second)[1] - m[1])).toBeGreaterThan(50);
  await expect(handle).toBeFocused();
  // and back to the first one by hand
  const box = await handle.boundingBox();
  await drag(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, await spot(page, m[0], m[1]));
  await expect(page.locator('#size')).toContainText('29 by 192 ft');
  await page.mouse.up();
  const third = await ramp(page, id);
  expect(Math.hypot(other(third)[0] - m[0], other(third)[1] - m[1])).toBeLessThan(25);
  await same();
  expect(third.line[0]).not.toEqual(second.line[0]);
  await reload(page);
  await tapId(page, id);
  await expect(menu).toHaveValue('side');
  expect(await ramp(page, id)).toEqual(third);
  await button(page, 'Undo').click();
  expect(await ramp(page, id)).toEqual(second);
});

test('a deck that is too short says that it has no room for a ramp', async ({ page }) => {
  await tap(page, HOUSE);
  await turnInto(page, 'Parking');
  await page.locator('#count').fill('3');
  await page.locator('#count').press('Enter');
  const menu = page.locator('#info').getByRole('combobox', { name: 'Ramp' });
  await expect(menu).toHaveValue('none');
  for (const k of ['inside', 'side']) await expect(menu.locator(`option[value=${k}]`)).toBeDisabled();
  await expect(page.locator('#info .note', { hasText: 'ramp' })).toHaveText('A straight ramp is 192 ft long, and there is no room for one here.');
});

test('a building with parking on the ground says from which street cars drive in', async ({ page }) => {
  const id = await parkIn(page, false),
    g = await gate(page, id);
  await expect(page.locator('#info dl')).toContainText(`Cars drive in from`);
  await expect(page.locator('#info dl')).toContainText(g.street || 'A street without a name');
  await expect(page.locator('#info')).toContainText('Ramp not drawn. Spaces are approximate.');
  await expect(button(page, 'Move the opening for cars')).toBeVisible();
  await page.locator('#usePark1').uncheck();
  await expect(button(page, 'Move the opening for cars')).toBeHidden();
  await expect(page.locator('#info dl')).not.toContainText('Cars drive in');
});

test('shapes a deck level by level, and its number of spaces follows while a side is pulled', async ({ page }) => {
  const id = await tap(page, DECK),
    info = page.locator('#info'),
    was = await places(page),
    levels = () => info.locator('.stack [role=option]').allInnerTexts().then((l) => l.map((t) => +t.split('\n').pop().replace(/[^\d]/g, '')).reverse()),
    now = (what) => info.locator(`[data-now="${what}"]`).innerText().then((t) => +t.replace(/[^\d]/g, ''));
  await expect(info).not.toContainText('Lot coverage');
  await button(page, 'Modify parking design details').click();
  await expect(info.locator('.ihead h2')).toHaveText('Shape the levels');
  await expect(info).toContainText('Lot coverage');
  // a deck has no uses, windows or balconies
  for (const no of ['Ground floor uses', 'Windows', 'Balconies', 'Envelope used']) await expect(info).not.toContainText(no);
  const start = await now('spaces');
  for (let i = 0; i < 2; i++) await button(page, '+ Level').click();
  const full = await levels();
  expect(full).toHaveLength(4);
  expect(await now('parking')).toBeCloseTo(full.reduce((a, v) => a + v, 0), -1);
  expect(Math.abs((await now('spaces')) - 2 * start)).toBeLessThan(11);
  expect((await block(page, id)).floors).toBe(4);
  // the top two levels go in, and every number goes along before the button is let go
  await info.locator('[data-floor="2"]').click();
  const walls = page.locator('#walls button:visible'),
    handle = walls.first(),
    angle = await way(handle),
    all = await now('spaces');
  await pull(page, handle, -60);
  const end = await handle.boundingBox().then((b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 }));
  await expect(page.locator('#tag')).toContainText(/Levels 3 to 4\n.*\n[\d,]+ sq ft \(−[\d,]+\)\nabout [\d,]+ spaces/);
  const held = await now('spaces');
  expect(held).toBeLessThan(all);
  expect((await levels())[3]).toBeLessThan(full[3] - 100);
  await page.mouse.up();
  const stepped = await levels();
  expect(stepped.slice(0, 2)).toEqual(full.slice(0, 2));
  expect(stepped[2]).toBe(stepped[3]);
  expect(await now('spaces')).toBe(held);
  // the same side out again, as far as its lots go. Its handle is where the mouse let go
  const at = await Promise.all((await walls.all()).map(async (h) => ({ h, b: await h.boundingBox(), a: await way(h) }))),
    far = ({ b }) => Math.hypot(b.x + b.width / 2 - end.x, b.y + b.height / 2 - end.y);
  await pull(page, at.filter((w) => Math.abs(w.a - angle) < 0.02).sort((p, q) => far(p) - far(q))[0].h, 400);
  await page.mouse.up();
  for (const [i, v] of (await levels()).entries()) {
    expect(v).toBeLessThan(full[i] + 60);
    if (i > 1) expect(v).toBeGreaterThan(stepped[i] + 100);
  }
  await button(page, 'Undo').click();
  expect(await levels()).toEqual(stepped);
  // the card and the panel say the same, and it is all there after a reload
  await button(page, 'Done').click();
  await expect(info).toContainText(`About ${held} spaces`);
  await expect(page.locator('#count')).toHaveValue('4');
  const kept = await places(page);
  await reload(page);
  expect(await places(page)).toEqual(kept);
  expect(await tap(page, DECK)).toBe(id);
  await button(page, 'Modify parking design details').click();
  // filling the lot again makes the levels alike
  await page.getByLabel('Straight box', { exact: true }).check();
  await page.getByLabel('Fill lot', { exact: true }).check();
  const straight = await levels();
  for (const v of straight) expect(Math.abs(v - full[0])).toBeLessThan(2);
  // down to one level here. A paved lot is on the card
  for (let i = 0; i < 3; i++) await button(page, '− Level').click();
  await expect(button(page, '− Level')).toBeDisabled();
  await button(page, 'Done').click();
  while (await button(page, 'Undo').isEnabled()) await button(page, 'Undo').click();
  expect(await places(page)).toEqual(was);
});

test('a level is not pulled out from under a building on the roof', async ({ page }) => {
  const id = await tap(page, DECK),
    // the middle of the deck, a corner of it, and the buildings beside it
    { mid, corner, near } = await page.evaluate((i) => {
      const { P } = window.__merrick,
        ring = (b) => (b.foot ? b.foot : b.layers[0].polys)[0][0],
        middle = (r) => [0, 1].map((k) => (Math.min(...r.map((c) => c[k])) + Math.max(...r.map((c) => c[k]))) / 2),
        mid = middle(ring(P[i])),
        far = (b) => Math.hypot(...middle(ring(b)).map((v, k) => v - mid[k]));
      return {
        mid,
        corner: ring(P[i]).map((c) => c.map((v, k) => v + (mid[k] - v) * 0.12)),
        near: P.filter((b) => !b.cell && b.into === undefined && !b.deck && !b.lot).sort((a, b) => far(a) - far(b)).slice(0, 8).map((b) => b.id),
      };
    }, id),
    sel = () => page.evaluate(() => window.__merrick.sel);
  let on = null;
  for (const n of near) {
    const from = await tapId(page, n);
    if ((await sel()) !== n) continue;
    await drag(page, from, await spot(page, ...mid, (await block(page, n)).H), 8);
    await page.mouse.up();
    if ((await block(page, n)).up) {
      on = n;
      break;
    }
  }
  expect(on).not.toBeNull();
  const { up } = await block(page, on),
    { H } = await block(page, id);
  expect(up).toBe(H);
  for (const c of corner) {
    if ((await sel()) === id) break;
    const p = await spot(page, ...c, H);
    await page.mouse.click(p.x, p.y);
  }
  expect(await sel()).toBe(id);
  await button(page, 'Modify parking design details').click();
  await page.locator('#info [data-floor="1"]').click();
  // however far a side is pulled in, the building still stands on the roof
  const walls = page.locator('#walls button:visible');
  for (let i = 0; i < Math.min(3, await walls.count()); i++) {
    await pull(page, walls.nth(i), -260);
    await page.mouse.up();
    expect((await block(page, on)).up).toBe(up);
  }
});

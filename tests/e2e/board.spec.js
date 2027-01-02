import { readFileSync } from 'node:fs';
import { BIG, block, blockAt, button, center, covers, DECK, drag, expect, HOUSE, is, layer, look, lotAt, masses, more, opts, overEdge, PARK, PINK, places, ready, reload, roof, SINGLE, SLANTED, spot, tab, tap, tapId, test, tool, turnInto, flat } from './helpers.js';

const FILL = 'Apply zoning rules';

test('opens on plain blocks, one on every lot with a rule', async ({ page }) => {
  await expect(page.locator('#load')).toBeHidden();
  await expect(page.locator('#sum')).toHaveText('146 buildings.');
  await expect(page.locator('#sumTip')).toHaveAttribute('data-tip', 'The tallest is 72 ft, 6 floors.');
  await expect(page.locator('#park')).toContainText('1,600, your count');
  await expect(page.locator('#parkTip')).toHaveAttribute('data-tip', /3 parking decks and 0 parking lots/);
  await expect(page.locator('#green')).toContainText(/^\d+ parks?, about [\d,]+ sq ft\.$/);
  await tab(page, 'Zones');
  await expect(button(page, FILL)).toBeDisabled();
  await expect(button(page, 'Undo')).toBeDisabled();
  await expect(tool(page, 'Select')).toHaveAttribute('aria-pressed', 'true');
  for (const t of ['Buildings', 'Parking decks', 'Open lots', 'Houses']) await expect(page.locator('#legend')).toContainText(t);
  // the school, the churches and the others have their own colors, so no gray is left to explain
  await expect(page.locator('#legend')).not.toContainText('Stays as it is');
  // none of them has a name or a shape from the Blender model
  expect(await page.evaluate(() => [...new Set(window.__merrick.P.filter((b) => !b.cell && b.into === undefined).map((b) => b.name))].sort())).toEqual(['Building', 'Parking']);
});

// Safari runs the app without its styles while a stylesheet is loading, which made the whole view black
test('starts without waiting for the web font', async ({ page }) => {
  await page.route('https://fonts.googleapis.com/**', () => {}); // never answers
  await page.goto('/merrick-lab.html?plain', { waitUntil: 'commit' });
  await ready(page);
  await expect(page.locator('#load')).toBeHidden();
});

test('the tabs change the panel and nothing on the board', async ({ page }) => {
  const look = () => page.evaluate(() => { const m = window.__merrick; return JSON.stringify([m.cam(), m.info().triangles, m.P.length, m.sel]); }),
    id = await tap(page, HOUSE);
  // the count of triangles is the one of the last picture, so wait for the picture with the outline of the block
  await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  const was = [await places(page), await look()];
  for (const [name, has] of [['Zones', 'Select and define a zone'], ['Display', 'Styles for buildings'], ['Build', 'Clear board']]) {
    await tab(page, name);
    await expect(page.locator('#panel')).toContainText(has);
    await expect(page.getByRole('tab', { name, exact: true })).toHaveAttribute('aria-selected', 'true');
    // the tools and the card stay
    for (const t of ['Select', 'Cut', 'Merge', 'Erase', 'Building', 'Parking', 'Park', 'Label']) await expect(tool(page, t)).toBeVisible();
    await expect(page.locator('#info')).toBeVisible();
    expect([await places(page), await look()]).toEqual(was);
    await expect(page.locator('body')).not.toContainText(/\bring\b/i);
  }
  expect(await page.evaluate(() => window.__merrick.sel)).toBe(id);
});

test('one card for the lot, its zone and the block on it, also from a tap on its ground', async ({ page }) => {
  const info = page.locator('#info'),
    id = await tap(page, HOUSE);
  await expect(info.locator('.ihead h2')).toHaveText('51 Smith St, 11566');
  await is(page, 'Building', 3);
  for (const t of ['The plan asks for2 to 3 floors', 'Height37 ft, 3 floors', 'There today', 'Walk to the station']) await expect(info).toContainText(t);
  await expect(page.locator('#zone')).toHaveValue('T3');
  // on a slanted lot a straight box leaves some ground open. A tap there still picks the block
  await page.locator('#look').click();
  for (let i = 0; i < 2; i++) await page.locator('#zout').click(); // clear of the cards
  await tap(page, SLANTED);
  await button(page, 'Modify building design details').click();
  await page.getByLabel('Straight box', { exact: true }).check();
  await button(page, 'Done').click();
  const open = await page.evaluate((i) => {
    const m = window.__merrick,
      r = m.P[i].free.map((p) => p[0]).sort((a, b) => b.length - a.length)[0],
      [a, b, c] = r;
    return m.at([0, 1].map((k) => (a[k] + b[k] + c[k]) / 3));
  }, await lotAt(page, SLANTED));
  await page.keyboard.press('Escape');
  await page.mouse.click(open.x, open.y);
  await expect(info).toContainText('Its lot');
  await is(page, 'Building', 3);
  // an open lot has a card of its own
  await page.keyboard.press('Escape');
  await expect(info).toBeHidden();
  await tap(page, SINGLE);
  await expect(info.locator('.ihead h2')).toHaveText('Open lot, T2');
  await expect(info.locator('#type')).toHaveValue('');
  await expect(info.locator('#type option:checked')).toHaveText('Open lot');
  await expect(info.locator('#zone')).toHaveValue('T2');
  expect((await block(page, id)).into).toBe(undefined);
});

test('fills the board again and clears it, and keeps zones, rules and cut lots', async ({ page }) => {
  const sum = page.locator('#sum'),
    undo = button(page, 'Undo');
  await tap(page, HOUSE);
  await page.locator('#zone').selectOption('T4');
  await is(page, 'Building', 4);
  await button(page, 'Clear board').click();
  await expect(sum).toHaveText(/The board is empty\.\s149 open lots with a rule to fill\./);
  await expect(page.locator('#park')).toContainText('About 295 spaces'); // what is under the main park stays with it
  await expect(page.locator('#parkTip')).toHaveAttribute('data-tip', /0 parking decks and 0 parking lots, parking under 1 park\./);
  await expect(button(page, 'Clear board')).toBeDisabled();
  await tab(page, 'Zones');
  await button(page, FILL).click();
  await tab(page, 'Build');
  await expect(sum).toHaveText('146 buildings.');
  expect((await block(page, await blockAt(page, HOUSE))).floors).toBe(4);
  // still there after a reload
  const now = await places(page);
  await reload(page);
  expect(await places(page)).toEqual(now);
  for (let i = 0; i < 3; i++) await undo.click();
  await expect(undo).toBeDisabled();
  expect((await block(page, await blockAt(page, HOUSE))).floors).toBe(3);
});

test('a saved board with the Blender design still opens, and Apply zoning rules brings the plain blocks back', async ({ page }) => {
  const has = () => page.evaluate(() => window.__merrick.P.some((b) => b.name === 'Grocery building' && b.into === undefined)),
    was = await places(page);
  expect(await has()).toBe(false);
  await more(page);
  await expect(page.locator('#panel')).not.toContainText('Blender');
  await button(page, 'Clear board').click();
  await page.evaluate(() => {
    const key = 'merrick-lab-one-board-3';
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), changes: [{ do: 'blender' }] }));
  });
  await reload(page);
  expect(await has()).toBe(true);
  await expect(page.locator('#sum')).toContainText('97 buildings.');
  await expect(page.locator('#parkTip')).toHaveAttribute('data-tip', /3 parking decks and 7 parking lots/);
  await tab(page, 'Zones');
  await button(page, FILL).click();
  expect(await has()).toBe(false);
  await tab(page, 'Build');
  await expect(page.locator('#sum')).toContainText('146 buildings.');
  await button(page, 'Undo').click();
  await button(page, 'Undo').click();
  expect(await places(page)).toEqual(was);
});

test('sets the floors on the model: typed, stepped, or by pulling the roof', async ({ page }) => {
  const info = page.locator('#info'),
    box = page.getByRole('group', { name: 'Number of floors' }),
    undo = button(page, 'Undo'),
    up = button(page, 'Pull the roof up or down');
  await expect(box).toBeHidden();
  await tap(page, BIG);
  await expect(box).toContainText('floors');
  await expect(box.getByRole('spinbutton')).toHaveValue('6');
  await box.getByRole('spinbutton').fill('12');
  await page.keyboard.press('Enter');
  await is(page, 'Building', 8); // the most in its zone
  await expect(info.locator('.help[data-tip^="This zone is 6 to 8 floors, so it stops here."]')).toBeVisible();
  await expect(box.getByRole('button', { name: 'One floor more' })).toBeDisabled();
  await undo.click();
  await is(page, 'Building', 6);
  // without the rules it can have any number, in one step back
  await tab(page, 'Zones');
  await page.getByLabel('Hold buildings to the rules', { exact: true }).uncheck();
  await tab(page, 'Build');
  await box.getByRole('spinbutton').fill('12');
  await page.keyboard.press('Enter');
  await is(page, 'Building', 12);
  await undo.click();
  await is(page, 'Building', 6);
  await box.getByRole('button', { name: 'One floor less' }).click();
  await is(page, 'Building', 5);
  // the card's number can be typed over too, and refuses what is not a number of floors
  await page.locator('#count').fill('9');
  await page.keyboard.press('Enter');
  await expect(box.getByRole('spinbutton')).toHaveValue('9');
  await page.locator('#count').fill('');
  await page.keyboard.press('Tab');
  await is(page, 'Building', 9);
  // pulling the roof: down to fewer floors, and Escape puts it back
  const grab = async (dy) => {
    const h = await up.boundingBox();
    await drag(page, { x: h.x + 15, y: h.y + 15 }, { x: h.x + 15, y: h.y + 15 + dy });
  };
  await grab(500);
  await expect(page.locator('#size')).toHaveText(/^1 floor, \d+ ft$/);
  await expect(box).toBeHidden();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await is(page, 'Building', 9);
  await grab(500);
  await page.mouse.up();
  await is(page, 'Building', 1);
  // an open lot has no roof to pull
  await flat(page, 3);
  await tap(page, SINGLE);
  await expect(box).toBeHidden();
  await expect(up).toBeHidden();
});

test('the floor buttons work from the keyboard and stop at one floor', async ({ page }) => {
  await tab(page, 'Zones');
  await page.getByLabel('Hold buildings to the rules', { exact: true }).uncheck();
  await tap(page, HOUSE);
  const less = button(page, 'Remove a floor');
  await less.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('Enter');
  await expect(less).toBeDisabled();
  await is(page, 'Building', 1);
  // focus stays on the card
  expect(await page.evaluate(() => document.getElementById('info').contains(document.activeElement))).toBe(true);
});

test('parking has levels, down to a surface lot, and switches to a building and back', async ({ page }) => {
  const id = await tap(page, DECK),
    sum = page.locator('#sum'),
    less = button(page, 'Remove a level'),
    was = await covers(page, id);
  await is(page, 'Parking', 2);
  await expect(page.locator('#info .ihead h2')).toHaveText('Foreman Pl and Fisher Ave');
  await less.click();
  await less.click();
  await is(page, 'Parking', 0);
  await expect(page.locator('#info')).toContainText('HeightSurface parking');
  await expect(less).toBeDisabled();
  await expect(sum).toContainText('146 buildings.');
  await expect(page.locator('#parkTip')).toHaveAttribute('data-tip', /2 parking decks and 1 parking lot, parking under 1 park\./);
  await button(page, 'Add a level').click();
  await button(page, 'Add a level').click();
  await button(page, 'Add a level').click();
  await is(page, 'Parking', 3);
  await turnInto(page, 'Building');
  await expect(sum).toContainText('147 buildings.');
  await expect(page.locator('#info')).toContainText('Parking removed');
  // and back, with the levels it had, as one whole deck on the same ground
  await turnInto(page, 'Parking');
  await is(page, 'Parking', 3);
  expect(Math.abs((await covers(page, await page.evaluate(() => window.__merrick.sel))) - was)).toBeLessThan(2);
});

test('a building keeps the style picked on its card, undo takes it back, and parking has none', async ({ page }) => {
  const id = await blockAt(page, [60, -60]),
    style = page.locator('#style');
  await tapId(page, id);
  await expect(style).toHaveValue('common');
  await expect(style.locator('option')).toHaveCount(18);
  await style.selectOption('townhouses');
  await expect(style).toHaveValue('townhouses');
  await reload(page);
  await tapId(page, id);
  await expect(style).toHaveValue('townhouses');
  await button(page, 'Undo').click();
  await expect(style).toHaveValue('common');
  await turnInto(page, 'Parking');
  await expect(style).toHaveCount(0);
});

test('Download board saves the changes as a file, with the text the browser keeps them in', async ({ page }) => {
  const save = button(page, 'Download board');
  await more(page);
  await expect(save).toBeDisabled();
  const id = await blockAt(page, [60, -60]);
  await tapId(page, id);
  await page.locator('#style').selectOption('townhouses');
  const [file] = await Promise.all([page.waitForEvent('download'), save.click()]);
  await expect(page.locator('#hint')).toContainText('Your board is saved as a file');
  expect(file.suggestedFilename()).toMatch(/^merrick-board-\d{4}-\d\d-\d\d-\d{6}\.json$/);
  // the same text a reload opens the board from
  const text = readFileSync(await file.path(), 'utf8');
  expect(JSON.parse(text).changes).toEqual([{ do: 'style', id, to: 'townhouses', keep: true, t2: true }]);
  expect(text).toBe(await page.evaluate(() => localStorage.getItem('merrick-lab-one-board-3')));
});

test('opens with the layout the user laid out, the school with its fields, and ?plain opens the plan alone', async ({ page }) => {
  await page.goto('/merrick-lab.html');
  await ready(page);
  await expect(page.locator('#sum')).toHaveText(/148 buildings\.\s8 open lots with a rule to fill\./);
  await expect(page.locator('#parkTip')).toHaveAttribute('data-tip', /8 parking decks and 3 parking lots, parking under 1 park, and parking floors in 7 buildings\./);
  await expect(page.locator('#green')).toHaveText('5 parks, about 300,000 sq ft.');
  // the layout is where the board starts, so there is nothing to undo or download
  await expect(button(page, 'Undo')).toBeDisabled();
  await expect(button(page, 'Reset board')).toBeDisabled();
  await expect(page.locator('#download')).toBeDisabled();
  // the name of the school stands in the middle of its yard
  await page.locator('#look').click();
  await look(page, 'Zone color');
  const name = page.locator('#names .name', { hasText: /^School$/ }),
    at = await page.evaluate(() => window.__merrick.at([140, 1059]));
  await expect(name).toBeVisible();
  const box = await name.boundingBox();
  expect(Math.hypot(box.x + box.width / 2 - at.x, box.y + box.height / 2 - at.y)).toBeLessThan(30);
  for (let i = 0; i < 2; i++) await page.locator('#zout').click(); // clear of the cards
  // nothing stands on the ball fields and the playground, and nothing can
  await tap(page, [450, 1000]);
  await expect(page.locator('#info .ihead h2')).toHaveText('School fields');
  await expect(page.locator('#type')).toHaveCount(0);
  // the second ball field, on house lots, further up and so behind the tools until one zooms out
  await page.locator('#zout').click();
  await page.locator('#zout').click();
  await tap(page, [600, 1330]);
  await expect(page.locator('#info .ihead h2')).toHaveText('School fields');
  await expect(page.locator('#info')).toContainText('The ball fields and the playground are protected.');
  await tool(page, 'Building').click();
  const field = await spot(page, 450, 1000);
  await page.mouse.click(field.x, field.y);
  await expect(page.locator('#hint')).toContainText('The ball fields and the playground of the school are protected.');
  await tab(page, 'Build');
  await expect(page.locator('#sum')).toContainText('148 buildings');
  await page.goto('/merrick-lab.html?plain');
  await ready(page);
  await expect(page.locator('#sum')).toHaveText('146 buildings.');
});

test('a board saved with the parking inside the blocks opens as it was, until Reset board', async ({ page }) => {
  await page.goto('/merrick-lab.html');
  await ready(page);
  const NOW = [0, 0, 0, 2, 2, 2, 2, 4, 4, 4, 6];
  // as saved before 2027-01-01: no word of which layout, and here one level taken off the east deck
  await page.evaluate(() => localStorage.setItem('merrick-lab-one-board-3', JSON.stringify({ mark: 2143025377, changes: [{ do: 'floors', id: 892, n: 4 }] })));
  await reload(page);
  const levels = () => page.evaluate(() => window.__merrick.P.filter((b) => !b.cell && b.into === undefined && (b.deck || b.lot)).map((b) => b.floors).sort());
  const old = await levels();
  await expect(page.locator('#sum')).toContainText('139 buildings');
  expect(old).toHaveLength(6);
  expect((await block(page, 892)).floors).toBe(4);
  await button(page, 'Reset board').click();
  await expect(page.locator('#sum')).toContainText('148 buildings');
  expect(await levels()).toEqual(NOW);
  await expect(button(page, 'Reset board')).toBeDisabled();
  await reload(page);
  expect(await levels()).toEqual(NOW);
  await button(page, 'Undo').click();
  expect(await levels()).toEqual(old);
  // and as saved on the layout after that one, with two decks along Sunrise Hwy
  await page.evaluate(() => localStorage.setItem('merrick-lab-one-board-3', JSON.stringify({ mark: 318302830, opening: 2, changes: [{ do: 'label', text: 'Mine', at: [100, 200] }] })));
  await reload(page);
  await expect(page.locator('#sum')).toContainText('146 buildings');
  expect(await levels()).toEqual([5, 5]);
});

test('a dragged block keeps the view still, stays inside the street edge and moves alone', async ({ page }) => {
  const cam = () => page.evaluate(() => window.__merrick.cam()),
    view = await cam(),
    id = await blockAt(page, HOUSE);
  // leave it the only one in its row, so it has somewhere to go
  await flat(page);
  const row = await page.evaluate((i) => { const { P } = window.__merrick, x = P[i]; return P.filter((b) => !b.cell && b.into === undefined && b.id !== i && Math.abs(b.layers[0].polys[0][0][0][1] - x.layers[0].polys[0][0][0][1]) < 130 && Math.abs(b.layers[0].polys[0][0][0][0] - x.layers[0].polys[0][0][0][0]) < 400).map((b) => b.id); }, id);
  await tool(page, 'Erase').click();
  for (const k of row) await tapId(page, k);
  await page.keyboard.press('Escape');
  const was = await places(page),
    p = await roof(page, id);
  await page.mouse.click(p.x, p.y); // only what is picked can be dragged
  /** So many ft east and north of a point on the screen. */
  const over = async (from, x, y) => {
    const [a, b] = [await spot(page, 0, 0), await spot(page, x, y)];
    return { x: from.x + b.x - a.x, y: from.y + b.y - a.y };
  };
  // far over the street: it stops at the last place with room
  await drag(page, p, await over(p, -97, -630), 12);
  expect(await places(page)).toEqual(was); // the board changes when it is let go
  await page.mouse.up();
  expect(await overEdge(page, id)).toBeLessThan(5);
  const now = await places(page);
  expect(now.filter((b, k) => b !== was[k]).length).toBeLessThanOrEqual(1);
  // along the row it goes where there is room
  const q = await roof(page, id);
  await drag(page, q, await over(q, -75, -12), 8);
  await expect(page.locator('#tag')).toContainText(/\d+ by \d+ ft\nMoved \d+ ft/);
  await page.mouse.up();
  expect(await overEdge(page, id)).toBeLessThan(5);
  await expect(page.locator('#info')).toContainText(/Moved\d+ ft/);
  // Put it back, and Undo
  await button(page, 'Put it back').click();
  expect((await block(page, id)).at ?? [0, 0]).toEqual([0, 0]);
  await button(page, 'Undo').click();
  await page.locator('#look').click();
  (await cam()).pos.forEach((v, i) => expect(v).toBeCloseTo(view.pos[i], 0));
});

test('Escape and a second finger let go of a block without moving it', async ({ page }) => {
  const was = await places(page),
    id = await blockAt(page, DECK),
    p = await tapId(page, id);
  await drag(page, p, { x: p.x + 60, y: p.y + 90 });
  await expect(page.locator('#tag')).toContainText(/Moved|No room|merge/);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await places(page)).toEqual(was);
  const send = (type, n, x, y) =>
    page.evaluate(([type, n, x, y]) => document.querySelector('#stage canvas').dispatchEvent(new PointerEvent(type, { pointerId: n, pointerType: 'touch', isPrimary: n === 1, clientX: x, clientY: y, bubbles: true })), [type, n, x, y]);
  await send('pointerdown', 1, p.x, p.y);
  await send('pointermove', 1, p.x + 40, p.y + 40);
  await send('pointerdown', 2, p.x + 100, p.y);
  await send('pointermove', 1, p.x + 80, p.y + 80);
  await send('pointerup', 1, p.x + 80, p.y + 80);
  await send('pointerup', 2, p.x + 100, p.y);
  expect(await places(page)).toEqual(was);
  await expect(button(page, 'Undo')).toBeDisabled();
});

test('a building dragged onto a deck stands on its roof', async ({ page }) => {
  const deck = await blockAt(page, DECK),
    id = await page.evaluate((d) => {
      const { P } = window.__merrick, mid = (b) => [0, 1].map((k) => { const v = b.layers[0].polys[0][0].map((p) => p[k]); return (Math.min(...v) + Math.max(...v)) / 2; }), m = mid(P[d]),
        far = (b) => Math.hypot(mid(b)[0] - m[0], mid(b)[1] - m[1]), size = (b) => { const r = b.layers[0].polys[0][0]; return Math.max(...[0, 1].map((k) => Math.max(...r.map((p) => p[k])) - Math.min(...r.map((p) => p[k])))); };
      return P.filter((b) => !b.cell && b.into === undefined && !b.deck && size(b) < 120).sort((a, b) => far(a) - far(b))[0].id;
    }, deck);
  await page.locator('#look').click();
  await page.locator('#zin').click();
  const a = await tapId(page, id),
    b = await roof(page, deck);
  await drag(page, a, b, 12);
  await expect(page.locator('#tag')).toContainText('On the roof of the parking');
  await page.mouse.up();
  await expect(page.locator('#info .ihead h2')).toHaveText('Foreman Pl and Fisher Ave (on a parking deck)');
  await expect(page.locator('#info')).toContainText('Its roof is at');
  // the deck takes it along, and can't be switched from under it
  await tapId(page, deck);
  await turnInto(page, 'Building');
  expect((await block(page, deck)).deck).toBe(true);
});

test('dragging a building over the one beside it merges the two', async ({ page }) => {
  const n = await masses(page),
    tag = page.locator('#tag'),
    [a, b] = await page.evaluate(() => {
      const { P } = window.__merrick, box = (m) => [0, 1].flatMap((k) => { const v = m.layers[0].polys[0][0].map((p) => p[k]); return [Math.min(...v), Math.max(...v)]; }),
        all = P.filter((m) => !m.cell && m.into === undefined && m.zone === 'T4').map((m) => ({ id: m.id, b: box(m) }));
      for (const p of all) for (const q of all) if (Math.abs(p.b[1] - q.b[0]) < 1 && Math.abs(p.b[2] - q.b[2]) < 8 && Math.abs(p.b[3] - q.b[3]) < 8) return [p.id, q.id];
      return [];
    });
  await page.locator('#look').click();
  const size = (await covers(page, a)) + (await covers(page, b)),
    p = await tapId(page, a),
    q = await roof(page, b);
  await drag(page, p, q, 8);
  await expect(tag).toHaveText('Let go to merge with this building');
  await page.mouse.up();
  expect(await masses(page)).toBe(n - 1);
  await expect(page.locator('#info .ihead h2')).toHaveText('Benson Ln (2 lots)');
  expect(Math.abs((await covers(page, b)) - size)).toBeLessThan(5);
  await expect(tag).toBeHidden();
  await button(page, 'Undo').click();
  await page.keyboard.press('Escape');
  // or with the tool: a tap on one, then on the neighbor
  await tool(page, 'Merge').click();
  await tapId(page, a);
  await expect(opts(page)).toContainText('outlined in violet');
  await page.mouse.click(q.x, q.y);
  await expect.poll(() => masses(page)).toBe(n - 1);
  await page.keyboard.press('Escape');
  await tapId(page, await page.evaluate((l) => l.find((i) => window.__merrick.P[i].into === undefined), [a, b]));
  // its lots are still there, and it can be cut back at their lines
  await button(page, 'Cut at the lot lines').click();
  expect(await masses(page)).toBe(n);
});

test('every tool goes back to Select, and the same tools work on every tab', async ({ page }) => {
  const row = opts(page);
  await expect(row).toHaveCount(0);
  for (const t of ['Build', 'Zones', 'Display']) {
    await tab(page, t);
    for (const name of ['Building', 'Parking', 'Park', 'Label', 'Cut', 'Merge', 'Erase']) {
      await tool(page, name).click();
      await expect(tool(page, name)).toHaveAttribute('aria-pressed', 'true');
      await expect(tool(page, 'Select')).toHaveAttribute('aria-pressed', 'false');
      await expect(row).toBeVisible();
    }
    await page.keyboard.press('Escape');
    await expect(tool(page, 'Select')).toHaveAttribute('aria-pressed', 'true');
    await expect(row).toHaveCount(0);
  }
  // erase, then drop a block on the lot again. It takes the lot's shape
  const id = await tap(page, HOUSE),
    size = await covers(page, id);
  await page.keyboard.press('Delete');
  expect(await blockAt(page, HOUSE)).toBe(null);
  const p = await roof(page, await lotAt(page, HOUSE));
  await page.mouse.move(p.x, p.y);
  await expect(page.locator('#tag')).toContainText(/\d+ by \d+ ft\n[\d,]+ sq ft/);
  await tool(page, 'Building').click();
  await page.mouse.click(p.x, p.y);
  await expect(tool(page, 'Select')).toHaveAttribute('aria-pressed', 'true');
  await is(page, 'Building', 3);
  const made = await blockAt(page, HOUSE);
  expect(Math.abs((await covers(page, made)) - size)).toBeLessThan(2);
  expect(await overEdge(page, made)).toBeLessThan(5);
});

test('cuts with taps or with a line that is drawn, and merges them again', async ({ page }) => {
  const n = await masses(page),
    id = await blockAt(page, BIG);
  await page.locator('#look').click();
  const p = await roof(page, id);
  await tool(page, 'Cut').click();
  await page.mouse.move(p.x, p.y);
  // both parts are measured before the cut
  await expect(page.locator('#tag')).toHaveText(/by \d+ ft\n.*by \d+ ft/);
  await page.mouse.click(p.x, p.y);
  await expect.poll(() => masses(page)).toBe(n + 1);
  await expect(tool(page, 'Cut')).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Undo').click();
  await drag(page, p, { x: p.x + 8, y: p.y + 230 });
  await page.mouse.up();
  await expect.poll(() => masses(page)).toBeGreaterThan(n); // three, where the line crosses the lot's bend
  await button(page, 'Undo').click();
  await page.keyboard.press('Escape');
  // and in the middle, with a tap there
  const all = await covers(page, id);
  await tool(page, 'Cut').click();
  await page.mouse.click(p.x, p.y);
  await expect.poll(() => masses(page)).toBe(n + 1);
  expect(await covers(page, id)).toBeLessThan(all * 0.8);
  // a press on one and a drag over the next makes them one again
  await tool(page, 'Merge').click();
  const ids = await page.evaluate(() => window.__merrick.P.filter((x) => x.part && x.into === undefined).map((x) => x.id)),
    [a, c] = [await roof(page, ids[0]), await roof(page, ids[1])];
  await drag(page, a, c, 8);
  await page.mouse.up();
  await expect.poll(() => masses(page)).toBe(n);
});

test('one press covers a whole row of lots', async ({ page }) => {
  const n = await masses(page),
    ids = await page.evaluate((i) => {
      const { P } = window.__merrick, box = (m) => [0, 1].flatMap((k) => { const v = m.foot.flatMap((p) => p[0]).map((p) => p[k]); return [Math.min(...v), Math.max(...v)]; }), out = [P[i]];
      for (let go = true; go && out.length < 4; ) {
        const b = box(out[out.length - 1]), next = P.find((c) => c.cell && c.zone === 'T3' && !out.includes(c) && Math.abs(box(c)[0] - b[1]) < 1 && Math.abs(box(c)[2] - b[2]) < 15);
        if (next) out.push(next);
        else go = false;
      }
      return out.map((c) => c.id);
    }, await lotAt(page, HOUSE));
  expect(ids.length).toBeGreaterThanOrEqual(3);
  await page.locator('#look').click();
  await center(page);
  const pts = await page.evaluate((l) => l.map((i) => { const { P, roof } = window.__merrick; return roof(P.find((b) => !b.cell && b.into === undefined && b.cells.includes(i)).id); }), ids);
  await tool(page, 'Building').click();
  await page.mouse.move(pts[0].x, pts[0].y);
  await page.mouse.down();
  for (const p of pts.slice(1)) await page.mouse.move(p.x, p.y, { steps: 6 });
  await page.mouse.up();
  expect(await masses(page)).toBe(n - ids.length + 1);
  const b = await block(page, await page.evaluate(() => window.__merrick.sel));
  expect([...b.cells].sort()).toEqual([...ids].sort());
  expect(await overEdge(page, await page.evaluate(() => window.__merrick.sel))).toBeLessThan(5);
});

test('drags the parking block onto a lot, pulls it smaller, and puts a building on the rest', async ({ page }) => {
  const info = page.locator('#info');
  await button(page, 'Clear board').click();
  const from = await tool(page, 'Parking').boundingBox(),
    to = await roof(page, await lotAt(page, BIG));
  await drag(page, { x: from.x + 30, y: from.y + 20 }, to);
  await expect(page.locator('#chip')).toBeVisible();
  await expect(page.locator('#tag')).toContainText('2 levels');
  await page.mouse.up();
  await expect(page.locator('#chip')).toBeHidden();
  await expect(info.locator('.ihead h2')).toHaveText('2162 Hewlett Ave, 11566');
  await is(page, 'Parking', 2);
  const id = await blockAt(page, BIG),
    full = await covers(page, id);
  expect(full).toBeGreaterThan(200_000);
  // pull the east side in
  const h = await button(page, 'Stretch the east side').boundingBox();
  await drag(page, { x: h.x + 15, y: h.y + 15 }, { x: h.x - 47, y: h.y + 58 });
  await expect(page.locator('#size')).toHaveText(/^(Up to )?\d+ by \d+ ft\n[\d,]+ sq ft\nabout \d+ spaces$/);
  await page.mouse.up();
  await expect.poll(() => covers(page, id)).toBeLessThan(full - 50_000);
  // the rest of the lot is open again
  await page.keyboard.press('Escape');
  await tool(page, 'Building').click();
  const rest = await page.evaluate((i) => { const m = window.__merrick, r = m.P[i].free[0][0], xs = r.map((p) => p[0]), ys = r.map((p) => p[1]); return m.at([Math.max(...xs) - 20, (Math.min(...ys) + Math.max(...ys)) / 2]); }, await lotAt(page, BIG));
  await page.mouse.click(rest.x, rest.y);
  await expect(info.locator('.ihead h2')).toHaveText('2162 Hewlett Ave, 11566');
  await expect(page.locator('#sum')).toContainText('1 building.');
  await reload(page);
  await expect(page.locator('#sum')).toContainText('1 building.');
});

test('a side can not be pulled past the street edge', async ({ page }) => {
  for (const what of [HOUSE, DECK, BIG]) {
    const id = await tap(page, what);
    for (const side of ['north', 'east', 'south', 'west']) {
      const h = button(page, `Stretch the ${side} side`);
      if (!(await h.isVisible())) continue;
      await h.focus();
      for (let i = 0; i < 12; i++) await page.keyboard.press(side === 'north' || side === 'east' ? 'ArrowUp' : 'ArrowDown');
      for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowUp');
    }
    expect(await overEdge(page, id), `${what}`).toBeLessThan(5);
  }
});

test('the rules are in a table, and plain blocks follow them', async ({ page }) => {
  const rule = (n) => page.getByLabel(n, { exact: true }),
    id = await blockAt(page, HOUSE),
    floors = async () => (await block(page, id)).floors;
  await tab(page, 'Zones');
  for (const [n, v] of [['Least floors in T5, station core', '6'], ['Most floors in T4, downtown', '6'], ['Floors of a new building in T3, residential edge', '3'], ['Most floors in T2, single family', ''], ['Levels of a new parking deck', '2']]) await expect(rule(n)).toHaveValue(v);
  await rule('Most floors in T3, residential edge').fill('2');
  await page.keyboard.press('Enter');
  // the number to start with can't be above the most
  await page.keyboard.press('Tab');
  await expect(rule('Floors of a new building in T3, residential edge')).toHaveValue('2');
  expect(await floors()).toBe(2);
  await reload(page);
  expect(await floors()).toBe(2);
  await more(page);
  await button(page, 'Back to the plan').click();
  expect(await floors()).toBe(3);
  await tab(page, 'Zones');
  await expect(rule('Most floors in T3, residential edge')).toHaveValue('3');
});

test('paints a zone onto lots through the blocks on them, and changes it on the card', async ({ page }) => {
  const zone = async (q) => page.evaluate((i) => window.__merrick.P[i].zone, await lotAt(page, q)),
    legend = page.locator('#legend');
  await tab(page, 'Zones');
  await page.locator('#look').click();
  // picking a color shows the zones on the board
  await page.locator('#panel .sw', { hasText: 'T4' }).click();
  await look(page, 'Zone color'); // it is on, so this changes nothing
  await expect(button(page, 'Zone color')).toHaveAttribute('aria-pressed', 'true');
  await tab(page, 'Zones');
  await page.locator('#panel .sw', { hasText: 'T4' }).click();
  for (const z of ['T5', 'T4', 'T3', 'Parking decks', 'Edge of the transect']) await expect(legend).toContainText(z);
  const lot = await lotAt(page, HOUSE),
    id = await blockAt(page, HOUSE),
    p = await roof(page, id);
  expect(await page.evaluate((i) => window.__merrick.fills(i), id)).toEqual([await page.evaluate((z) => getComputedStyle(document.documentElement).getPropertyValue('--zT3').trim() && window.__merrick.fills(z)[0], id)]);
  await page.mouse.click(p.x, p.y);
  await expect.poll(() => zone(HOUSE)).toBe('T4');
  expect((await block(page, await blockAt(page, HOUSE))).floors).toBe(4); // a plain block follows its zone
  await tab(page, 'Build');
  await button(page, 'Undo').click();
  expect(await page.evaluate((i) => window.__merrick.P[i].zone, lot)).toBe('T3');
  // a house lot takes another zone too, and other lots take T2
  for (let i = 0; i < 2; i++) await page.locator('#zout').click(); // clear of the cards
  await tap(page, SINGLE);
  await expect(page.locator('#zone')).toHaveValue('T2');
  await tab(page, 'Zones');
  expect(await page.locator('#panel .sw').allTextContents()).toEqual(['T6', 'T5', 'T4', 'T3', 'T2', 'Commercial', 'Parking decks', 'Public', 'Parks', 'Churches']);
  await page.keyboard.press('Escape');
  await page.locator('#panel .sw', { hasText: 'T4' }).click();
  await page.mouse.click(...Object.values(await page.evaluate((q) => window.__merrick.at(q), SINGLE)));
  await expect.poll(() => zone(SINGLE)).toBe('T4');
});

test('T2 is green with yellow stripes, and T1 is named in plain green though no lot is in it', async ({ page }) => {
  await page.locator('#look').click();
  await look(page, 'Zone color');
  const legend = page.locator('#legend'),
    color = (v) => page.evaluate((n) => { const i = document.createElement('i'); i.style.color = `var(--${n})`; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return c; }, v),
    hex = (rgb) => '#' + rgb.match(/\d+/g).slice(0, 3).map((n) => (+n).toString(16).padStart(2, '0')).join('');
  await expect(legend.locator('span')).toContainText(['T5', 'T4', 'T3', 'T2', 'T1', 'Commercial']);
  expect(await legend.locator('span', { hasText: /^T2$/ }).locator('i').evaluate((i) => getComputedStyle(i).backgroundImage)).toContain('repeating-linear-gradient');
  const lot = await lotAt(page, SINGLE);
  expect((await page.evaluate((i) => window.__merrick.fills(i), lot)).sort()).toEqual([hex(await color('zT1')), hex(await color('zT3'))].sort());
  expect(await page.evaluate(() => window.__merrick.P.some((b) => b.zone === 'T1'))).toBe(false);
});

test('a lot made a park gets trees, and loses them with the zone', async ({ page }) => {
  const lot = await lotAt(page, HOUSE),
    on = () => page.evaluate((i) => window.__merrick.treesOn(i), lot);
  expect(await on()).toBe(0); // a plain block stands on it
  await page.locator('#look').click();
  await tap(page, HOUSE);
  await page.locator('#zone').selectOption('park');
  await expect.poll(on).toBeGreaterThan(0);
  await page.locator('#zone').selectOption('T3');
  await expect.poll(on).toBe(0);
});

test('a big lot made a park gets trees all over, around the trees that can be seen there', async ({ page }) => {
  const lot = await lotAt(page, BIG);
  await page.locator('#look').click();
  await tap(page, BIG);
  await page.locator('#zone').selectOption('park');
  await expect.poll(() => page.evaluate((i) => window.__merrick.treesOn(i), lot)).toBeGreaterThan(20);
  // no spot well inside the lot is far from a tree. 42.7 ft apart, as in the main park
  const far = await page.evaluate((i) => {
    const { P, trees } = window.__merrick,
      r = P[i].foot[0][0],
      [x0, x1, y0, y1] = [0, 1].flatMap((k) => [Math.min(...r.map((q) => q[k])), Math.max(...r.map((q) => q[k]))]),
      odd = ([x, y]) => r.reduce((o, [a, b], j) => { const [c, d] = r[(j + r.length - 1) % r.length]; return b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a ? !o : o; }, false),
      deep = ([x, y]) => [-1, 1].every((s) => odd([x + s * 43, y]) && odd([x, y + s * 43]));
    let n = 0;
    for (let x = x0; x <= x1; x += 10) for (let y = y0; y <= y1; y += 10) if (odd([x, y]) && deep([x, y]) && !trees.some((t) => Math.hypot(t[0] - x, t[1] - y) < 42.7)) n++;
    return n;
  }, lot);
  expect(far).toBe(0);
});

test('the main park turns off and on from the Display tab', async ({ page }) => {
  const sw = page.getByLabel('Main park', { exact: true }),
    gone = () => page.evaluate(() => window.__merrick.P.find((b) => b.main).name),
    lot = await lotAt(page, PARK),
    trees = () => page.evaluate((i) => window.__merrick.treesOn(i), lot),
    was = await trees();
  await tab(page, 'Display');
  await expect(sw).toBeChecked();
  expect(was).toBeGreaterThan(10);
  await sw.uncheck();
  await expect(sw).not.toBeChecked();
  await expect.poll(trees).toBe(0);
  // like any other lot now
  await tap(page, PARK);
  await expect(page.locator('#info .ihead h2')).toHaveText('Main park, cleared');
  await sw.check();
  await expect.poll(trees).toBe(was);
  await expect(page.locator('#info .ihead h2')).toHaveText('Main park');
  await button(page, 'Undo').click();
  await expect(sw).not.toBeChecked();
  expect(await gone()).toBe('Park');
});

test('the main park is protected until it is cleared on purpose, and comes back as it was', async ({ page }) => {
  const info = page.locator('#info'),
    was = await places(page),
    at = [480, -60];
  await page.locator('#look').click();
  let p = await spot(page, ...at);
  await tool(page, 'Building').click();
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#hint')).toContainText('The main park is protected.');
  expect(await places(page)).toEqual(was);
  await expect(info.locator('.ihead h2')).toHaveText('Main park');
  await expect(page.locator('#zone')).toHaveCount(0);
  // it asks first
  await page.locator('#parkOff').click();
  await expect(info).toContainText('Clear the main park?');
  await button(page, 'Keep it').click();
  await expect(page.locator('#parkOff')).toBeVisible();
  await expect(button(page, 'Undo')).toBeDisabled();
  await page.locator('#parkOff').click();
  await button(page, 'Clear it').click();
  await expect(info.locator('.ihead h2')).toHaveText('Main park, cleared');
  // now it is like any other lot
  await page.locator('#zone').selectOption('T3');
  await is(page, 'Building', 3);
  expect(await overEdge(page, await blockAt(page, at))).toBeLessThan(5);
  await button(page, 'Restore main park').click();
  await expect(info.locator('.ihead h2')).toHaveText('Main park');
  expect(await blockAt(page, at)).toBe(null);
  expect((await places(page)).slice(0, was.length)).toEqual(was);
  expect(PARK.length).toBe(2);
});

test('today is the same place to look at, and nothing in it can be changed', async ({ page }) => {
  const cam = () => page.evaluate(() => window.__merrick.cam()),
    was = [await places(page), await cam()];
  await tap(page, HOUSE);
  await tab(page, 'Today');
  await expect(page.locator('#now')).toContainText('57 downtown buildings. The tallest is 36 ft.');
  await expect(page.locator('#info')).toBeHidden();
  await expect(page.locator('#blocks')).toBeHidden();
  await page.mouse.click(500, 420);
  await page.keyboard.press('Delete');
  await expect(page.locator('#info')).toBeHidden();
  await expect(button(page, 'Undo')).toBeDisabled();
  await tab(page, 'Display');
  await expect(page.locator('#blocks')).toBeVisible();
  expect([await places(page), await cam()]).toEqual(was);
});

test('shows everything in white, without trees, lot lines or street names', async ({ page }) => {
  const id = await blockAt(page, DECK),
    fills = () => page.evaluate((i) => window.__merrick.fills(i), id),
    n = () => page.evaluate(() => window.__merrick.info().triangles),
    was = await n();
  await tab(page, 'Display');
  await button(page, 'White mass').click();
  expect(await fills()).toEqual(['#ffffff']);
  await expect(page.locator('#legend')).toContainText('Buildings and parking decks');
  await page.getByLabel('Trees').uncheck();
  await expect.poll(n).toBeLessThan(was - 1000);
  await page.getByLabel('Street names').uncheck();
  await expect(page.locator('#names .name', { hasText: 'Merrick Ave' })).toBeHidden();
  await expect(page.locator('#names .name.pin')).toBeVisible();
  await page.getByLabel('Lot lines').uncheck();
  await expect(page.getByLabel('Lot lines')).not.toBeChecked();
});

test('the parking lot west of Merrick Ave can be cut as a lot and built as homes, parking and homes', async ({ page }) => {
  const id = await lotAt(page, PINK),
    r = await page.evaluate((i) => window.__merrick.P[i].foot[0][0], id),
    ys = r.map((p) => p[1]),
    [y0, y1] = [Math.min(...ys), Math.max(...ys)],
    x = PINK[0] + 10;
  await tab(page, 'Zones');
  await page.locator('#look').click();
  for (let i = 0; i < 2; i++) await page.locator('#zout').click(); // clear of the bar with the tools
  await layer(page, 'Edit lots');
  await tool(page, 'Cut').click();
  for (const k of [0.3, 0.75]) {
    const [p, q] = [await spot(page, x, y0 + (y1 - y0) * k), await spot(page, x + 400, y0 + (y1 - y0) * k)];
    await drag(page, p, { x: p.x - (q.x - p.x) * 0.6, y: p.y }, 4);
    await page.mouse.up();
  }
  expect(await page.evaluate(() => window.__merrick.P.filter((b) => b.cell && b.cut && b.into === undefined).length)).toBeGreaterThanOrEqual(3);
  // the ends become T4, and the middle stays parking
  await tab(page, 'Zones');
  await page.locator('#panel .sw', { hasText: 'T4' }).click();
  for (const k of [0.12, 0.9]) {
    const p = await spot(page, x, y0 + (y1 - y0) * k);
    await page.mouse.click(p.x, p.y);
  }
  for (const [k, name, type, n] of [[0.12, 'Building', 'Building', 4], [0.5, 'Parking', 'Parking', 2], [0.9, 'Building', 'Building', 4]]) {
    if (await blockAt(page, [x, y0 + (y1 - y0) * k])) continue;
    await tool(page, name).click();
    const p = await spot(page, x, y0 + (y1 - y0) * k);
    await page.mouse.click(p.x, p.y);
    await is(page, type, n);
    expect(await overEdge(page, await page.evaluate(() => window.__merrick.sel))).toBeLessThan(5);
  }
});

test('looks straight down and back, and framing keeps looking down', async ({ page }) => {
  const cam = () => page.evaluate(() => { const c = window.__merrick.cam(); return c.pos.map((v, i) => v - c.target[i]); }),
    up = ([x, y, z]) => y / Math.hypot(x, y, z),
    start = await cam();
  await page.locator('#look').click();
  expect(up(await cam())).toBeGreaterThan(0.999);
  await center(page);
  expect(up(await cam())).toBeGreaterThan(0.999);
  await page.locator('#look').click();
  (await cam()).forEach((v, i) => expect(v).toBeCloseTo(start[i], 0));
});

test('orbit, zoom, perspective and framing work', async ({ page }) => {
  const cam = () => page.evaluate(() => window.__merrick.cam());
  const start = await cam();
  expect(start.iso).toBe(true);
  // a drag that starts on the street turns the view
  const street = await spot(page, -300, -495);
  await drag(page, street, { x: street.x + 120, y: street.y - 40 }, 4);
  await page.mouse.up();
  await expect.poll(async () => Math.abs((await cam()).pos[0] - start.pos[0])).toBeGreaterThan(100);
  expect(await page.evaluate(() => window.__merrick.sel)).toBeNull();
  // the view glides on after a turn. Framing it stops that
  await center(page);
  await page.evaluate(() => new Promise((r) => { let n = 8; const f = () => (n-- ? requestAnimationFrame(f) : r()); f(); }));
  (await cam()).pos.forEach((v, i) => expect(v).toBeCloseTo(start.pos[i], 0));
  await page.locator('#zin').click();
  expect((await cam()).zoom).toBeCloseTo(1.3);
  await page.locator('#cam').click();
  expect((await cam()).iso).toBe(false);
  await page.locator('#all').click();
  await page.locator('#cam').click();
  expect((await cam()).iso).toBe(true);
});

for (const [name, width, height] of [['laptop', 1440, 800], ['iPad', 1024, 768], ['phone', 390, 844]]) {
  test(`fits a ${name} without sideways scroll, station label in view`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await reload(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    for (const t of ['Zones', 'Display', 'Today', 'Build']) {
      await tab(page, t);
      await center(page);
      if (t === 'Today') continue; // it has no tools
      const bar = await page.locator('#blocks').boundingBox();
      expect(bar.x).toBeGreaterThanOrEqual(0);
      expect(bar.x + bar.width).toBeLessThanOrEqual(width);
      expect(bar.height).toBeLessThan(150);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    // the label goes along with the view a frame later
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
    const pin = await page.locator('#names .name.pin').boundingBox();
    const right = width > 760 ? (await page.locator('#panel').boundingBox()).x : width;
    expect(pin.x).toBeGreaterThan(0);
    expect(pin.x + pin.width).toBeLessThan(right);
  });
}

test('on a phone, what is picked can still be taken hold of between its handles', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await center(page);
  for (const what of [BIG, DECK]) {
    const id = await tap(page, what),
      p = await roof(page, id);
    await expect(button(page, 'Stretch the east side')).toBeVisible();
    for (const [dx, dy] of [[0, 0], [10, 0], [-10, 0], [0, 10]]) expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).tagName, [p.x + dx, p.y + dy])).toBe('CANVAS');
  }
});

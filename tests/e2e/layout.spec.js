// The tool cards, the card of what is picked, the panel and the view, and the objects that came with them.
import { block, blockAt, button, covers, DECK, drag, expect, HOUSE, is, layer, lotAt, masses, opts, places, reload, roof, SLANTED, spot, tab, tap, tapId, test, tool, turnInto } from './helpers.js';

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
  // side by side
  expect([objects.x, objects.y]).toEqual([tools.x + tools.width + 12, tools.y]);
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
    ['#around', [676, 12, 136, 68]],
    ['#rail', [12, 760, 320, 128]],
    ['#panel', [1028, 12, 320, 734]],
    ['#time', [1028, 758, 320, 130]],
  ]) expect(await at(s), s).toEqual(want);
  await expect(page.locator('#blocks h2')).toHaveCount(0);
  for (const s of ['#blocks', '#rail']) for (const b of await page.locator(`${s} button`).all()) expect((await b.boundingBox()).width).toBe(76);
  for (const b of await page.locator('#blocks svg, #rail svg').all()) expect(await b.evaluate((e) => [e.getBoundingClientRect().width, e.getBoundingClientRect().height])).toEqual([22, 22]);
});

test('the options of a tool open under it, as they are drawn, and what is picked moves down', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 900 });
  const at = async (s) => Object.values(await box(page, s)).map((v) => Math.round(v)),
    [modify, objects] = ['#blocks .tools:first-child', '#blocks .tools:last-child'];
  await tapId(page, await blockAt(page, DECK));
  expect((await at('#info'))[1]).toBe(92);
  await tool(page, 'Cut').click();
  expect(await at(modify)).toEqual([12, 12, 320, 121]);
  expect(await at(objects)).toEqual([344, 12, 320, 68]);
  expect((await at('#info'))[1]).toBe(145);
  await expect(hint(page)).toBeHidden(); // nothing in the middle of the view
  await expect(opts(page)).toContainText('Tap a building to cut it');
  const ways = opts(page).getByRole('group', { name: 'Way to cut' }).getByRole('button');
  await expect(ways).toHaveCount(3);
  for (const [i, [name, on]] of [['Straight across', true], ['The other way', false], ['At an angle', false]].entries()) {
    await expect(ways.nth(i)).toHaveAccessibleName(name);
    await expect(ways.nth(i)).toHaveAttribute('aria-pressed', `${on}`);
    expect(Object.values(await ways.nth(i).boundingBox()).map((v) => Math.round(v))).toEqual([196 + i * 44, 89, 40, 36]);
  }
  // the card with the objects opens over the map, so what is picked stays where it is
  for (const [name, says, list] of [['Park', 'Tap a lot to make it a park', ['Grass', 'Path', 'Trees', 'Full layout']], ['Building', 'Tap a lot for the building', ['Fill lot', 'Straight box']], ['Parking', 'Tap a lot for the parking', ['Fill lot', 'Straight box']], ['Label', 'Tap a place to name it', []]]) {
    await tool(page, name).click();
    expect(await at(objects), name).toEqual([344, 12, 320, 121]);
    expect(await at(modify), name).toEqual([12, 12, 320, 68]);
    expect((await at('#info'))[1], name).toBe(92);
    await expect(opts(page)).toContainText(says);
    for (const b of list) await expect(opts(page).getByRole('button', { name: b, exact: true })).toBeVisible();
  }
  for (const [name, says] of [['Merge', 'Tap the first building'], ['Erase', 'Tap a building or a park to erase it']]) {
    await tool(page, name).click();
    await expect(opts(page)).toContainText(says);
    await expect(opts(page)).toHaveCount(1);
  }
  await page.keyboard.press('Escape');
  await expect(opts(page)).toHaveCount(0);
  expect(await at(modify)).toEqual([12, 12, 320, 68]);
});

test('the cards with tools stand one under the other in a window of 1200 px or less', async ({ page }) => {
  await tapId(page, await blockAt(page, DECK));
  const at = async (s) => Object.values(await box(page, s)).map((v) => Math.round(v)),
    is = async (width, cards) => {
      await page.setViewportSize({ width, height: 800 });
      await expect.poll(async () => [await at('#blocks .tools:first-child'), await at('#blocks .tools:last-child'), (await at('#info'))[1]], `${width}`).toEqual(cards);
    };
  await is(1201, [[12, 12, 320, 68], [344, 12, 320, 68], 92]);
  await is(1200, [[12, 12, 320, 68], [12, 92, 320, 68], 172]);
  // and what is picked moves down for the options of both
  await tool(page, 'Cut').click();
  await is(1200, [[12, 12, 320, 121], [12, 145, 320, 68], 225]);
  await tool(page, 'Building').click();
  await is(1200, [[12, 12, 320, 68], [12, 92, 320, 121], 225]);
  await is(1201, [[12, 12, 320, 68], [344, 12, 320, 121], 92]);
});

test('the options of a tool fit on every window, and cover nothing', async ({ page }) => {
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    for (const name of ['Cut', 'Building', 'Park']) {
      await tool(page, name).click();
      await expect(async () => {
        const row = await opts(page).boundingBox();
        expect(row.x, `${name} ${width}`).toBeGreaterThanOrEqual(0);
        expect(row.x + row.width, `${name} ${width}`).toBeLessThanOrEqual(width);
        for (const s of ['#rail', '#panel', '#time', '#legend', '#around']) expect(over(row, await box(page, s)), `${name} ${width} ${s}`).toBe(false);
        for (const t of await page.locator('#blocks [data-tool]').all()) expect(over(row, await t.boundingBox()), `${name} ${width} tools`).toBe(false);
        // all of it can be read
        expect(await opts(page).evaluate((e) => [e.scrollWidth - e.clientWidth, e.scrollHeight - e.clientHeight]), `${name} ${width}`).toEqual([0, 0]);
      }).toPass({ timeout: 3000 });
    }
  }
});

test('the Build tab says what is built on, and has no tools of its own for buildings and parks', async ({ page }) => {
  const heads = page.locator('#panel h3');
  await expect(heads.first()).toHaveText('Build target');
  await expect(page.locator('#panel')).not.toContainText('Divide building');
  await expect(page.locator('#panel')).not.toContainText('park features');
  // lots are still cut into equal parts here
  await layer(page, 'Edit lots');
  await expect(page.locator('#tools')).toContainText('Cut the lot into');
});

const SIZES = [[1920, 1080], [1440, 900], [1440, 800], [1280, 720], [1201, 700], [1200, 700], [1110, 700], [1100, 760], [1024, 768], [961, 700], [960, 700], [900, 700], [896, 640], [800, 600], [768, 1024], [390, 844], [360, 740]];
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
  // it says what to do, and what it starts with. The rest is in the design of the park
  await expect(opts(page)).toContainText('Tap a lot to make it a park');
  const starts = opts(page).getByRole('group', { name: 'What a park starts with' }).getByRole('button');
  await expect(starts).toHaveCount(4);
  await expect(opts(page).getByRole('button', { name: 'Full layout', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.click(p.x, p.y);
  await expect(tool(page, 'Select')).toHaveAttribute('aria-pressed', 'true');
  await expect(title(page)).toHaveText('Park, 51 Smith St, 11566');
  await expect(opts(page)).toHaveCount(0);
  await expect(page.locator('#type')).toHaveValue('park');
  expect(await masses(page)).toBe(n - 1);
  expect(await parks(page)).toContain(lot);
  await expect.poll(() => page.evaluate((i) => window.__merrick.treesOn(i), lot)).toBeGreaterThan(0);
  await reload(page);
  expect(await parks(page)).toContain(lot);
  await tapId(page, lot);
  await page.locator('#clearPark').click();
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
  await turnInto(page, 'Park');
  await expect(title(page)).toHaveText('Park');
  await turnInto(page, 'Building');
  await is(page, 'Building', 3);
  await turnInto(page, 'Parking');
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
  const less = page.locator('#less'),
    id = await page.evaluate(() => window.__merrick.sel),
    floors = (await block(page, id)).floors;
  await less.scrollIntoViewIfNeeded();
  const was = await top();
  expect(was).toBeGreaterThan(0);
  await less.click();
  expect((await block(page, id)).floors).toBe(floors - 1);
  expect(await top()).toBe(was);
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

test('the card has a menu for the type, and the address or the street of a building', async ({ page }) => {
  await tap(page, HOUSE);
  const head = page.locator('#info .body h3').first();
  await expect(head).toHaveText('Modify object');
  expect((await head.boundingBox()).y).toBeLessThan((await box(page, '#type')).y);
  const type = page.getByLabel('Type', { exact: true });
  await expect(type).toHaveValue('building');
  await expect(type.locator('option')).toHaveText(['Building', 'Single family home', 'Parking', 'Park']);
  // the address its lot has today
  await expect(title(page)).toHaveText('51 Smith St, 11566');
  await page.keyboard.press('Escape');
  // this one has none, so it is called after its street
  await tap(page, [60, 600]);
  await expect(title(page)).toHaveText('Merrick Ave');
  await turnInto(page, 'Park');
  await expect(title(page)).toHaveText('Park, Merrick Ave');
});

test('a park is one of four types, each with things of its own, and Undo goes back to the building', async ({ page }) => {
  const lot = await lotAt(page, WIDE),
    was = await places(page),
    now = () => page.evaluate((i) => { const { kind, trees = true, paths = false, benches = false, fountain = false, gazebo = false } = window.__merrick.P[i]; return [kind, trees, paths, benches, !!fountain, !!gazebo]; }, lot);
  await tap(page, WIDE);
  for (const [type, has] of [['Park', [true, true, true, true, true]], ['Plaza', [true, true, true, true, false]], ['Arboretum', [true, true, true, false, true]], ['Trails', [true, true, true, false, false]]]) {
    await turnInto(page, type);
    await expect(page.locator('#type')).toHaveValue('park');
    await expect(page.locator('#parkType')).toHaveValue(type.toLowerCase());
    await expect(title(page)).toHaveText(`${type}, 69 Merrick Ave, 11566`);
    const [kind, ...is] = await now();
    expect(kind).toBe(type.toLowerCase());
    // a small park has a fountain or a gazebo
    if (type === 'Park') expect(is.slice(0, 3)).toEqual([true, true, true]), expect(is[3] || is[4]).toBe(true);
    else expect(is, type).toEqual(has);
    await expect.poll(() => page.evaluate((i) => window.__merrick.treesOn(i), lot)).toBeGreaterThan(0);
  }
  await reload(page);
  expect((await now())[0]).toBe('trails');
  while (await button(page, 'Undo').isEnabled()) await button(page, 'Undo').click();
  expect(await places(page)).toEqual(was);
});

test('a cut at an angle goes between two taps', async ({ page }) => {
  const id = await blockAt(page, HOUSE),
    n = await masses(page);
  await page.locator('#look').click();
  const p = await roof(page, id);
  await tool(page, 'Cut').click();
  await button(page, 'At an angle').click();
  await expect(opts(page)).toContainText('Tap where the cut starts');
  await page.mouse.click(p.x - 6, p.y - 12);
  await expect(opts(page)).toContainText('Tap where the cut ends');
  expect(await masses(page)).toBe(n);
  await page.mouse.move(p.x + 6, p.y + 12);
  await expect(page.locator('#tag')).toContainText('Cut the building');
  await page.mouse.click(p.x + 6, p.y + 12);
  await expect.poll(() => masses(page)).toBe(n + 1);
  await expect(opts(page)).toContainText('Tap where the cut starts');
  // the wall between the two runs that way: neither along the building nor across it
  const slant = await page.evaluate((i) => {
    const r = window.__merrick.P[i].layers[0].polys[0][0], ways = r.map((a, k) => { const b = r[(k + 1) % r.length]; return [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.atan2(b[1] - a[1], b[0] - a[0])]; }).filter(([l]) => l > 5).map(([, w]) => w);
    return Math.max(...ways.map((w) => Math.abs(((w - ways[0]) * 180) / Math.PI) % 90).map((d) => Math.min(d, 90 - d)));
  }, id);
  expect(slant).toBeGreaterThan(8);
  // Escape lets go of the first point, and then of the tool
  await page.mouse.click(p.x - 6, p.y - 12);
  await page.keyboard.press('Escape');
  await expect(opts(page)).toContainText('Tap where the cut starts');
  await page.keyboard.press('Escape');
  await expect(tool(page, 'Select')).toHaveAttribute('aria-pressed', 'true');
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
  await turnInto(page, 'Parking');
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

test('commercial lots and parking have the numbers of the user, in gray, and T2 has none until they are typed', async ({ page }) => {
  const rule = (n) => page.getByLabel(n, { exact: true });
  await tab(page, 'Zones');
  for (const [n, v] of [['Least floors in Commercial', '1'], ['Most floors in Commercial', '8'], ['Floors of a new building in Commercial', '2'], ['Least levels of parking', '0'], ['Most levels of parking', '6']]) {
    await expect(rule(n)).toHaveValue('');
    await expect(rule(n)).toHaveAttribute('placeholder', v);
  }
  for (const n of ['Least floors in T2, single family', 'Most floors in T2, single family', 'Floors of a new building in T2, single family']) {
    await expect(rule(n)).toBeEnabled();
    await expect(rule(n)).toHaveValue('');
  }
  // a building that is put on a commercial lot starts with two, and stops at eight
  await tap(page, HOUSE);
  await page.locator('#zone').selectOption('commercial');
  if (await page.locator('#type').inputValue() !== 'building') await turnInto(page, 'Building');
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
  await page.locator('#more').focus();
  await page.keyboard.press('ControlOrMeta+z');
  await is(page, 'Building', 3);
});

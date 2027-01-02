import { describe, expect, it } from 'vitest';
import data from '../../src/data/design.json';
import { minus, polyArea } from '../../src/layout/clip.js';
import { readBoard } from '../../src/layout/design.js';
import { opening, show } from '../../src/layout/board.js';
import { inside } from '../../src/layout/edits.js';
import { balconiesOf, baysOf, frontKind, FULL, rimOf, shopsOf, shopStyle, STYLE_GROUPS, styleOf, STYLES } from '../../src/look/facade.js';
import { PATTERNS } from '../../src/look/panes.js';
import { PALETTE, TOWN } from '../../src/look/palette.js';

const box = (w, d) => [[0, 0], [w, 0], [w, d], [0, d]]; // prettier-ignore
const { bay, window: win, shop, deck } = STYLES.common;
const { P } = show(opening(readBoard(data)));
const blocks = P.filter((b) => !b.cell && b.into === undefined && !b.lot);

describe('the windows of a wall', () => {
  it('are spaced evenly, a whole number of them, close to the spacing of the style', () => {
    for (const [from, to, ft] of baysOf(box(10 * bay, 4.3 * bay), STYLES.common)) {
      expect(from).toBe(0);
      expect(Number.isInteger(to)).toBe(true);
      expect(Math.abs(ft - bay)).toBeLessThan(0.1 * bay);
    }
    expect(baysOf(box(10 * bay, 4.3 * bay), STYLES.common).map((b) => b[1])).toEqual([10, 4, 10, 4]);
  });

  it('run on over a straight wall that is stored in pieces', () => {
    const whole = baysOf(box(100, 40), STYLES.common),
      // the same box, with two more points on its first side, starting in the middle of that side
      cut = baysOf([[30, 0], [71, 0], [100, 0], [100, 40], [0, 40], [0, 0]], STYLES.common); // prettier-ignore
    expect(cut[0][2]).toBeCloseTo(whole[0][2], 6);
    expect(cut[5][0]).toBe(0);
    expect(cut[5][1]).toBeCloseTo(cut[0][0], 6);
    expect(cut[0][1]).toBeCloseTo(cut[1][0], 6);
    expect(cut[1][1]).toBeCloseTo(whole[0][1], 6);
  });

  it('are left out where a wall is too short for one', () => {
    const [long, short] = baysOf(box(60, win.w + 1), STYLES.common);
    expect(long[1]).toBeGreaterThan(0);
    expect(short).toEqual([0, 0, 0]);
  });

  it('fit between the floors of every block, with wall left beside each', () => {
    expect(blocks.length).toBe(149);
    for (const b of blocks.filter((m) => !m.deck))
      for (const l of b.layers) {
        expect(win.sill + win.h, b.name).toBeLessThan(l.y1 - l.y0);
        for (const p of l.polys) for (const r of p) for (const [, n, ft] of baysOf(r, STYLES[styleOf(b)])) if (n) expect(ft).toBeGreaterThan(win.w);
      }
  });
});

// with the building on the left of every side, as shopsOf wants it
const around = (poly) => poly.map((r, h) => (r.reduce((a, [x, y], i) => a + x * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * y, 0) > 0 === (h === 0) ? r : [...r].reverse()));
describe('the shops on the ground floor', () => {
  it('have a door for every few windows, each under a window of the floor above', () => {
    const [front, side] = shopsOf(box(12 * bay, 3 * bay), STYLES.common);
    expect(front.openings).toHaveLength(12);
    expect(front.openings.filter((o) => o.door)).toHaveLength(12 / shop.every);
    expect(side.openings.map((o) => o.door)).toEqual([false, true, false]);
    for (const { from, to, door } of front.openings) if (door) expect(((from + to) / 2 / bay) % 1).toBeCloseTo(0.5, 6);
  });

  it('leave front wall between all openings and at both ends', () => {
    for (const { l, openings } of shopsOf(box(70, 43), STYLES.common)) {
      const solid = [...openings, { from: l }].map((o, i) => o.from - (openings[i - 1]?.to ?? 0));
      for (const w of solid) expect(w).toBeGreaterThan(shop.pier - 0.001);
    }
  });

  it('do not run into each other around a corner, however sharp it is', () => {
    const sharp = [[0, 0], [90, 0], [0, 60]], // prettier-ignore
      dent = [[0, 0], [80, 0], [80, 40], [40, 40], [40, 80], [0, 80]]; // prettier-ignore
    for (const ring of [box(50, 50), sharp, dent]) {
      const holes = shopsOf(ring, STYLES.common).flatMap(({ at, openings }) => openings.map(({ from, to }) => [[at(from, 0), at(to, 0), at(to, shop.deep), at(from, shop.deep)]]));
      expect(holes.length).toBeGreaterThan(3);
      const all = holes.reduce((a, p) => a + polyArea(p), 0);
      // no hole lies over another one, and none goes past the outline
      expect(holes.reduce((a, h, i) => a - minus([h], holes.filter((_, k) => k !== i), true).reduce((b, p) => b + polyArea(p), 0), all)).toBeCloseTo(0, 3);
      // clip.js rounds to a tenth of a ft, so a slanted wall leaves a hair
      expect(minus(holes, [[ring]], true).reduce((a, p) => a + polyArea(p), 0)).toBeLessThan(0.2);
    }
  });

  it('stay inside the outline of every block, and nearly every block has a door', () => {
    let doors = 0;
    const shops = blocks.filter((b) => !b.deck);
    for (const b of shops) {
      const l = b.layers[0],
        walls = l.polys.flatMap((p) => around(p).flatMap((r) => shopsOf(r, STYLES[styleOf(b)])));
      doors += walls.some((w) => w.openings.some((o) => o.door));
      for (const { at, openings } of walls)
        for (const { from, to } of openings) {
          expect(to - from).toBeGreaterThan(3);
          const mid = at((from + to) / 2, shop.deep);
          expect(l.polys.some((p) => inside(p, mid)), b.name).toBe(true);
        }
      // a door and the glass above it fit under the wall that carries the next floor
      expect(shop.tall + 1).toBeLessThan(l.y1 - l.y0 - shop.head - 0.8);
    }
    expect(doors).toBe(shops.length);
  });

  it('are left out where the building is thinner than a ledge', () => {
    const fin = [[0, 0], [100, 0], [100, 40], [60, 40], [60, 90], [59.9, 90], [59.9, 40], [0, 40]], // prettier-ignore
      open = shopsOf(fin, STYLES.common).map((w) => w.openings.length);
    expect(open.slice(3, 6)).toEqual([0, 0, 0]);
    expect(open[0]).toBeGreaterThan(5);
  });

  it('have a ledge at the height and the depth of a bench', () => {
    expect(shop.seat).toBe(1.5);
    expect(shop.deep).toBe(1.5);
  });
});

describe('the low walls of a parking deck', () => {
  it('stand on the inside of the edge, all the way round, and never past it', () => {
    for (const poly of [[box(200, 120)], [[[0, 0], [90, 0], [90, 50], [40, 50], [40, 100], [0, 130]]]]) {
      const parts = rimOf(poly, deck.thick).map((r) => [r]),
        r = poly[0],
        round = r.reduce((a, p, i) => a + Math.hypot(r[(i + 1) % r.length][0] - p[0], r[(i + 1) % r.length][1] - p[1]), 0);
      expect(parts).toHaveLength(r.length);
      expect(minus(parts, [poly], true).reduce((a, p) => a + polyArea(p), 0)).toBeLessThan(0.01);
      expect(parts.reduce((a, p) => a + polyArea(p), 0) / (round * deck.thick)).toBeCloseTo(1, 1);
    }
  });

  it('go around a courtyard too, on the side of the parking', () => {
    const hole = [[60, 40], [60, 80], [140, 80], [140, 40]], // prettier-ignore
      poly = [box(200, 120), hole],
      parts = rimOf(poly, deck.thick).map((r) => [r]);
    expect(parts).toHaveLength(8);
    expect(minus(parts, [poly], true).reduce((a, p) => a + polyArea(p), 0)).toBeLessThan(0.01);
  });

  it('leave the way open above them on every deck, below the slab of the next level', () => {
    for (const b of blocks.filter((m) => m.deck)) for (const l of b.layers.slice(1)) expect(l.y0 + deck.base).toBeLessThan(l.y1 - deck.slab - 3);
  });
});

it('every block has the common style until one is picked for it', () => {
  for (const b of blocks) expect(STYLES[styleOf(b)]).toBe(STYLES.common);
});

describe('the styles', () => {
  it('are in the menu once each, in groups, with a name of their own and colors in both looks', () => {
    const listed = STYLE_GROUPS.flatMap(([, l]) => l);
    expect([...listed].sort()).toEqual(Object.keys(STYLES).sort());
    expect(STYLE_GROUPS.map(([name]) => name)).toEqual(['Brick, plaster and wood', 'Glass', 'Stucco']);
    expect(['common', 'townhouses', 'office', 'apartments', 'stucco', 'modern'].map((k) => STYLES[k].name)).toEqual(['Common', 'Townhouses', 'Glass', 'Balconies', 'Stucco', 'Modern brick']);
    expect(new Set(listed.map((k) => STYLES[k].name)).size).toBe(listed.length);
    for (const s of Object.values(STYLES)) for (const colors of [PALETTE, TOWN]) expect(colors[s.colors], s.name).toBeTruthy();
    // the name of a material is made of it
    for (const k of listed) expect(k).toMatch(/^[a-z]+$/);
  });

  it('have glass in five patterns with the same bays and shops, and stucco in seven colors with the same windows', () => {
    const glass = STYLE_GROUPS[1][1].map((k) => STYLES[k]),
      stucco = STYLE_GROUPS[2][1].map((k) => STYLES[k]);
    expect(glass.map((s) => s.pattern)).toEqual(PATTERNS);
    for (const s of glass) expect([s.bay, s.window.w, s.shop, s.use]).toEqual([STYLES.office.bay, FULL, STYLES.office.shop, 'offices']);
    expect(stucco).toHaveLength(8);
    for (const s of stucco) expect([s.bay, s.window, s.shop, s.use]).toEqual([STYLES.stucco.bay, STYLES.stucco.window, STYLES.stucco.shop, 'homes']);
    // one color each, where the plain one takes turns
    for (const s of stucco.slice(1)) expect([PALETTE[s.colors].length, TOWN[s.colors].length]).toEqual([1, 1]);
  });

  it('are the own one of a building, and common for parking or a name it does not know', () => {
    expect(styleOf({ style: 'office' })).toBe('office');
    for (const b of [{}, { style: 'castle' }, { style: 'toString' }, { style: 'office', deck: true }, { style: 'office', lot: true }]) expect(styleOf(b)).toBe('common');
  });

  it('give townhouses two windows for each house front, or one where only one fits', () => {
    const t = STYLES.townhouses,
      front = t.bay * t.window.pair;
    expect(t.window.pair).toBe(2);
    expect(baysOf(box(5 * front + 3, 2 * front), t).map((b) => b[1])).toEqual([10, 4, 10, 4]);
    expect(baysOf(box(0.4 * front, 3 * front), t).map((b) => b[1])).toEqual([1, 6, 1, 6]);
  });

  it('give townhouses a shop with a door under each house front', () => {
    const t = STYLES.townhouses,
      [wall] = shopsOf(box(6 * t.bay * t.window.pair, 40), t),
      doors = wall.openings.filter((o) => o.door);
    expect(doors).toHaveLength(6);
    doors.forEach(({ from, to }, j) => expect(Math.floor((from + to) / 2 / wall.ft / t.window.pair)).toBe(j));
  });

  it('let the glass of an office fill its bays, and give apartments no shops', () => {
    const o = STYLES.office;
    expect([o.window.w, o.window.h, o.window.sills, o.shop.seat]).toEqual([FULL, FULL, 0, 0]);
    expect(baysOf(box(100, 40), o).map((b) => b[1])).toEqual([10, 4, 10, 4]);
    // its doors are as wide as the glass beside them
    const [wall] = shopsOf(box(100, 40), o),
      wide = (x) => Math.round((x.to - x.from) * 100);
    expect(wall.openings.filter((x) => x.door)).toHaveLength(3);
    expect(new Set(wall.openings.slice(1, -1).map(wide)).size).toBe(1);
    expect(STYLES.apartments.shop).toBeNull();
    expect(STYLES.apartments.window).toBe(STYLES.common.window);
  });
});

describe('the front of a floor', () => {
  const b = { id: 0, zone: 'T4' },
    low = { y0: 0 },
    up = { y0: 14 };

  it('goes with its use, and without one it is as before', () => {
    expect([frontKind(b, low), frontKind(b, up)]).toEqual(['shops', 'windows']);
    expect(frontKind({ ...b, up: 24 }, low)).toBe('windows'); // on the roof of a deck
    expect(frontKind({ ...b, style: 'apartments' }, low)).toBe('windows');
    for (const l of [low, up]) {
      for (const use of ['homes', 'offices']) expect(frontKind(b, { ...l, use })).toBe('windows');
      expect(frontKind(b, { ...l, use: 'parking' })).toBe('parking');
    }
    expect(frontKind(b, { ...low, use: 'shops' })).toBe('shops');
    // no door opens in the air
    expect(frontKind(b, { ...up, use: 'shops' })).toBe('store');
    expect(frontKind({ ...b, up: 24 }, { ...low, use: 'shops' })).toBe('store');
  });

  it('has the shops of the common style where a type has none of its own', () => {
    for (const k in STYLES) expect(shopStyle(k).shop).toBe(STYLES[k].shop ?? STYLES.common.shop);
    expect(shopStyle('apartments').window).toBe(STYLES.apartments.window);
    // the same one each time, as shapes are kept by it
    expect(shopStyle('apartments')).toBe(shopStyle('apartments'));
    expect(shopStyle('office')).toBe(STYLES.office);
  });

  it('has no doors upstairs, and a window in the place of each', () => {
    const ring = [[0, 0], [90, 0], [90, 60], [0, 60]],
      [street, above] = [true, false].map((doors) => shopsOf(ring, STYLES.common, doors));
    expect(street.flatMap((w) => w.openings).some((o) => o.door)).toBe(true);
    expect(above.flatMap((w) => w.openings).some((o) => o.door)).toBe(false);
    above.forEach((w, i) => expect(w.openings.length).toBeGreaterThanOrEqual(street[i].openings.length));
  });

  it('has no balconies on a parking floor, and none over shops unless they are asked for', () => {
    const flats = { ...b, style: 'apartments' };
    expect(balconiesOf(flats, up)).toBe(1);
    expect(balconiesOf(flats, { ...up, use: 'homes' })).toBe(1);
    expect(balconiesOf(flats, { ...up, use: 'shops' })).toBe(0);
    expect(balconiesOf(flats, { ...up, use: 'shops', balcony: 2 })).toBe(1);
    expect(balconiesOf(flats, { ...up, use: 'parking', balcony: 2 })).toBe(0);
  });
});

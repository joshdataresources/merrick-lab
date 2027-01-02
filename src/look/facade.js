// The faces of the blocks in the Render look: every setting of the windows, the shops and the edges of parking, and where
// they go on a wall. Colors are in palette.js, the windows are drawn in skins.js, and the shops are built in scene/shops.js.

import { MOST_PARKING } from '../rules/zones.js';

/** For a window as wide as the space from one to the next, or as tall as its floor lets it be. */
export const FULL = 1000;

const common = {
  name: 'Common',
  use: 'homes', // what the floors of a building in this style are for until its use is picked, other than shops on the ground floor: homes or offices
  colors: 'facades', // in palette.js. Buildings take turns with them
  bay: 11, // from the middle of one window to the next. A wall stretches it a little, so its windows come out even
  window: {
    w: 5.5,
    sill: 2.7, // from the floor up to the window
    h: 6, // of the window. It stays below the next floor
    set: 0.9, // how far the glass is behind the wall
    frame: 0.28,
    panes: 2, // side by side
    blinds: 0.3, // the share of windows with a blind partly down
    sills: 0.35, // how far the stone sill under a window reaches past it on each side. 0 for none
  },
  balcony: { every: 3, deep: 4, floor: 1 }, // one at every third window from the second floor up. A look, as the plan does not say. every 0 for none
  shop: {
    every: 3, // windows of the floor above. One shop for each so many, with one door
    pier: 2.2, // the wall between two openings, at least
    seat: 1.5, // the top of the ledge under a window, above the sidewalk. High enough to sit on. 0 for no ledge
    deep: 1.5, // how deep the ledge is, and how far the glass and the doors are behind the wall
    cap: 0.3, // how thick the stone of the ledge is
    lip: 0.15, // how far the wall under it stands back
    head: 2.8, // the wall left above the openings
    lintel: 0.7, // the stone beam at the bottom of that wall
    door: 6, // the width of a door with two leaves. FULL for doors as wide as their opening
    tall: 7.6, // the height of a door. A bar runs through the windows at the same height
    frame: 0.22,
    glassDoors: false, // doors of glass, or of wood
  },
  // what is in the openings of a parking floor in place of glass. every and wide: of its bars, or of its panes and the gaps between them
  park: { fill: 'grille', every: 0.4, wide: 0.1 },
  deck: {
    slab: 3,
    post: 3.5,
    grid: 36, // between posts
    base: 3.5, // the solid wall around every level, and around the cars on a roof, so no headlight shines out. A look, not a rule
    thick: 0.7,
    curb: 0.98, // how high the edge of its ground is, over the lot
  },
};

/** Blades that lie one over the other between the base of a level and the next floor. The outer edge is low and the inner one is high, as much as from one blade to the next and a bit over: air gets through, and from the street one sees no more than the ceiling. In ft. */
export const BLADES = { every: 0.7, deep: 1, thick: 0.06, over: 0.08 };
/**
 * What parking has around its levels. In ft, and a look. The slabs step back by deep to make room, so no deck gets wider. All of
 * it is there to hide the cars from the sidewalk, on the ground level too, other than at the one opening where they drive in
 * (layout/gate.js). Air still gets in and exhaust gets out: at least 20% of each level is open, counted at the narrowest gap that
 * the air passes. Tests check both. frame: what is around the opening.
 */
export const FACADES = {
  // like the fronts of the buildings beside it: brick posts from the ground up, brick over the edge of each floor, and blades between
  brick: { name: 'Brick', deep: 1.6, bay: 18, pier: 3, back: 0.35, cap: 0.4, screen: 0.5, frame: 'deckbrick' }, // back: how far the brick over a floor is behind the posts. cap: the stone on it. screen: how far in the blades start
  // each fin goes in on a slant and back again, so there is no straight way between two of them
  fins: { name: 'Wood fins', deep: 2.2, bay: 1, thick: 0.18, post: 1.2, joint: 0.15, group: 8, frame: 'deckfin-b' }, // joint: the shadow at each floor line. group: fins of one shade
  plants: { name: 'Plants', deep: 1.9, bay: 12, box: 0.6, front: 0.6, screen: 0.9, climb: [0, 0.3, 0.45], leaves: 2.1, frame: 'deckplanter' }, // box: how far a planter sticks up over the floor. climb: how much of the blades behind them the plants cover, one bay after another. leaves: for each sq ft
  // two sheets, one behind the other, and the slots of one are in front of the metal of the other
  panels: { name: 'Metal panels', deep: 1.6, bay: 5, fold: 1, gap: 0.04, back: 0.3, slot: { every: 0.6, open: 0.49, rim: 0.1 }, turn: [0.5, 0.42], frame: 'deckrail' }, // back: from one sheet to the other. turn: how much of a slot the one behind is moved, on the ground and above it, where one looks up from the street. open: the share of slots in each. rim: metal at both ends of a slot
  // the wall of a building goes on around the parking as columns and beams, with wide openings full of slats: the building that
  // the parking is in, or for a deck the closest one on its block. bays: windows from one column to the next. head: the beam
  // over an opening. back: how far the wall under it is behind the columns. sill: the stone on that, where the windows have some.
  // set: how far in the slats start. out: how far the frame around the way in stands out from the wall
  match: { name: 'Match building', deep: 1.7, bays: 2, post: 2.6, head: 1.8, back: 0.35, sill: 0.35, set: 0.6, out: 0.35, slat: { every: 0.75, deep: 1.1, thick: 0.1 } },
  neighbors: { name: 'Match neighbors' },
  // boards in front of every level, as wide and as far apart as they are picked. One can look in between them, over the solid wall.
  // board: how thick they are. back: how far behind them that wall is. rail: what holds them, every so many ft. band: how far in the edge of a floor is that shows between them
  slats: { name: 'Slats', deep: 1.3, board: 0.22, band: 0.45, back: 0.7, post: 0.5, bay: 12, frame: 'deckrail' },
  // how matching parking was drawn before it had slats: the windows of the building with a screen in each. Boards that were
  // saved with it keep it until a style is picked there
  windows: { name: 'Earlier match', deep: 0.7, out: 0.35 },
};
FACADES.plants.grown = FACADES.plants.climb.reduce((a, v) => a + v, 0) / FACADES.plants.climb.length;

/**
 * The slats of matching parking: how many degrees they are turned, from lying flat to standing up. Each one goes in on a slant and
 * back again, by as much as from one to the next, so no straight line gets between two of them, whichever way they are turned.
 */
export const SLATS = { horizontal: { name: 'Horizontal', turn: 0 }, vertical: { name: 'Vertical', turn: 90 }, angled: { name: 'Angled', turn: 45 } };
/** The ones that new parking has. */
export const SLAT = 'horizontal';
/** How wide the slats are and how far apart, in inches, and what new ones have. Any parking can have them, a whole deck or what is in a building. */
export const SLAT_WIDTHS = [2, 4, 6, 8, 12, 18, 24],
  SLAT_GAPS = [2, 4, 6, 8, 12, 18, 24],
  SLAT_SIZE = { wide: 6, gap: 6 };
/** What slats are made of (the user, 2027-01-02), by the name of their surface. Until one is picked, a facade of slats is wood, and the ones of matching parking have a gray of their own. */
export const SLAT_STUFF = { wood: { name: 'Wood', surface: 'deckfin' }, light: { name: 'Light metal', surface: 'deckslat-light' }, dark: { name: 'Dark metal', surface: 'deckslat-dark' } };
/** How many ft of each floor show between the slats of a facade, and what a new one has. With 0 they go up in one piece. A board from before there was a choice has that too. */
export const SLAT_SHOWS = [0, 1, 2, 3, 4, 6],
  SLAT_SHOW = 2;
/** All that is picked for the slats of some parking. */
export const SLAT_LOOKS = ['slats', 'slatWide', 'slatGap', 'slatOf', 'slatShow'];
/** The size of the slats of some parking, or nothing for the usual ones of matching parking, which go in on a slant and hide what is behind them. always: a facade of slats has a size of its own from the start. */
export const slatSize = ({ slatWide, slatGap }, always) => (slatWide === undefined && slatGap === undefined && !always ? undefined : { wide: slatWide ?? SLAT_SIZE.wide, gap: slatGap ?? SLAT_SIZE.gap });
/** The columns of matching parking for a style, as something with windows as wide as its openings. */
const columns = {};
export const columnsOf = (style) => (columns[style] ??= (({ bays, post }, { bay }) => ({ bay: bays * bay, window: { w: bays * bay - post, frame: 0 } }))(FACADES.match, STYLES[style]));

/** The blades that fit between two heights: how many, and the ft from one to the next. */
export const bladesIn = (high) => {
  const n = Math.max(2, Math.ceil(high / BLADES.every - 0.01));
  return { n: n - 1, every: high / n }; // the last one is one step under the ceiling, or it would close the gap over it
};
/** The share of a band of blades that is open, at the narrowest gap between two of them. */
function bladesOpen(high) {
  const { n, every } = bladesIn(high),
    gap = every - BLADES.thick;
  return ((n - 1) * gap * (BLADES.deep / Math.hypot(BLADES.deep, every + BLADES.over)) + gap) / high;
}
/**
 * An opening of a parking floor that looks like its building, in ft from its own floor: as wide as the windows of the floors
 * over it, with the same top, and closed up to the solid base. high: of the floor.
 */
export const parkWindow = ({ bay, window: { w, sill, h } }, high) => ({ w: Math.min(w, bay), low: Math.max(common.deck.base, sill), top: Math.min(sill + h, high - 1) });
/** The share of the outside wall of a level that is open for air, from the slab it stands on to the next one. high: of the level. style: of the building, for one that matches it. size: of its slats, from slatSize(). */
export function airOf(kind, high, style, size) {
  if (kind === 'windows') {
    const { w, low, top } = parkWindow(style, high);
    return ((w < style.bay ? w : w - 2 * style.window.frame) * (top - low) * style.park.free) / (style.bay * high);
  }
  const { slab, base } = common.deck,
    band = high - slab - base,
    { brick, fins, plants, panels, match } = FACADES,
    side = fins.bay - fins.thick, // from one fin to the next, along the wall
    slit = match.slat.every - match.slat.thick, // the same for slats
    { every, open, rim } = panels.slot,
    of = {
      brick: () => (1 - brick.pier / brick.bay) * bladesOpen(band),
      fins: () => (side * Math.cos(Math.atan2(side, fins.deep / 2))) / fins.bay,
      plants: () => (1 - plants.grown) * bladesOpen(band),
      slats: () => size.gap / (size.gap + size.wide),
      match: () => (1 - match.post / (match.bays * style.bay)) * (size ? size.gap / (size.gap + size.wide) : (slit / match.slat.every) * Math.cos(Math.atan2(slit, match.slat.deep / 2))),
      // through one slot, then up or down to one in the other sheet
      panels: () => (Math.min(open, (2 * panels.back) / every) * (panels.bay - 2 * (panels.gap + rim)) * Math.hypot(1, panels.fold / panels.bay)) / panels.bay,
    };
  return (of[kind]() * band) / high;
}
/** What a whole deck can have, and what a building can have around its parking floors, in the order of their menus. The first one is the usual one. */
export const DECK_FACADES = ['brick', 'slats', 'fins', 'plants', 'panels', 'neighbors'],
  PARKING_FRONTS = ['match', 'slats', 'panels', 'plants', 'brick', 'fins'];
/** The facade of a deck. It remembers its own while it is a building. */
export const facadeOf = (b) => (DECK_FACADES.includes(b.facade) ? b.facade : DECK_FACADES[0]);
/** What matching parking is: with slats since a style or a use was picked there, or as it was before. */
const matching = (b) => (b.slats ? 'match' : 'windows');
/** What each parking floor of a building has around it, the lowest one first. front: one for all of them, or a list. */
export function frontsOf(b) {
  const own = [b.front].flat();
  return Array.from({ length: MOST_PARKING }, (_, i) => ((f) => (f === 'windows' || PARKING_FRONTS.includes(f) ? f : matching(b)))(own[Math.min(i, own.length - 1)]));
}
/**
 * A building with another front around its parking floors, or around one of them, counted from the lowest one (at). slats: the
 * ones that matching parking gets when it has none yet. Without any it gets the earlier look, as in a board from before them.
 * What is the usual one leaves nothing behind. Returns { front, slats }.
 */
export function withFront(b, to, at, slats) {
  const kind = to === 'match' && !b.slats && !slats ? 'windows' : to,
    list = frontsOf(b).map((f, i) => (at === undefined || at === i ? kind : f)),
    now = b.slats ?? (kind === 'match' || kind === 'slats' ? slats : undefined),
    all = list.every((f) => f === list[0]);
  return { front: !all ? list : list[0] === matching({ slats: now }) ? undefined : list[0], slats: now };
}
/** The same after it got more parking: matching parking has slats now. */
export const withSlats = (b, slats) => {
  const front = frontsOf(b).map((f) => (f === 'windows' ? 'match' : f)),
    all = front.every((f) => f === front[0]);
  return { front: !all ? front : front[0] === 'match' ? undefined : front[0], slats: b.slats ?? slats };
};

/**
 * All in ft. A look, not a measurement. One entry for each style, in the order of the menu. Every building has the common
 * one until another is picked for it, and parking always has it.
 * Windows never change a shape: they are painted on the walls, floor by floor, so they follow whatever a floor's outline is.
 * Shops are real shapes, cut into the ground floor. They never go past its outline. A style without shops has windows there.
 */
export const STYLES = {
  common,
  // after the Coffee North townhomes in the renders: a narrow house front of its own color for every two windows
  townhouses: {
    name: 'Townhouses',
    use: 'homes',
    colors: 'fronts', // one for each house front, in turns
    bay: 9,
    window: { w: 3.4, sill: 2.4, h: 7, set: 0.7, frame: 0.3, panes: 1, blinds: 0.35, sills: 0.35, pair: 2 }, // pair: windows on one house front
    balcony: { every: 0, deep: 3, floor: 1 },
    shop: { ...common.shop, every: 2, door: 4.5 }, // a narrower door, as house fronts are narrow
    park: { fill: 'screen', every: 0.25, wide: 0.07 },
  },
  // after the curved office in the renders: a band of glass on every floor, between thin strips at the floor lines
  office: {
    name: 'Glass',
    use: 'offices',
    colors: 'curtain',
    bay: 10, // between mullions that go from floor to ceiling
    window: { w: FULL, sill: 1.3, h: FULL, set: 0.3, frame: 0.2, panes: 2, blinds: 0.15, sills: 0 },
    balcony: { every: 0, deep: 4, floor: 1 },
    shop: { every: 3, pier: 1.2, seat: 0, deep: 0.6, cap: 0, lip: 0, head: 1.6, lintel: 0, door: FULL, tall: 7.6, frame: 0.2, glassDoors: true }, // doors as wide as the glass beside them
    park: { fill: 'glass', every: 2.3, wide: 1.5 }, // every second pane stands further in, so air gets in between them and nobody sees through
  },
  // the windows and colors of the common style, on the ground floor too
  apartments: { name: 'Balconies', use: 'homes', colors: 'facades', bay: common.bay, window: common.window, balcony: { every: 1, deep: 4.5, floor: 1 }, shop: null, park: { fill: 'louvers', every: BLADES.every, wide: BLADES.thick } },
  // smooth walls of stucco in warm colors, with a light band at every floor and tall windows
  stucco: {
    name: 'Stucco',
    use: 'homes',
    colors: 'stucco',
    bay: 10,
    window: { w: 4.2, sill: 2.2, h: 6.8, set: 0.8, frame: 0.26, panes: 2, blinds: 0.3, sills: 0.3 },
    balcony: { every: 0, deep: 4, floor: 1 },
    shop: { ...common.shop, pier: 2.8, lintel: 0 },
    park: common.park,
  },
  // long thin bricks, most of them dark, and big windows far behind them with no sill
  modern: {
    name: 'Modern brick',
    use: 'homes',
    colors: 'modern',
    bay: 12.5,
    window: { w: 8.4, sill: 1, h: 8.4, set: 1.3, frame: 0.24, panes: 2, blinds: 0.2, sills: 0 },
    balcony: { every: 0, deep: 4, floor: 1 },
    shop: { ...common.shop, pier: 1.8, seat: 0, deep: 1.3, cap: 0, lip: 0, head: 2.2, lintel: 0, glassDoors: true },
    park: common.park,
  },
  // boards, as on the houses of the town
  siding: {
    name: 'Wood siding',
    use: 'homes',
    colors: 'siding',
    bay: 9,
    window: { w: 3.6, sill: 2.4, h: 5.6, set: 0.4, frame: 0.3, panes: 1, blinds: 0.4, sills: 0.25 },
    balcony: { every: 0, deep: 4, floor: 1 },
    shop: { ...common.shop, lintel: 0.5 },
    park: common.park,
  },
};
// More glass fronts, each with its own pattern of bars. They are as the plain one otherwise. See look/panes.js
STYLES.office.pattern = 'bands';
for (const [pattern, name] of [['grid', 'Glass grid'], ['fins', 'Glass with fins'], ['diagonal', 'Glass diamonds'], ['mosaic', 'Glass mosaic']]) STYLES[`glass${pattern}`] = { ...STYLES.office, name, pattern, colors: `glass${pattern}`, window: { ...STYLES.office.window, sill: 0.3 } };
// Stucco in one color, where the plain one takes turns with several. dark: with dark windows
for (const [color, name, dark] of [['white', 'White stucco', true], ['sand', 'Sand stucco'], ['yellow', 'Yellow stucco'], ['terracotta', 'Terracotta stucco'], ['sage', 'Sage stucco'], ['blue', 'Blue stucco'], ['gray', 'Gray stucco', true]]) STYLES[`stucco${color}`] = { ...STYLES.stucco, name, colors: `stucco${color}`, ...(dark && { dark }) };
STYLES.modern.dark = true;
/** The styles in the order of their menus, in groups. */
export const STYLE_GROUPS = Object.entries({
  'Brick, plaster and wood': ['common', 'townhouses', 'apartments', 'modern', 'siding'],
  Glass: ['office', 'glassgrid', 'glassfins', 'glassdiagonal', 'glassmosaic'],
  Stucco: ['stucco', 'stuccowhite', 'stuccosand', 'stuccoyellow', 'stuccoterracotta', 'stuccosage', 'stuccoblue', 'stuccogray'],
});
// how much of each opening the air can pass: between bars that cross, between blades on a slant, or between panes
for (const { park } of Object.values(STYLES)) {
  const gap = 1 - park.wide / park.every;
  park.free = { grille: gap * gap, screen: gap * gap, louvers: gap * Math.SQRT1_2, glass: gap }[park.fill];
}
/** The name of the style of a building, or of one floor of it that has a face of its own. Parking, and a building without a style, have the common one. */
export const styleOf = (b, l) => {
  const s = l?.face ?? b.style;
  return b.deck || b.lot || !Object.hasOwn(STYLES, s) ? 'common' : s;
};
/** For a floor without shops, also on the ground: homes or offices, whichever the building has. */
export const MAIN = 'main';
/** Whether a building is homes or offices, where a floor has no use of its own. */
export const mainOf = (b) => b.main ?? STYLES[styleOf(b)].use;
/** Whether it has shops on the ground floor when nothing was picked there. l: that floor. */
export const shopsUnder = (b, l) => b.ground ?? !!STYLES[styleOf(b, l)].shop;
/**
 * What a floor is for: 'shops', 'homes', 'offices' or 'parking'. Where nothing was picked it goes with the building: shops on
 * the ground floor, and homes or offices everywhere else. A building says so itself (main and ground) since its style or its use
 * was picked. Before that, and on boards from before the two were apart, it is what comes with its style.
 */
export function useOf(b, l) {
  if (b.deck || b.lot) return 'parking';
  if (l.use && l.use !== MAIN) return l.use;
  return !l.use && l.y0 === 0 && !b.up && shopsUnder(b, l) ? 'shops' : mainOf(b);
}
/**
 * What the front of a floor is, which goes with its use: 'shops' with doors to the street, 'store' for shop windows without
 * doors, above the ground, 'parking' for an open level, or 'windows'.
 */
export function frontKind(b, l) {
  const use = useOf(b, l);
  return use === 'parking' ? 'parking' : use !== 'shops' ? 'windows' : l.y0 === 0 && !b.up ? 'shops' : 'store';
}
const grids = {};
/** The same style with its windows as wide as its shop windows, for what goes between two of those. */
export const shopGrid = (name) => (grids[name] ??= { ...STYLES[name], window: { ...STYLES[name].window, w: STYLES[name].bay - shopStyle(name).shop.pier } });
const lent = {};
/** A style by its name, with the shops of the common one where it has none of its own. */
export const shopStyle = (name) => (STYLES[name].shop ? STYLES[name] : (lent[name] ??= { ...STYLES[name], shop: common.shop }));
/** One balcony for every so many windows of a floor, or 0 for none. A floor can have its own number: 0, 1 for some or 2 for every window. */
export const balconiesOf = (b, l) => {
  const { every, floor } = STYLES[styleOf(b, l)].balcony;
  if (l.use === 'parking' || (l.use === 'shops' && l.balcony === undefined)) return 0;
  if (l.balcony !== undefined) return [0, 3, 1][l.balcony];
  // the ground floor has none, and with the common style they are not the same on every building
  return l.y0 > 0 && floor <= 1 ? (styleOf(b, l) === 'common' ? [every, 0, every, every - 1, 0][b.id % 5] : every) : 0;
};

const TURN = 0.04; // how much a wall can turn and still be one wall, in radians. Lots have points along straight sides

/**
 * The straight walls of an outline. Each has the numbers of its sides, their lengths, its own length l, how many windows fit
 * along it, the ft from one to the next, and how far the outline turns at its start: more than 0 where the corner sticks out.
 */
function wallsOf(ring, { bay, window: { w, frame, pair = 1 } }) {
  const n = ring.length,
    sides = ring.map(([x, y], i) => [ring[(i + 1) % n][0] - x, ring[(i + 1) % n][1] - y]),
    turn = sides.map(([x, y], i) => {
      const [a, b] = sides[(i + n - 1) % n];
      return Math.atan2(a * y - b * x, a * x + b * y);
    }),
    corner = turn.map((t) => Math.abs(t) > TURN),
    first = Math.max(0, corner.indexOf(true)),
    out = [];
  for (let k = 0; k < n; ) {
    const wall = [];
    do wall.push((first + k++) % n);
    while (k < n && !corner[(first + k) % n]);
    const long = wall.map((i) => Math.hypot(...sides[i])),
      l = long.reduce((a, v) => a + v, 0),
      // whole house fronts where one fits, or else a single window
      fronts = Math.round(l / (bay * pair)),
      count = l < Math.min(w, bay) + 4 * frame ? 0 : fronts ? fronts * pair : 1;
    out.push({ sides: wall, long, l, count, ft: count ? l / count : 0, turn: turn[wall[0]] });
  }
  return out;
}

/**
 * The windows along each side of an outline, as [from, to, ft]: where the side starts and ends, counted in windows, and the
 * ft from one to the next. A window stands in the middle of each whole number. A side too short for one has [0, 0, 0].
 */
export function baysOf(ring, style) {
  const out = [];
  for (const { sides, long, count, ft } of wallsOf(ring, style)) {
    let at = 0;
    sides.forEach((i, k) => (out[i] = [at, (at += count ? long[k] / ft : 0), ft]));
    // no rounding left over at the far end
    out[sides[sides.length - 1]][1] = count;
  }
  return out;
}

/** Gives the point s ft along a wall and d ft into the building, or out of it below 0. */
const along = (ring, { sides, long }) => (s, d) => {
  let i = 0;
  while (i < sides.length - 1 && s > long[i]) s -= long[i++];
  const [x, y] = ring[sides[i]],
    [u, v] = ring[(sides[i] + 1) % ring.length].map((c, j) => (c - ring[sides[i]][j]) / long[i]);
  return [x + u * s - v * d, y + v * s + u * d];
};
/** The straight walls of an outline: their length l, the count and the ft of the windows, how the outline turns at their start, and at(s, d). */
export const wallsAround = (ring, style) => wallsOf(ring, style).map((w) => ({ ...w, at: along(ring, w) }));
/** The ones with room for windows. */
export const wallsWith = (ring, style) => wallsAround(ring, style).filter((w) => w.count);

const LEAST = 3; // ft. Nothing narrower is worth a window
/** Whether the way from p to q crosses a side of an outline. */
const blocked = (ring, [px, py], [qx, qy]) =>
  ring.some(([x0, y0], i) => {
    const [x1, y1] = ring[(i + 1) % ring.length],
      off = (x, y, ax, ay, bx, by) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    return off(px, py, x0, y0, x1, y1) > 0 !== off(qx, qy, x0, y0, x1, y1) > 0 && off(x0, y0, px, py, qx, qy) > 0 !== off(x1, y1, px, py, qx, qy) > 0;
  });
/** Where a line on a wall is along it, as [from, to] in ft with so much more on both sides, or nothing when it is on another wall. */
export function stretchOf({ l, at }, line, wide = 0) {
  const [[x0, y0], [x1, y1]] = [at(0, 0), at(l, 0)],
    d = Math.hypot(x1 - x0, y1 - y0) || 1,
    [u, v] = [(x1 - x0) / d, (y1 - y0) / d],
    on = line.map(([x, y]) => [(x - x0) * u + (y - y0) * v, (y - y0) * u - (x - x0) * v]);
  if (on.some(([, off]) => Math.abs(off) > 1)) return null;
  const [lo, hi] = [Math.max(0, Math.min(on[0][0], on[1][0]) - wide), Math.min(l, Math.max(on[0][0], on[1][0]) + wide)];
  return hi - lo > 0.1 ? [lo, hi] : null;
}

/**
 * The shops along each wall of an outline that has the building on the left of its sides. openings: from and to in ft along
 * the wall, and whether it is a door. at(s, d): the point s ft along the wall and d ft into the building. Where a building is
 * too thin for a ledge, its wall stays closed. leads: false for a floor above the ground, which has windows and no doors.
 * single: one store on the whole floor, with one door in each wall. side: the side of the outline the wall starts with. shop:
 * which one on that wall an opening belongs to. shut: where cars drive in, { line: [from, to], wide: so many ft more on both
 * sides }. No shop opening is there, and a wall with it has cut: [from, to] in ft along it.
 */
export function shopsOf(ring, style, leads = true, single = false, shut = null) {
  const { every, pier, deep, door } = style.shop,
    walls = wallsOf(ring, style),
    // two openings at a corner would meet inside the building if they came closer to it than this
    keep = (turn) => Math.max(pier, turn > 0 ? deep * Math.tan(Math.min(turn, 3) / 2) + 0.4 : 0);
  return walls.map(({ sides, long, l, count, ft, turn }, k) => {
    const at = along(ring, { sides, long }),
      cut = shut && stretchOf({ l, at }, shut.line, shut.wide),
      lo = keep(turn),
      hi = l - keep(walls[(k + 1) % walls.length].turn),
      units = single || count < 2 ? 1 : Math.max(1, Math.round(count / every)),
      shops = count < 2 || !leads ? 0 : units,
      // the larger part of a bay, where the way in takes some of it
      left = (i) => {
        const [a, b] = [Math.max(lo, i * ft + pier / 2), Math.min(hi, (i + 1) * ft - pier / 2)];
        if (!cut || b <= cut[0] - pier / 2 || a >= cut[1] + pier / 2) return [a, b];
        const [p, q] = [cut[0] - pier / 2 - a, b - cut[1] - pier / 2];
        return p > q ? [a, a + p] : [b - q, b];
      },
      from = (i) => left(i)[0],
      to = (i) => left(i)[1],
      fits = (i) => (door >= FULL ? to(i) - from(i) > LEAST : (i + 0.5) * ft - door / 2 >= from(i) && (i + 0.5) * ft + door / 2 <= to(i)),
      // each shop has its door under the window in its middle, or under the next one where that is too close to a corner
      doors = new Set(
        Array.from({ length: shops }, (_, j) => {
          const [a, b, m] = [j, j + 1, j + 0.5].map((k) => Math.floor((k * count) / shops));
          return Array.from({ length: b - a }, (_, k) => a + k)
            .sort((x, y) => Math.abs(x - m) - Math.abs(y - m))
            .find(fits);
        }),
      ),
      openings = [];
    for (let i = 0; i < count; i++) {
      const mid = (i + 0.5) * ft,
        shop = Math.min(units - 1, Math.floor(((i + 0.5) * units) / count));
      if (doors.has(i)) openings.push(door >= FULL ? { from: from(i), to: to(i), door: true, shop } : { from: mid - door / 2, to: mid + door / 2, door: true, shop });
      else if (to(i) - from(i) > LEAST) openings.push({ from: from(i), to: to(i), door: false, shop });
    }
    return { l, ft, at, side: sides[0], ...(cut && { cut }), openings: openings.filter(({ from, to }) => ![from, (from + to) / 2, to].some((s) => blocked(ring, at(s, 0.01), at(s, deep + 0.3)))) };
  });
}

/** What runs along the edges of a level, such as its low walls: one outline for each side, from so many ft inside the level's own outline to thick ft. */
export function rimOf(poly, thick, from = 0) {
  return poly.flatMap((ring, h) => {
    const n = ring.length,
      turn = ring.reduce((a, [x, y], i) => a + x * ring[(i + 1) % n][1] - ring[(i + 1) % n][0] * y, 0),
      // which side of an edge the parking is on
      s = turn > 0 === (h === 0) ? 1 : -1,
      into = ring.map(([x, y], i) => {
        const [a, b] = ring[(i + 1) % n],
          l = Math.hypot(a - x, b - y) || 1;
        return [(-(b - y) / l) * s, ((a - x) / l) * s];
      }),
      // the corners of the same edge further in, where the two sides at a point meet
      edge = (ft) =>
        ring.map(([x, y], i) => {
          const [a, b] = into[(i + n - 1) % n],
            [c, d] = into[i],
            k = ft / Math.max(0.3, 1 + a * c + b * d);
          return [x + (a + c) * k, y + (b + d) * k];
        }),
      [outer, inner] = [from ? edge(from) : ring, edge(thick)];
    return ring.map((p, i) => [outer[i], outer[(i + 1) % n], inner[(i + 1) % n], inner[i]]);
  });
}

/**
 * What the user's regulating plan and transect ask for in each zone. Where the numbers come from:
 * floors: the transect slide of "Merrick TOD, node to place" (spring 2026). T5 is 6 to 8 stories, T4 is 4 to 6, T3 is 2 to 3.
 * drawn: how many floors the building drawing for the zone shows in the same deck. A new building starts with that many.
 * A zone without floors has no height in the plan. The user can give it one, and can change all of them.
 * build: lots in this zone are open to build on. The others are once they are given a height or another zone.
 * The order is the one in the plan's legend, with T6 over T5. T6 is the block that the plan of 2026-12-19 stripes in the colors of
 * T5 and commercial. It is called so since 2027-01-02 (the user) and is the same zone as before: saved boards know it as mix.
 * fixed: from 2026-12-21 until 2027-01-02, lots in this zone stayed in it and no other lot was put in it. Changes from then still
 * do that, so a board that was saved looks the same. Since then the user wants its lots to work like all others. A house on one
 * stays until something is built over it. The plan has no number of floors here, so nothing fills these lots by itself.
 */
export const ZONES = {
  mix: { name: 'T6', short: 'T6', floors: [6, 8], drawn: 6, build: true },
  T5: { name: 'T5, station core', short: 'T5', floors: [6, 8], drawn: 6, build: true },
  T4: { name: 'T4, downtown', short: 'T4', floors: [4, 6], drawn: 4, build: true },
  T3: { name: 'T3, residential edge', short: 'T3', floors: [2, 3], drawn: 3, build: true },
  T2: { name: 'T2, single family', short: 'T2', fixed: true },
  commercial: { name: 'Commercial', short: 'Commercial', tag: 'Com.', build: true },
  deck: { name: 'Parking decks', short: 'Parking decks', tag: 'Decks', build: true },
  public: { name: 'Public amenities', short: 'Public' },
  park: { name: 'Public parks', short: 'Parks' },
  church: { name: 'Churches', short: 'Churches' },
};
/** T1, natural, is in the transect but on no lot of the board. It is only named in the legend, and can't be picked (the user, 2026-12-21). */
export const T1 = { name: 'T1, natural', short: 'T1' };

/** The zones that hold buildings, so they can have a number of floors. */
export const BUILT = ['mix', 'T5', 'T4', 'T3', 'T2', 'commercial'];

/** The plan calls for two-story parking decks. */
export const DECK_LEVELS = 2;
/** The most parking floors in one building (the user, 2026-12-24). A whole deck goes by its own rule. */
export const MOST_PARKING = 2;

/**
 * The opening for the car ramp in a deck, in ft. w and l: the one in the user's two-level deck. side and end: how far the
 * opening in their four-level deck stays from its sides and its ends. A deck without room for that has no opening.
 */
export const RAMP = { w: 29, l: 192, side: 33, end: 41 };

/** Parking spaces near the train today, counted by the user (2026-12-16). */
export const TODAY_SPACES = 1600;

/** The rules as the plan has them: { zone: { least, most, start } } in floors, null where the plan has no number. For decks, start is in levels. */
export const planRules = () => ({
  ...Object.fromEntries(BUILT.map((z) => [z, { least: ZONES[z].floors?.[0] ?? null, most: ZONES[z].floors?.[1] ?? null, start: ZONES[z].drawn ?? null }])),
  deck: { least: null, most: null, start: DECK_LEVELS },
});

/**
 * Numbers for what the plan leaves open, from the user's layout of 2026-12-23. New buildings and parking there start with them
 * and stay within them. They are not a rule of the plan, so they put nothing on the lots by themselves. A least of 0 levels
 * is a surface lot.
 */
export const USUAL = { commercial: { least: 1, most: 8, start: 2 }, deck: { least: 0, most: 6, start: DECK_LEVELS } };

const whole = (v, low) => (v === null ? null : Math.min(99, Math.max(low, Math.round(v))));
/** A rule with some of its numbers changed. The other ones give way, so the least is never above the most. low: the lowest number that the least can be. */
export function changeRule(r, set, low = 1) {
  const n = { ...r };
  for (const k of ['least', 'most', 'start'])
    if (k in set && (set[k] === null || Number.isFinite(set[k]))) {
      n[k] = whole(set[k], k === 'least' ? low : 1);
      if (n[k] === null) continue;
      if (k === 'least') for (const j of ['start', 'most']) if (n[j] !== null && n[j] < n[k]) n[j] = n[k];
      if (k === 'most') for (const j of ['start', 'least']) if (n[j] !== null && n[j] > n[k]) n[j] = n[k];
      if (k === 'start') {
        if (n.least !== null && n.least > n[k]) n.least = n[k];
        if (n.most !== null && n.most < n[k]) n.most = n[k];
      }
    }
  return n;
}

/** The rule in force in a zone: { least, most, start }, or nothing when the zone has no number at all. */
export function ruleIn(rules, zone) {
  const r = rules[zone];
  if (!r || zone === 'deck' || (r.least === null && r.most === null && r.start === null)) return undefined;
  const least = r.least ?? 1,
    most = r.most ?? 99;
  return { least, most, start: Math.min(most, Math.max(least, r.start ?? least)) };
}

/** The least and the most in a zone, or for 'deck' in parking: of the rule, or else the usual ones. Nothing where there are none. */
export function limitsIn(rules, zone) {
  const r = rules[zone],
    u = USUAL[zone];
  if (!r || (!u && !ruleIn(rules, zone))) return undefined;
  return { least: r.least ?? u?.least ?? 1, most: r.most ?? u?.most ?? 99 };
}
/** The number of floors that a new building in a zone gets, or of levels for 'deck', from its rule or else the usual one. Nothing where there is none. */
export const newIn = (rules, zone) => (zone === 'deck' ? rules.deck.start : (ruleIn(rules, zone)?.start ?? USUAL[zone]?.start));
/** The floors that a new building in a zone starts with, when the zone has no rule of its own that says so. */
export const startIn = (rules, zone) => (ruleIn(rules, zone) ? undefined : USUAL[zone]?.start);

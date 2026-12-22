/**
 * What the user's regulating plan and transect ask for in each zone. Where the numbers come from:
 * floors: the transect slide of "Merrick TOD, node to place" (spring 2026). T5 is 6 to 8 stories, T4 is 4 to 6, T3 is 2 to 3.
 * drawn: how many floors the building drawing for the zone shows in the same deck. A new building starts with that many.
 * A zone without floors has no height in the plan. The user can give it one, and can change all of them.
 * build: lots in this zone are open to build on. The others are once they are given a height or another zone.
 * The order is the one in the plan's legend. mix is the block striped in both colors in the plan of 2026-12-19.
 * fixed: the user's call of 2026-12-21. Lots in this zone stay in it, and no other lot is put in it. Its houses stay until
 * something is built over them, once the zone has a height.
 */
export const ZONES = {
  T5: { name: 'T5, station core', short: 'T5', floors: [6, 8], drawn: 6, build: true },
  mix: { name: 'T5 and commercial', short: 'T5 and commercial', tag: 'T5 + com.', floors: [6, 8], drawn: 6, build: true },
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
export const BUILT = ['T5', 'mix', 'T4', 'T3', 'T2', 'commercial'];

/** The plan calls for two-story parking decks. */
export const DECK_LEVELS = 2;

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

const whole = (v) => (v === null ? null : Math.min(99, Math.max(1, Math.round(v))));
/** A rule with some of its numbers changed. The other ones give way, so the least is never above the most. */
export function changeRule(r, set) {
  const n = { ...r };
  for (const k of ['least', 'most', 'start'])
    if (k in set && (set[k] === null || Number.isFinite(set[k]))) {
      n[k] = whole(set[k]);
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

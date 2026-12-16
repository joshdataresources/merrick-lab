/**
 * What the user's regulating plan and transect ask for in each zone. Where the numbers come from:
 * floors: the transect slide of "Merrick TOD, node to place" (spring 2026). T5 is 6 to 8 stories, T4 is 4 to 6, T3 is 2 to 3.
 * drawn: how many floors the building drawing for the zone shows in the same deck. A new building starts with that many.
 * A zone without floors has no height in the plan.
 */
export const ZONES = {
  T5: { name: 'T5, station core', floors: [6, 8], drawn: 6 },
  T4: { name: 'T4, downtown', floors: [4, 6], drawn: 4 },
  T3: { name: 'T3, residential edge', floors: [2, 3], drawn: 3 },
  T2: { name: 'T2, single family' },
  commercial: { name: 'Commercial' },
  deck: { name: 'Parking decks' },
  public: { name: 'Public amenities' },
  park: { name: 'Public parks' },
  church: { name: 'Churches' },
};

/** The plan calls for two-story parking decks. */
export const DECK_LEVELS = 2;

/** Parking spaces near the train today, counted by the user (2026-12-16). */
export const TODAY_SPACES = 1600;

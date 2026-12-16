/**
 * What the user's regulating plan and transect ask for in each zone. Where the numbers come from:
 * floors: the transect slide of "Merrick TOD, node to place" (spring 2026). T5 is 6 to 8 stories with mixed use at grade,
 * T4 is 4 to 6 with retail at grade and homes above, T3 is 2 to 3.
 * shops, parking and drawn: the building drawings per zone in the same deck. drawn is how many floors each one shows,
 * and parking how many of them are parking.
 * most: parking levels a building can have. The street section marks floors 2 and 3 as "residential or parking".
 * A zone without floors has no height in the plan.
 */
export const ZONES = {
  T5: { name: 'T5, station core', floors: [6, 8], drawn: 6, shops: 1, parking: 1, most: 2 },
  T4: { name: 'T4, downtown', floors: [4, 6], drawn: 4, shops: 1, parking: 0, most: 0 },
  T3: { name: 'T3, residential edge', floors: [2, 3], drawn: 3, shops: 0, parking: 0, most: 0 },
  T2: { name: 'T2, single family' },
  commercial: { name: 'Commercial', shops: 1 },
  deck: { name: 'Parking decks' },
  public: { name: 'Public amenities' },
  park: { name: 'Public parks' },
  church: { name: 'Churches' },
};

/** The plan calls for two-story parking decks. */
export const DECK_LEVELS = 2;

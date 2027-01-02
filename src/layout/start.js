// Pure: the layouts that the board has opened with, by number, as changes on top of the plan. A board that was saved on one of
// them points at what stands in it, so none of them ever changes. A new layout is a new list with a new number.
import START from '../data/start.json';

/** What comes on top of the first layout: 2 has the parking along Sunrise Hwy, and 3 is the board the user sent on 2027-01-01. */
const LATER = { 2: START.sunrise, 3: START.board };
/** The changes of one layout, from the plan on. */
export const layoutOf = (n) => [...START.changes, ...(LATER[n] ?? [])];

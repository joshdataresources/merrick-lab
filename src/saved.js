/* The user's changes to the board, kept in this browser so a reload doesn't lose them. */
const KEY = 'merrick-lab-one-board-3';
/** Layouts from the versions before this one, the latest first. Each opens in its own version, at its own address, and is left as it is. */
const BEFORE = [
  ['merrick-lab-one-board-2', 'plain-blocks/'], // on the plain blocks of the plan, before the board opened with the user's layout, until 2026-12-21
  ['merrick-lab-one-board', 'one-board/'], // before the school kept to its lot, which gave the blocks other numbers, until 2026-12-20
  ['merrick-lab-board', 'two-views/'], // with a Plan and a Design view, until 2026-12-19
  ['merrick-lab-changes', 'before/'], // before the lots could be cut and their zones changed
];

const hash = (list) => {
  let h = 0;
  for (const c of JSON.stringify(list)) h = (h * 31 + c.charCodeAt(0)) | 0;
  return h;
};
/**
 * Designs from before this one whose lots have the same numbers, so boards made on them still fit. Until 2026-12-22 the School lot
 * ended under the school, and until 2026-12-27 the lot across from the library lay over the end of Narwood Ave.
 */
const FITS = [1867040183, 2143025377];
/**
 * The layout the board opens with. 1 is the one until 2027-01-01, and 2 has the parking along Sunrise Hwy. Saved changes
 * point at what stands in the layout they were made on, so a board that was changed stays on it until it is reset.
 */
export const OPENING = 2;
/** Changes point at buildings and lots by their place in the list, so they only fit the design they were made on. */
const mark = (data) => hash([data.buildings.map((b) => [b.n, b.h]), data.lots.map((l) => [l.z, l.p])]);

const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};

export function load(data) {
  const s = read(KEY);
  return s && (s.mark === mark(data) || FITS.includes(s.mark)) && Array.isArray(s.changes) ? s.changes.filter((c) => c && typeof c.do === 'string') : [];
}

/** Which layout the saved changes were made on. The newest one when there are none. */
export const openingOf = (data) => (load(data).length ? (read(KEY).opening ?? 1) : OPENING);

/** The address of the version that holds the latest layout from before this one, or nothing. */
export const earlier = () => BEFORE.find(([key]) => read(key)?.changes?.length)?.[1];

/** The changes as they are kept, as text. Pasted into another browser under KEY, it opens the same board. */
export const asText = (data, changes, opening = OPENING) => JSON.stringify({ mark: mark(data), ...(opening > 1 && { opening }), changes });

export function save(data, changes, opening) {
  try {
    localStorage.setItem(KEY, asText(data, changes, opening));
  } catch {
    // storage is off or full. The changes still work until the page closes
  }
}

export function forget() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nothing to forget
  }
}

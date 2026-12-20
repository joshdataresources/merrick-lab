/* The user's changes to the board and the plan, kept in this browser so a reload doesn't lose them. */
const KEY = 'merrick-lab-board';
const BEFORE = 'merrick-lab-changes'; // the version before the lots could be cut and their zones changed. Left as it is

const hash = (list) => {
  let h = 0;
  for (const c of JSON.stringify(list)) h = (h * 31 + c.charCodeAt(0)) | 0;
  return h;
};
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
  return s && s.mark === mark(data) && Array.isArray(s.changes) ? s.changes.filter((c) => c && typeof c.do === 'string') : [];
}

/** True when there is a layout from the version before this one. It opens in that version. */
export const earlier = () => !!read(BEFORE)?.changes?.length;

export function save(data, changes) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ mark: mark(data), changes }));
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

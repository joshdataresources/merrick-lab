/* The user's changes to the design, kept in this browser so a reload doesn't lose them. */
const KEY = 'merrick-lab-changes';

const hash = (list) => {
  let h = 0;
  for (const c of JSON.stringify(list)) h = (h * 31 + c.charCodeAt(0)) | 0;
  return h;
};
/** Changes point at buildings by their place in the list, so they only fit the design they were made on. */
const mark = (data) => hash(data.buildings.filter((b) => !b.open).map((b) => [b.n, b.h]));
/** The same for the original lots with no new building, which come last in the list. */
const lots = (data) => hash(data.buildings.filter((b) => b.open).map((b) => b.on));

export function load(data) {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    // changes saved before lots could be built on have no mark for them, and still fit
    const fits = s && s.mark === mark(data) && (s.lots === undefined || s.lots === lots(data));
    return fits && Array.isArray(s.changes) ? s.changes : [];
  } catch {
    return [];
  }
}

export function save(data, changes) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ mark: mark(data), lots: lots(data), changes }));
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

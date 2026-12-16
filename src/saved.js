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
const lots = (data, parks = true) => hash(data.buildings.filter((b) => b.open && (parks || !b.park)).map((b) => b.on));

/** Changes saved before the parks along Sunrise could be built on, with the numbers of everything after them moved along. */
function renumber(changes, data) {
  const parks = data.buildings.filter((b) => b.park).length,
    first = data.buildings.length - parks,
    was = first + (data.sites || []).length,
    to = (i) => Math.floor(i / was) * (was + parks) + (i % was) + (i % was < first ? 0 : parks);
  return changes.map((c) => ({ ...c, ...(c.id >= 0 && { id: to(c.id) }), ...(c.with >= 0 && { with: to(c.with) }), ...(Array.isArray(c.ids) && { ids: c.ids.map(to) }) }));
}

export function load(data) {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    // changes saved before lots could be built on have no mark for them, and still fit
    if (!s || s.mark !== mark(data) || !Array.isArray(s.changes)) return [];
    if (s.lots === undefined || s.lots === lots(data)) return s.changes;
    return s.lots === lots(data, false) ? renumber(s.changes, data) : [];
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

/* The user's changes to the design, kept in this browser so a reload doesn't lose them. */
const KEY = 'merrick-lab-changes';

/** Changes point at buildings by their place in the list, so they only fit the design they were made on. */
const mark = (data) => {
  let h = 0;
  for (const c of JSON.stringify(data.buildings.map((b) => [b.n, b.h]))) h = (h * 31 + c.charCodeAt(0)) | 0;
  return h;
};

export function load(data) {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    return s && s.mark === mark(data) && Array.isArray(s.changes) ? s.changes : [];
  } catch {
    return [];
  }
}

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

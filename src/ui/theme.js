// Whether the panels are light or dark. It is about the interface only: the town goes by the time of day.
const KEY = 'merrick-lab-interface';
export const THEMES = [
  ['light', 'Light', ''],
  ['dark', 'Dark', ''],
  ['match', 'Match device', ''],
];

export const theme = () => document.documentElement.dataset.theme || 'match';
function wear(to) {
  if (to === 'light' || to === 'dark') document.documentElement.dataset.theme = to;
  else delete document.documentElement.dataset.theme;
}
export function setTheme(to) {
  wear(to);
  try {
    if (theme() === 'match') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, to);
  } catch {
    // it works until the page closes
  }
}
export function init() {
  try {
    wear(localStorage.getItem(KEY));
  } catch {
    // then it is like the device
  }
}

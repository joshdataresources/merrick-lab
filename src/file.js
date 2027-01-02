// A file that the browser saves, and the date and the time in its name.
const two = (n) => String(n).padStart(2, '0');
export const day = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const minute = (d) => `${two(d.getHours())}:${two(d.getMinutes())}`;

/** Saves something under a name with the time it was made, so a later file never takes the place of an earlier one. */
export function download(what, type, name, ending, made = new Date()) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([what], { type }));
  a.download = `${name}-${day(made)}-${minute(made).replace(':', '')}${two(made.getSeconds())}.${ending}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

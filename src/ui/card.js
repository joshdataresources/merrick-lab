// A card or the panel: a header that stays where it is, under it the part that scrolls, and on some cards the buttons at the
// bottom, which stay too.

/** Fills one. What is under the header stays scrolled to where it was, or goes back to the top. */
export function fill(el, head, body, top = false, foot = '') {
  const at = top ? 0 : (el.querySelector('.body')?.scrollTop ?? 0);
  el.innerHTML = `${head}<div class="body">${body}</div>${foot && `<div class="foot">${foot}</div>`}`;
  el.querySelector('.body').scrollTop = at;
}
export const toTop = (el) => (el.querySelector('.body').scrollTop = 0);

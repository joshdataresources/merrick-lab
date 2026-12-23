// A card or the panel: a header that stays where it is, and under it the part that scrolls.

/** Fills one. What is under the header stays scrolled to where it was, or goes back to the top. */
export function fill(el, head, body, top = false) {
  const at = top ? 0 : (el.querySelector('.body')?.scrollTop ?? 0);
  el.innerHTML = `${head}<div class="body">${body}</div>`;
  el.querySelector('.body').scrollTop = at;
}
export const toTop = (el) => (el.querySelector('.body').scrollTop = 0);

// Explanations that stay out of the way: a bubble over anything with data-tip, on hover or with the keyboard, with the
// shortcut from data-keys at its end. A small "?" after a label shows its bubble with a tap too, for screens without a mouse.
import { app } from '../app.js';

const WAIT = 350; // ms of hovering before a tool explains itself. A "?" does right away
export const esc = (t) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
/** A "?" with an explanation. about: what it is about, for a screen reader. */
export const help = (text, about) => `<button type="button" class="help" data-tip="${esc(text)}" aria-label="About ${esc(about)}">?</button>`;

/** A row with a name, its explanation and its control. The "?" is outside the label, or the label would belong to it. */
export const row = (id, label, tip, control) => `<div class="row"><span><label for="${id}">${label}</label>${tip ? help(tip, label) : ''}</span>${control}</div>`;

let on = null, // the element whose bubble shows
  over = null, // the one the mouse rests on
  timer;
const box = () => document.getElementById('tip');

function show(el) {
  clearTimeout(timer);
  on = el;
  const b = box(),
    r = el.getBoundingClientRect();
  b.textContent = el.dataset.tip;
  if (el.dataset.keys) {
    const k = document.createElement('kbd');
    k.textContent = el.dataset.keys;
    b.append(k);
  }
  b.hidden = false;
  el.setAttribute('aria-describedby', 'tip');
  const w = b.offsetWidth,
    h = b.offsetHeight,
    below = r.bottom + 8 + h < innerHeight;
  b.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
  b.style.top = `${below ? r.bottom + 8 : Math.max(8, r.top - h - 8)}px`;
}
export function hide() {
  clearTimeout(timer);
  if (!on) return;
  on.removeAttribute('aria-describedby');
  on = null;
  box().hidden = true;
}

const of = (e) => e.target.closest?.('[data-tip]');
/** Shows the bubble when the mouse stays there for a moment. */
const wait = (el) => (timer = setTimeout(() => el.isConnected && el.matches(':hover') && show(el), el.classList.contains('help') ? 60 : WAIT));
export function init() {
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons) return; // nor while something is dragged
    const el = of(e);
    if (el === on) return;
    hide();
    over = el?.dataset.tip ? el : null;
    if (over) wait(over);
  });
  document.addEventListener('focusin', (e) => {
    const el = of(e);
    if (el && el.dataset.tip && el.matches(':focus-visible')) show(el);
    else hide();
  });
  document.addEventListener('focusout', hide);
  // what is taken hold of to drag needs no explanation anymore. A "?" shows its own with the tap that follows
  document.addEventListener('pointerdown', () => ((over = null), hide()), true);
  document.addEventListener('click', (e) => {
    const el = of(e);
    if (!el?.classList.contains('help')) return hide();
    show(el);
  });
  document.addEventListener('keydown', (e) => e.key === 'Escape' && hide());
  document.addEventListener(
    'scroll',
    () => {
      hide();
      // what came to rest under the mouse still explains itself
      if (over) wait(over);
    },
    true,
  );
  // the card is drawn again after each change
  app.frames.push(() => on && !on.isConnected && hide());
}

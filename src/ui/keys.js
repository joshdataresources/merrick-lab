// When a key is meant for the app, and what the keys are called.
const TEXT = 'textarea, [contenteditable], input:not([type=checkbox], [type=radio], [type=range], [type=button], [type=file])',
  MAC = /Mac|iP(hone|ad|od)/.test(navigator.platform);
/* Whether the mouse or a finger was used last. What was clicked keeps the keyboard, without anybody asking for it, so a letter
   or Space is only for a menu or a button that was reached with Tab. */
let byHand = true;

/** Something is being typed. */
export const typing = (e) => !!e.target.closest?.(TEXT);
/** The key is not meant for what has the keyboard, so it can be a shortcut. */
export const free = (e) => !typing(e) && (byHand || !e.target.closest?.('select, input'));
/** The same for Space, which also presses buttons. */
export const freeSpace = (e) => !typing(e) && (byHand || !e.target.closest?.('select, input, button, a, summary, [tabindex]:not([tabindex="-1"])'));
/** A key alone, without one that is held with it. */
export const plain = (e) => !e.metaKey && !e.ctrlKey && !e.altKey;

/** The name of a button with its key after it. A screen reader gets the key from the button itself, and a touch screen shows none. */
export const named = (name, key) => (key ? `${name}<i class="k" aria-hidden="true"> (${key})</i>` : name);

/** What the keys for undo and redo are called here. */
export const UNDO = MAC ? '⌘Z' : 'Ctrl Z',
  REDO = MAC ? '⇧⌘Z' : 'Ctrl Shift Z';
/** The keys for the view, by the button they press. Those of the tools are in blocks.js. */
export const VIEW = { zin: '+', zout: '−', street: 'S', leave: 'S', cam: 'I', look: 'T', all: 'A', hide: 'H' };
/** The key that was pressed, as it is written on the buttons. + is often typed without Shift. */
export const pressed = (e) => ({ '=': '+', '-': '−', _: '−' })[e.key] ?? e.key.toUpperCase();

export function init() {
  addEventListener('pointerdown', () => (byHand = true), true);
  addEventListener('keydown', (e) => e.key === 'Tab' && (byHand = false), true);
}

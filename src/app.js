// Shared runtime state. S is the settings the panel edits, the rest is filled in at start-up.
export const app = {};
/** There is one board. Today is another model of the same place, only to look at. */
export const onBoard = () => !app.S.today;

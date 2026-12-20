// Shared runtime state. S is the settings the panel edits, the rest is filled in at start-up.
export const app = {};
/** The plan and the design share one model. Hub massing and today have another one. */
export const onDesign = () => app.S.view === 'design' || app.S.view === 'plan';

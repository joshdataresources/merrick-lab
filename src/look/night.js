// How dark it is, for everything that draws the town. It goes by the time of day, never by light or dark mode. See time.js.

/** 0 by day and 1 at night. The graphics card reads it too. */
export const night = { value: 0 };
/** How bright lamps and windows are in the Render look, against the light of the sky there. 0 by day. */
export const glow = { value: 0 };

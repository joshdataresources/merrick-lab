/** What the app shows, and how. What is on the board is in changes.js. */
export const DEFAULTS = {
  tab: 'build', // what the panel is for: 'build', 'zones' or 'display'. The board is the same in all three
  today: false, // downtown as it is now in place of the board
  colors: false, // the lots and buildings in the colors of their zones
  white: false, // every building and deck in white
  trees: true,
  lots: true, // the lot lines
  names: true,
  render: false, // the Render look from above. On the street it is on by itself
  day: 'sep', // the day and the hour of its light
  hour: 15,
  fit: 'lot', // what a new block fills: the whole 'lot', or the biggest straight 'box' in it
};

export const fresh = () => JSON.parse(JSON.stringify(DEFAULTS));

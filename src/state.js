/** What the app shows, and how. What is on the board is in changes.js. */
export const DEFAULTS = {
  tab: 'build', // what the panel is for: 'build', 'zones', 'display' or 'today'. The board is the same in the first three
  today: false, // downtown as it is now in place of the board
  colors: false, // the lots and buildings in the colors of their zones
  white: false, // every building and deck in white
  uses: false, // the floors in the colors of what they are for, over any of the looks
  trees: true,
  lots: true, // the lot lines
  names: true,
  life: true, // cars, people, the train and birds
  sound: false,
  render: false, // the Render look from above. On the street it is on by itself
  day: 'sep', // the day and the hour of its light
  hour: 15,
  layer: 'mass', // what the tools work on: the buildings and parking ('mass'), or the lots under them ('lot')
  fit: 'lot', // what a new block fills: the whole 'lot', or the biggest straight 'box' in it
  park: 'full', // what a new park starts with: 'grass', 'path', 'trees', or the 'full' layout
  square: false, // new parks are laid out at right angles. It follows the switch on the card of a park
};

export const fresh = () => JSON.parse(JSON.stringify(DEFAULTS));

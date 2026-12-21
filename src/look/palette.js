// Every color of the Render look, in one place. Change one here and it changes everywhere in that look.
// The white look and the zone colors keep their own colors, which are in src/styles/merrick.css.
export const PALETTE = {
  // the ground
  road: '#77777a', // asphalt
  bike: '#5d7f74', // bike lanes, asphalt with a tint
  paving: '#b3afa8', // concrete sidewalks
  brick: '#9a6a58', // brick pavers
  grass: '#64793f',
  open: '#b5ab98', // open lots, bare ground
  far: '#6f7d58', // the land past the edge of the board
  'paint-white': '#e6e4de',
  'paint-yellow': '#d8a431',
  bounce: '#7d7a74', // the ground as it lights the walls
  side: '#6d6a65', // the side of the board

  // new buildings take turns with these
  facades: [
    { kind: 'brick', color: '#87604f', joint: '#b3a89c' },
    { kind: 'plaster', color: '#d9d4ca' },
    { kind: 'brick', color: '#b89e84', joint: '#cfc5b6' },
    { kind: 'plaster', color: '#c4bdb1' },
    { kind: 'brick', color: '#7f5a4e', joint: '#a89a8e' },
  ],
  // townhouses: every house front has the next one, after the Coffee North townhomes in the renders, kept muted
  fronts: [
    { kind: 'brick', color: '#8a5d4f', joint: '#c4b9ac' },
    { kind: 'plaster', color: '#9ba4a3' }, // blue gray
    { kind: 'plaster', color: '#c4b48c' }, // ochre
    { kind: 'brick', color: '#a88470', joint: '#cfc5b6' },
    { kind: 'plaster', color: '#d3cdc0' }, // cream
  ],
  curtain: '#cfcfca', // the strips at the floor lines of a glass office
  flatRoof: '#b9b7b2', // the flat roofs of all of them
  stone: '#a9a499', // the ledges under shop windows, and the beams over them
  door: '#6a4a35', // the doors of shops, wood
  handle: '#b9b4a8',
  glass: '#6f8089', // shop windows, and darker in the windows above them
  frame: '#3a3c3e', // and what holds the glass
  blind: '#c9c4b8', // blinds behind the windows
  concrete: '#b4b0a8', // parking decks

  // what is there already
  now: '#a79c90', // buildings that stay
  house: '#d6cfc3',
  roof: '#6d625a',
  rail3d: '#8d8b87', // the station and the tracks
  land: '#7d8a62',
  lots: '#7b7b7e',
  water: '#4f6f7d',
  leaf: ['#5f7a35', '#6e8a3c', '#55702f'],
  trunk: '#5b4a3c',
};

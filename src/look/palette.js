// Every color of the Render look, in one place. Change one here and it changes everywhere in that look.
// The white look and the zone colors keep their own colors, which are in src/styles/merrick.css.

/** The usual view: a model town. Brighter than the Render look, which stays muted. */
export const TOWN = {
  // buildings take turns with these
  facades: ['#f0dcbc', '#d98a66', '#b9c6a4', '#efe7da', '#c66d52', '#a9c2cf', '#e7bd6a', '#dcb6a0'],
  // every house front of a row has the next one
  fronts: ['#c9705a', '#f0e4cc', '#8fb0bd', '#e2b464', '#a8b991'],
  curtain: ['#d7e3e6', '#cfd9d2', '#e6ded0'],
  stucco: ['#f2dcb6', '#e6b08c', '#d3dabf', '#f3e9d8', '#ebcb94'],
  modern: ['#5f6268', '#7a5146', '#b9b3a8', '#75706a'],
  siding: ['#f4f1ea', '#a9c0cc', '#c3ccb0', '#ecdcae', '#c9ccce'],
  // the bars of the glass fronts
  glassgrid: ['#454b52', '#57503f'],
  glassfins: ['#f4efe4', '#e2e6e6'],
  glassdiagonal: ['#f2f4f3'],
  glassmosaic: ['#9aa6ab'],
  mosaic: ['#2f86a6', '#8fc7c9', '#e7b24d'], // and the closed panes between them
  stuccowhite: ['#fbf7ee'],
  stuccosand: ['#f0d9b0'],
  stuccoyellow: ['#f3c65f'],
  stuccoterracotta: ['#d97b57'],
  stuccosage: ['#b7c79b'],
  stuccoblue: ['#96bcd6'],
  stuccogray: ['#b9bdc0'],
  roofs: ['#cfc8bd', '#c2c3c0', '#d8cfc2'],
  trim: '#fbf8f2',
  darkTrim: '#3d4045', // around the windows of modern brick
  pane: '#5f8596',
  // the facades of parking
  decks: { deckbrick: '#c66d52', deckstone: '#efe7da', deckrail: '#4b4e53', deckslat: '#6a675f', 'deckslat-light': '#c9ced0', 'deckslat-dark': '#40454a', deckfin: '#c08a58', 'deckfin-b': '#8f6440', deckplanter: '#b98d62', deckpanel: '#e9e2d2', 'deckpanel-b': '#a39c8e', deckbase: '#857c72', deckleaf0: '#6fa352', deckleaf1: '#83b85f', deckleaf2: '#5d9447' },
  // what is in the openings of parking that looks like its building, and behind it
  screens: { grille: '#6d7377', screen: '#8b857b', louvers: '#c9c1b2', glass: '#dfeef0', dark: '#2c2f33' },
  // the school, the churches, the clinic, the library and the firehouse. See landmarks.js
  civic: { 'civic-brown': '#a37c61', 'civic-red': '#b3614a', 'civic-orange': '#c17c54', 'civic-tan': '#cdaa84', 'civic-plaster': '#e4d9c4', 'civic-boards': '#f1efea', 'civic-trim': '#fbf9f4', 'civic-stone': '#e6dcc6', 'civic-pale': '#ccd6d1', 'civic-panel': '#b3b9bc', 'civic-seam': '#8d9397', 'civic-dark': '#555b61', 'civic-smoke': '#435b68', 'civic-smokelit': '#48606c', 'civic-pane': '#5f8596', 'civic-lit': '#5f8596', 'civic-reddoor': '#c43c30', 'civic-copper': '#79c0a6', 'civic-shingle': '#878a90', 'civic-brownroof': '#7d5e4d', 'civic-metal': '#a6afb4', 'civic-whiteroof': '#d9d7d1', 'civic-flat': '#c4c2bc', 'civic-unit': '#b2b5b7', 'civic-paver': '#cbb39c' },
  awnings: ['#c8452f', '#2f7a5c', '#e0a12c', '#2f5f9a', '#7d3f6d', '#d9733a'],
  signs: ['#22384f', '#7a2e26', '#2c5a45', '#b7791f', '#4b3a63', '#1f5f6b', '#8a4a1f', '#3b3b3b'],
};

export const PALETTE = {
  // the ground
  road: '#77777a', // asphalt
  bike: '#5d7f74', // bike lanes, asphalt with a tint
  paving: '#b3afa8', // concrete sidewalks
  brick: '#9a6a58', // brick pavers
  tactile: '#c4963c', // the strips with bumps where a sidewalk goes down to the street
  grass: '#64793f',
  open: '#b5ab98', // open lots, bare ground
  far: '#48602f', // trees far past the edge of the board
  infield: '#b3afa8', // the bare ground of the ball fields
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
  stucco: [
    { kind: 'stucco', color: '#d8c3a0', joint: '#ebe2d2' }, // sand. joint: the band at every floor, and the sills
    { kind: 'stucco', color: '#c4967a', joint: '#e6dac8' }, // clay
    { kind: 'stucco', color: '#dcd5c6', joint: '#c9bfae' }, // off white
    { kind: 'stucco', color: '#b7b79c', joint: '#e2dfd0' }, // sage
  ],
  modern: [
    { kind: 'longbrick', color: '#706c69', joint: '#918c87' }, // charcoal
    { kind: 'longbrick', color: '#523a31', joint: '#7d6b61' }, // dark brown
    { kind: 'longbrick', color: '#a9a297', joint: '#8f897f' }, // pale gray
  ],
  siding: [
    { kind: 'siding', color: '#dedbd3', joint: '#eeece6' }, // white
    { kind: 'siding', color: '#8fa0a8', joint: '#e4e2dc' }, // gray blue
    { kind: 'siding', color: '#a3a88f', joint: '#e4e2dc' }, // sage
    { kind: 'siding', color: '#cfc19a', joint: '#eeece6' }, // cream
    { kind: 'siding', color: '#a5a6a6', joint: '#e4e2dc' }, // gray
  ],
  // the bars of the glass fronts, as the strips above
  glassgrid: '#3c3e40',
  glassfins: '#cdc8bc',
  glassdiagonal: '#d5d6d3',
  glassmosaic: '#8b9194',
  mosaic: ['#3d6d80', '#8fb0b3', '#b98f4a'],
  // stucco in one color. joint: the band at every floor, and the sills
  stuccowhite: [{ kind: 'stucco', color: '#e3dfd6', joint: '#c9c3b7' }],
  stuccosand: [{ kind: 'stucco', color: '#d5bd95', joint: '#ebe2d2' }],
  stuccoyellow: [{ kind: 'stucco', color: '#cda356', joint: '#efe3c8' }],
  stuccoterracotta: [{ kind: 'stucco', color: '#b4694b', joint: '#ead9c6' }],
  stuccosage: [{ kind: 'stucco', color: '#98a27d', joint: '#e2dfd0' }],
  stuccoblue: [{ kind: 'stucco', color: '#7d97a8', joint: '#e3e4e1' }],
  stuccogray: [{ kind: 'stucco', color: '#9b9b99', joint: '#7f7f7e' }],
  flatRoof: '#b9b7b2', // the flat roofs of all of them
  stone: '#a9a499', // the ledges under shop windows, and the beams over them
  door: '#6a4a35', // the doors of shops, wood
  handle: '#b9b4a8',
  glass: '#6f8089', // shop windows, and darker in the windows above them
  frame: '#3a3c3e', // and what holds the glass
  blind: '#c9c4b8', // blinds behind the windows
  concrete: '#b4b0a8', // parking decks
  // the facades of parking
  deckbrick: '#8c5f4d',
  deckfloor: '#7f8182', // darker than the concrete, so the lines of the spaces show
  decktop: '#7f8182', // the same under the open sky
  joint: { 'civic-brown': '#b8a898', 'civic-red': '#b5a294', 'civic-orange': '#c1a995', 'civic-tan': '#c4b7a3', deckbrick: '#b9ac9e', 'paint-white': '#77777a', 'paint-yellow': '#77777a' }, // between bricks, and the street under worn paint
  deckstone: '#cfc8ba',
  deckrail: '#3a3c3e',
  deckslat: '#57544e', // the slats of parking that matches a building
  'deckslat-light': '#b9bec0', // and the ones of metal
  'deckslat-dark': '#3b4043',
  deckfin: '#a9764a',
  'deckfin-b': '#7d5638',
  deckplanter: '#8a6a4c',
  deckpanel: '#d9d1c0',
  'deckpanel-b': '#8d877b', // the sheet behind it
  deckbase: '#6f6a64', // the solid wall behind the facade
  deckleaf0: '#5f7a35',
  deckleaf1: '#7a9a45',
  deckleaf2: '#4d6a2c',
  inside: '#3b3a38', // the floor and the ceiling of a parking floor in a building
  // what is in the openings of one that looks like the building, and behind it
  screens: { grille: '#5b5e61', screen: '#77736b', louvers: '#a5a198', glass: '#d3dfe0', dark: '#1a1b1c' },

  // the school, the churches, the clinic, the library and the firehouse, after the user's pictures of them
  'civic-brown': '#87614c',
  'civic-red': '#8c5140',
  'civic-orange': '#a06747',
  'civic-tan': '#a98d6c',
  'civic-plaster': '#c9bfad',
  'civic-boards': '#e4e2dc',
  'civic-trim': '#e2dfd7',
  'civic-stone': '#c5bba7',
  'civic-pale': '#b4bdb9',
  'civic-panel': '#989c9e',
  'civic-seam': '#77797a',
  'civic-dark': '#34373a',
  'civic-smoke': '#46545c', // dark glass
  'civic-smokelit': '#46545c',
  'civic-pane': '#6f8089',
  'civic-lit': '#6f8089',
  'civic-reddoor': '#8e3229',
  'civic-copper': '#649c86',
  'civic-shingle': '#66686c',
  'civic-brownroof': '#6e5547',
  'civic-metal': '#a3a8aa',
  'civic-whiteroof': '#d6d4ce',
  'civic-flat': '#b4b2ac',
  'civic-unit': '#a0a2a1',
  'civic-paver': '#a08a76',

  // what is there already
  now: '#a79c90', // buildings that stay
  house: '#d6cfc3',
  roof: '#6d625a',
  rail3d: '#8d8b87', // the station and the tracks
  land: '#7d8a62',
  lots: '#7b7b7e',
  water: '#4f6f7d',
  pool: '#5b8c9c', // the water in a fountain
  'house-b': '#cdb9a2',
  'house-c': '#b9c2c4',
  'house-d': '#c9c7b0',
  'roof-b': '#7c6b60',
  awning: '#8f3c30',
  rail: '#3a3c3e', // the railing of a balcony
  unit: '#a5a6a4', // machines on the roofs
  leaf: ['#637f38', '#58742f', '#547036', '#768f3f'], // one for each shape in growth.js
  trunk: '#6b5d50',
};

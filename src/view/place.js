/* Pure: places in the model on the real map, and the text that goes with an exported view. */

/**
 * The one point that ties the model to the real map. at: the marker "Merrick Station (LIRR)" in the Rhino model, in ft east
 * and north of Sunrise Hwy and Merrick Ave. lat and lon: the station's place on Wikipedia, read on 2026-12-20.
 * https://en.wikipedia.org/wiki/Merrick_station
 */
export const STATION = { at: [387.5, 292], lat: 40.663769, lon: -73.550709 };

const FT = 0.3048,
  RAD = Math.PI / 180,
  F = STATION.lat * RAD,
  // meters in one degree here, on the usual model of the earth (WGS 84)
  LAT = 111132.954 - 559.822 * Math.cos(2 * F) + 1.175 * Math.cos(4 * F),
  LON = 111412.84 * Math.cos(F) - 93.5 * Math.cos(3 * F) + 0.118 * Math.cos(5 * F);

/** A point on the model's map, in ft east and north, to degrees. */
export const toLatLon = ([x, y]) => ({ lat: STATION.lat + ((y - STATION.at[1]) * FT) / LAT, lon: STATION.lon + ((x - STATION.at[0]) * FT) / LON });

const NAMES = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
/** A way on the map, as [east, north], in degrees clockwise from north and by name. */
export function compass([x, y]) {
  const from = (Math.atan2(x, y) / RAD + 360) % 360;
  return { from: Math.round(from * 10) / 10 + 0, name: NAMES[Math.round(from / 45) % 8] };
}

const ft = (n, digits = 0) => `${n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })} ft`;

/**
 * What goes with the pictures. at: the camera on the map, in ft. height: ft above the ground. way: where the middle of the
 * picture looks, as [east, north]. tilt: degrees up, or down when it is less than 0. lens: { high, wide } in degrees, or
 * null when the view has no vanishing point, with perPixel ft in each pixel. depth: ft to what is white and black. light:
 * the day, the time and the sun when the picture has them.
 */
export function cameraText({ made, size, at, height, way, tilt, lens, perPixel, depth, light }) {
  const p = toLatLon(at),
    c = compass(way),
    level = Math.abs(tilt) < 0.05;
  return `${[
    'Merrick Lab, exported view',
    `Made: ${made}`,
    `Pictures: ${size[0]} by ${size[1]} pixels, all from the same camera`,
    '',
    'CAMERA',
    `Latitude: ${p.lat.toFixed(6)}`,
    `Longitude: ${p.lon.toFixed(6)}`,
    `Height above the ground: ${ft(height, 1)}${lens ? '' : '. A view like this has no set distance, so this is only where the camera stands in the app'}`,
    `Direction: ${c.from} degrees from north, ${c.name}`,
    `Tilt: ${level ? 'level' : `${Math.abs(tilt).toFixed(1)} degrees ${tilt < 0 ? 'down' : 'up'}`}`,
    lens
      ? `Lens: ${lens.high.toFixed(1)} degrees from top to bottom, ${lens.wide.toFixed(1)} from side to side. The same height of view as a ${(12 / Math.tan((lens.high / 2) * RAD)).toFixed(1)} mm lens on a full frame camera`
      : `Lens: none. Lines that are parallel stay parallel. One pixel is ${perPixel.toFixed(2)} ft.`,
    ...(light ? ['', 'LIGHT', `Day and time: ${light.day}, ${light.time}`, `Sun: ${Math.abs(light.up).toFixed(1)} degrees ${light.up < 0 ? 'under' : 'over'} the horizon, ${light.from.toFixed(1)} degrees from north`] : []),
    '',
    'FILES',
    'render.png: the massing with plain materials',
    'lines.png: its edges only, on white',
    `depth.png: how far away everything is. White is ${ft(depth[0])} from the camera and black is ${ft(depth[1])} or more${lens ? '. The gray goes by 1 divided by the distance, so close things have more steps' : ', in even steps'}`,
    '',
    'The place on the map goes by one point, Merrick station at',
    `${STATION.lat}, ${STATION.lon} (Wikipedia). The north of the model is taken as true north.`,
  ].join('\n')}\n`;
}

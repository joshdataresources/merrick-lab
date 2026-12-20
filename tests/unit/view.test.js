import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { clock, DAYS, daylight, sunAt, towardSun } from '../../src/look/sun.js';
import { cameraText, compass, STATION, toLatLon } from '../../src/view/place.js';
import { zip } from '../../src/view/zip.js';

describe('the sun over Merrick', () => {
  const noon = (d) => Math.max(...Array.from({ length: 24 * 12 }, (_, i) => sunAt(d, i / 12).up));
  it('is as high at midday as the latitude makes it', () => {
    // 90 degrees less the latitude, and 23.44 more or less at the solstices
    expect(noon('jun')).toBeCloseTo(90 - STATION.lat + 23.44, 1);
    // within a degree: the equinox itself is a few hours off
    expect(Math.abs(noon('sep') - (90 - STATION.lat))).toBeLessThan(1);
    expect(noon('dec')).toBeCloseTo(90 - STATION.lat - 23.44, 1);
  });

  it('comes up in the east, is in the south at midday and sets in the west', () => {
    for (const d of Object.keys(DAYS)) {
      const { rise, set } = daylight(d);
      expect([sunAt(d, rise).up, sunAt(d, set).up].map((v) => Math.round(v) + 0)).toEqual([0, 0]);
      expect(sunAt(d, rise + 0.5).from).toBeLessThan(130);
      expect(sunAt(d, set - 0.5).from).toBeGreaterThan(230);
      expect(sunAt(d, (rise + set) / 2).from).toBeCloseTo(180, -1);
    }
    // a summer day is longer than 15 hours here, and a winter one is shorter than 9.5
    expect(daylight('jun').set - daylight('jun').rise).toBeGreaterThan(14.9);
    expect(daylight('dec').set - daylight('dec').rise).toBeLessThan(9.5);
  });

  it('is placed in the scene with east to the right and north away', () => {
    const [x, y, z] = towardSun({ from: 90, up: 0 });
    expect([x, y, z].map((v) => Math.round(v * 1000) / 1000 + 0)).toEqual([1, 0, 0]);
    expect(towardSun({ from: 0, up: 0 })[2]).toBeCloseTo(-1);
    expect(towardSun({ from: 10, up: 90 })[1]).toBeCloseTo(1);
    expect([clock(9), clock(12.5), clock(15.25), clock(0)]).toEqual(['9:00 am', '12:30 pm', '3:15 pm', '12:00 am']);
  });
});

describe('where the camera is on the real map', () => {
  it('goes by the station', () => {
    const at = toLatLon(STATION.at);
    expect([at.lat, at.lon]).toEqual([STATION.lat, STATION.lon]);
    // a minute of latitude is a nautical mile, 6,076 ft, give or take the shape of the earth
    const north = toLatLon([STATION.at[0], STATION.at[1] + 6076]);
    expect((north.lat - STATION.lat) * 60).toBeCloseTo(1, 1);
    expect(toLatLon([STATION.at[0] + 1000, STATION.at[1]]).lon).toBeGreaterThan(STATION.lon);
  });

  it('names directions from north, clockwise', () => {
    expect([[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1]].map((v) => compass(v))).toEqual([
      { from: 0, name: 'north' },
      { from: 90, name: 'east' },
      { from: 180, name: 'south' },
      { from: 270, name: 'west' },
      { from: 45, name: 'northeast' },
    ]);
  });

  it('is written out plainly, for a lens and for a view without one', () => {
    const base = { made: '2026-12-20 10:00', size: [1440, 900], at: [0, 0], height: 5, way: [0, 1], tilt: -3.2, depth: [10, 900], light: null };
    const a = cameraText({ ...base, lens: { high: 32, wide: 49.3 } });
    for (const t of ['1440 by 900 pixels', 'Latitude: 40.66', 'Longitude: -73.55', 'Height above the ground: 5.0 ft', 'Direction: 0 degrees from north, north', 'Tilt: 3.2 degrees down', 'Lens: 32.0 degrees from top to bottom, 49.3 from side to side', '41.8 mm']) expect(a).toContain(t);
    const b = cameraText({ ...base, lens: null, perPixel: 2.5 });
    expect(b).toContain('Lens: none. Lines that are parallel stay parallel. One pixel is 2.50 ft.');
    expect(a + b).not.toMatch(/NaN|undefined|null/);
  });
});

describe('the zip file', () => {
  it('opens with the usual tools, with every file as it was', () => {
    const files = { 'a.txt': new TextEncoder().encode('Merrick'), 'b.bin': Uint8Array.from({ length: 5000 }, (_, i) => (i * 7) % 256) },
      dir = mkdtempSync(join(tmpdir(), 'merrick-')),
      file = join(dir, 'view.zip');
    writeFileSync(file, zip(files, new Date(2026, 11, 20, 10, 30)));
    execFileSync('unzip', ['-qq', file, '-d', dir]);
    for (const n in files) expect(new Uint8Array(readFileSync(join(dir, n)))).toEqual(files[n]);
  });
});

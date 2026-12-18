import { geoArea } from 'd3';
import { describe, expect, it } from 'vitest';
import { CIRCLE_ANIMATION } from '../layers/animation';
import { assembleTracks } from '../layers/tracks';
import type { HazardEvent, HazardLayer } from '../layers/types';
import { binEvents, cellKeyAt, cellOutline, densityGrid, EARTH_RADIUS_KM } from './densityGrid';

const grid = densityGrid(250);

function layerOf(events: HazardEvent[]): HazardLayer {
  return {
    definition: {
      id: 'test', label: 'Test', color: '#fff', load: async () => [],
      animation: CIRCLE_ANIMATION, settings: [], formatValue: () => '',
    },
    events,
    times: Float64Array.from(events, (event) => event.time),
    coverage: [0, 1],
    source: '',
  };
}

const event = (time: number, lon: number, lat: number, pct = 0.5): HazardEvent =>
  ({ time, lon, lat, value: 5, pct, description: `${time}` });

describe('densityGrid', () => {
  it('makes cells of about the requested area away from the poles', () => {
    for (const band of grid.bands.filter(({ south }) => Math.abs(south) < 75)) {
      expect(band.cellAreaKm2 / 250 ** 2).toBeGreaterThan(0.9);
      expect(band.cellAreaKm2 / 250 ** 2).toBeLessThan(1.1);
    }
  });

  it('covers the whole sphere', () => {
    const total = grid.bands.reduce((sum, band) => sum + band.columns * band.cellAreaKm2, 0);
    expect(total / (4 * Math.PI * EARTH_RADIUS_KM ** 2)).toBeCloseTo(1, 6);
  });
});

describe('cellKeyAt', () => {
  it('treats the antimeridian from both sides as the same place', () => {
    expect(cellKeyAt(grid, 180, 10)).toBe(cellKeyAt(grid, -180, 10));
  });

  it('puts the poles into the outermost bands', () => {
    expect(Math.floor(cellKeyAt(grid, 0, 90) / grid.stride)).toBe(grid.bands.length - 1);
    expect(Math.floor(cellKeyAt(grid, 0, -90) / grid.stride)).toBe(0);
  });
});

describe('binEvents', () => {
  const tokyo = [event(1, 139.7, 35.6, 0.2), event(2, 139.71, 35.61, 0.9), event(3, 139.72, 35.62, 0.4)];
  const layer = layerOf([...tokyo, event(4, -70, -33)]);

  it('counts the events in each cell within the time range', () => {
    const cells = binEvents(grid, [layer], [0, 4]);
    expect([...cells.values()].map((cell) => cell.count)).toEqual([3]);
  });

  it('keeps the strongest event of the cell and a density close to the count', () => {
    const [cell] = binEvents(grid, [layer], [0, 4]).values();
    expect(cell.strongest.event.pct).toBe(0.9);
    expect(cell.density).toBeGreaterThan(2.7);
    expect(cell.density).toBeLessThan(3.3);
  });
});

describe('binEvents with tracks', () => {
  it('counts a track once in a cell however many of its positions fall there', () => {
    const tracks = assembleTracks([
      { trackId: 'a', event: event(1, 139.7, 35.6) },
      { trackId: 'a', event: event(2, 139.71, 35.61) },
      { trackId: 'b', event: event(3, 139.72, 35.62) },
    ]);
    const [cell] = binEvents(grid, [layerOf(tracks.flatMap((track) => [...track.points]))], [0, 4]).values();
    expect(cell.count).toBe(2);
  });
});

describe('cellOutline', () => {
  it('encloses the cell itself rather than the rest of the globe', () => {
    const band = grid.bands[50];
    const outline = cellOutline(band.south, band.north, 10, 10 + band.width);
    expect(geoArea(outline) * EARTH_RADIUS_KM ** 2).toBeCloseTo(band.cellAreaKm2, -2);
  });
});

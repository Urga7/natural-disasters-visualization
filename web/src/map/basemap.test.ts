import { geoArea } from 'd3';
import type { Polygon } from 'geojson';
import { describe, expect, it } from 'vitest';
import { basemapDetail, withLandInside } from './basemap';

describe('basemapDetail', () => {
  it('draws a cheaper coastline while the globe moves', () => {
    expect(basemapDetail(1, true)).toBe('coarse');
    expect(basemapDetail(1, false)).toBe('medium');
  });

  it('switches to the detailed coastline only when zoomed in', () => {
    expect(basemapDetail(4, false)).toBe('medium');
    expect(basemapDetail(20, true)).toBe('medium');
    expect(basemapDetail(20, false)).toBe('fine');
  });
});

describe('withLandInside', () => {
  const island: Polygon = { type: 'Polygon', coordinates: [[[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]]] };
  const inverted: Polygon = { type: 'Polygon', coordinates: [[...island.coordinates[0]].reverse()] };

  it('keeps correctly wound landmasses as they are', () => {
    expect(withLandInside(island)).toBe(island);
  });

  it('flips a landmass that would otherwise cover the rest of the globe', () => {
    expect(geoArea(inverted)).toBeGreaterThan(2 * Math.PI);
    expect(geoArea(withLandInside(inverted))).toBeCloseTo(geoArea(island));
  });
});

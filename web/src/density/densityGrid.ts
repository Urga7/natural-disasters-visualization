import type { Polygon } from 'geojson';
import { indexRange } from '../layers/indexRange';
import type { HazardEvent, HazardLayer, Track } from '../layers/types';
import type { TimeRange } from '../time/timeRange';

export const EARTH_RADIUS_KM = 6371;
export const DEFAULT_CELL_KM = 250;

const RADIANS = Math.PI / 180;
/** Keeps the cells around the poles proper four-sided cells instead of a single ring. */
const MIN_COLUMNS = 3;
/** Parallels are curves on the globe, so cell edges along them get a point at least every this many degrees. */
const EDGE_STEP_DEGREES = 1;

interface Band {
  south: number;
  north: number;
  columns: number;
  /** Degrees of longitude per cell. */
  width: number;
  cellAreaKm2: number;
}

/**
 * Latitude bands of equal height, each cut into as many cells as make them about as wide as they are tall. Every
 * cell covers roughly the same area, so a count per cell is a density, unlike on a plain latitude-longitude grid,
 * whose cells shrink towards the poles.
 */
export interface DensityGrid {
  cellKm: number;
  bandHeight: number;
  bands: readonly Band[];
  /** Cell keys are band × stride + column; the stride is more than any band's column count. */
  stride: number;
}

export interface DensityCell {
  key: number;
  south: number;
  north: number;
  west: number;
  east: number;
  center: [lon: number, lat: number];
  outline: Polygon;
  count: number;
  /** Events per layer id, for cells that mix hazards. */
  counts: Map<string, number>;
  /** Events per nominal cell area (cellKm × cellKm), which evens out the small differences in cell area. */
  density: number;
  /** The event with the highest percentile within its own hazard, so hazards can be compared. */
  strongest: { layer: HazardLayer; event: HazardEvent };
}

export function densityGrid(cellKm: number): DensityGrid {
  const bandCount = Math.max(1, Math.round(180 / (cellKm / EARTH_RADIUS_KM / RADIANS)));
  const bandHeight = 180 / bandCount;
  const bands = Array.from({ length: bandCount }, (_, i): Band => {
    const south = -90 + i * bandHeight;
    const north = south + bandHeight;
    const middle = (south + north) / 2;
    const columns = Math.max(MIN_COLUMNS, Math.round((360 * Math.cos(middle * RADIANS)) / bandHeight));
    const width = 360 / columns;
    const cellAreaKm2 = EARTH_RADIUS_KM ** 2 * width * RADIANS * (Math.sin(north * RADIANS) - Math.sin(south * RADIANS));
    return { south, north, columns, width, cellAreaKm2 };
  });
  return { cellKm, bandHeight, bands, stride: Math.max(...bands.map((band) => band.columns)) + 1 };
}

export function cellKeyAt(grid: DensityGrid, lon: number, lat: number): number {
  const band = Math.min(Math.floor((lat + 90) / grid.bandHeight), grid.bands.length - 1);
  const { columns, width } = grid.bands[band];
  const column = Math.min(Math.floor((((lon + 180) % 360) + 360) % 360 / width), columns - 1);
  return band * grid.stride + column;
}

/**
 * Counts the events of each layer inside the time range, keeping only cells with at least one event. A track counts
 * once in every cell it passes through, however many of its positions fall there.
 */
export function binEvents(grid: DensityGrid, layers: readonly HazardLayer[], timeRange: TimeRange): Map<number, DensityCell> {
  const cells = new Map<number, DensityCell>();
  const tracksInCell = new Map<number, Set<Track>>();
  for (const layer of layers) {
    const [from, to] = indexRange(layer.times, timeRange);
    for (let i = from; i < to; i++) {
      const event = layer.events[i];
      const key = cellKeyAt(grid, event.lon, event.lat);
      const cell = cells.get(key) ?? createCell(grid, key, layer, event);
      cells.set(key, cell);
      if (event.pct > cell.strongest.event.pct) cell.strongest = { layer, event };
      if (event.track && !firstVisit(tracksInCell, key, event.track)) continue;
      cell.count++;
      cell.counts.set(layer.definition.id, (cell.counts.get(layer.definition.id) ?? 0) + 1);
    }
  }
  for (const cell of cells.values()) {
    const band = grid.bands[Math.floor(cell.key / grid.stride)];
    cell.density = (cell.count * grid.cellKm ** 2) / band.cellAreaKm2;
  }
  return cells;
}

function firstVisit(tracksInCell: Map<number, Set<Track>>, key: number, track: Track): boolean {
  const tracks = tracksInCell.get(key) ?? new Set<Track>();
  tracksInCell.set(key, tracks);
  if (tracks.has(track)) return false;
  tracks.add(track);
  return true;
}

function createCell(grid: DensityGrid, key: number, layer: HazardLayer, event: HazardEvent): DensityCell {
  const band = grid.bands[Math.floor(key / grid.stride)];
  const column = key % grid.stride;
  const west = -180 + column * band.width;
  const east = west + band.width;
  const { south, north } = band;
  return {
    key,
    south,
    north,
    west,
    east,
    center: [(west + east) / 2, (south + north) / 2],
    outline: cellOutline(south, north, west, east),
    count: 0,
    counts: new Map(),
    density: 0,
    strongest: { layer, event },
  };
}

/** Clockwise when seen from outside the globe, which is how d3 tells a cell from everything but the cell. */
export function cellOutline(south: number, north: number, west: number, east: number): Polygon {
  const steps = Math.max(1, Math.ceil((east - west) / EDGE_STEP_DEGREES));
  const along = (lat: number, from: number, to: number) =>
    Array.from({ length: steps + 1 }, (_, i): [number, number] => [from + ((to - from) * i) / steps, lat]);
  const ring = [...along(north, west, east), ...along(south, east, west)];
  return { type: 'Polygon', coordinates: [[...ring, ring[0]]] };
}

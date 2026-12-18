import { scaleSequentialLog, type ScaleSequential } from 'd3';
import type { HazardLayer } from '../layers/types';
import type { TimeRange } from '../time/timeRange';
import { densityRamp } from '../theme';
import { binEvents, densityGrid, type DensityCell, type DensityGrid } from './densityGrid';

export interface DensityModel {
  layers: readonly HazardLayer[];
  timeRange: TimeRange;
  grid: DensityGrid;
  cells: ReadonlyMap<number, DensityCell>;
  /** Log scale, because a few cells on plate boundaries hold hundreds of times more events than most. */
  color: ScaleSequential<string>;
}

let cached: DensityModel | null = null;

/** Recomputed only when the layers, their filters, the time range or the cell size change. */
export function densityModel(layers: readonly HazardLayer[], timeRange: TimeRange, cellKm: number): DensityModel {
  if (cached && sameInputs(cached, layers, timeRange, cellKm)) return cached;
  const grid = densityGrid(cellKm);
  const cells = binEvents(grid, layers, timeRange);
  const ramp = densityRamp(layers.map((layer) => layer.definition.color));
  cached = { layers, timeRange, grid, cells, color: colorScale(cells, ramp) };
  return cached;
}

function colorScale(cells: ReadonlyMap<number, DensityCell>, ramp: (t: number) => string): ScaleSequential<string> {
  let low = Number.POSITIVE_INFINITY;
  let high = 0;
  for (const { density } of cells.values()) {
    low = Math.min(low, density);
    high = Math.max(high, density);
  }
  if (!Number.isFinite(low)) low = 1;
  return scaleSequentialLog(ramp).domain([low, Math.max(high, low * 10)]);
}

function sameInputs(model: DensityModel, layers: readonly HazardLayer[], timeRange: TimeRange, cellKm: number): boolean {
  return model.grid.cellKm === cellKm
    && model.timeRange[0] === timeRange[0]
    && model.timeRange[1] === timeRange[1]
    && model.layers.length === layers.length
    && model.layers.every((layer, i) => layer === layers[i]);
}

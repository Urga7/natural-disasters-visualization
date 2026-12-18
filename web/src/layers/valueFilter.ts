import { extent } from 'd3';
import type { HazardLayer } from './types';

export type ValueRange = readonly [min: number, max: number];

const filtered = new WeakMap<HazardLayer, { range: ValueRange; layer: HazardLayer }>();

export function valueExtent(layer: HazardLayer): ValueRange {
  const [min = 0, max = 0] = extent(layer.events, (event) => event.value);
  return [min, max];
}

/**
 * Keeps the events whose value lies in the range, inclusive. Asking again with the same range returns the same
 * object, so the map and timeline can tell by identity whether they need to rebuild anything.
 */
export function filterByValue(layer: HazardLayer, range: ValueRange): HazardLayer {
  const cached = filtered.get(layer);
  if (cached && cached.range[0] === range[0] && cached.range[1] === range[1]) return cached.layer;

  const events = layer.events.filter((event) => event.value >= range[0] && event.value <= range[1]);
  const result = events.length === layer.events.length
    ? layer
    : { ...layer, events, times: Float64Array.from(events, (event) => event.time) };
  filtered.set(layer, { range, layer: result });
  return result;
}

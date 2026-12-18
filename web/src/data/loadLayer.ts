import { extent } from 'd3';
import type { HazardEvent, HazardLayer, LayerDefinition } from '../layers/types';
import { DAY_MS, type TimeRange } from '../time/timeRange';
import type { Manifest, ManifestLayer } from './manifest';

export async function loadLayer(definition: LayerDefinition, manifest: Manifest): Promise<HazardLayer> {
  const events = await definition.load();
  events.sort((a, b) => a.time - b.time);
  const entry = manifest.layers[definition.id];
  return {
    definition,
    events,
    times: Float64Array.from(events, (event) => event.time),
    coverage: coverageOf(entry, events),
    source: entry?.source ?? '',
  };
}

function coverageOf(entry: ManifestLayer | undefined, events: readonly HazardEvent[]): TimeRange {
  const { first, last } = entry?.coverage ?? { first: null, last: null };
  if (first && last) return [Date.parse(first), Date.parse(last) + DAY_MS];
  const [start = 0, end = 0] = extent(events, (event) => event.time);
  return [start, end];
}

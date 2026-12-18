import type { TimeRange } from '../time/timeRange';
import type { AnimationConfig } from './animation';
import type { LayerSetting } from './settings';

export interface HazardEvent {
  time: number;
  lat: number;
  lon: number;
  value: number;
  /** Rank of the value within its own hazard (0–1), so values of different hazards can be compared. */
  pct: number;
  description: string;
  /** Set when the event is one position of a hazard that moves, such as a cyclone. */
  track?: Track;
}

/**
 * A hazard that moves, e.g. one cyclone: its positions in time order and the strongest of them. Filters, counts and
 * the density view treat a track as one hazard rather than as many events.
 */
export interface Track {
  id: string;
  points: readonly HazardEvent[];
  peak: HazardEvent;
}

export interface LayerDefinition {
  id: string;
  label: string;
  color: string;
  /** Reads the hazard's events from data/processed/, in any order. */
  load(): Promise<HazardEvent[]>;
  animation: AnimationConfig;
  /** What the user can adjust for this hazard, shown in the settings panel. */
  settings: readonly LayerSetting[];
  formatValue(event: HazardEvent): string;
}

export interface HazardLayer {
  definition: LayerDefinition;
  events: readonly HazardEvent[];
  times: Float64Array;
  coverage: TimeRange;
  source: string;
}

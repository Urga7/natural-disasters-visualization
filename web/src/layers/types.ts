import type { DSVRowString } from 'd3';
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
}

export interface LayerDefinition {
  id: string;
  label: string;
  color: string;
  file: string;
  animation: AnimationConfig;
  /** What the user can adjust for this hazard, shown in the settings panel. */
  settings: readonly LayerSetting[];
  parseRow(row: DSVRowString): HazardEvent | null;
  formatValue(event: HazardEvent): string;
}

export interface HazardLayer {
  definition: LayerDefinition;
  events: readonly HazardEvent[];
  times: Float64Array;
  coverage: TimeRange;
  source: string;
}

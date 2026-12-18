import { DEFAULT_CELL_KM, type DensityCell } from '../density/densityGrid';
import { defaultValues, rangeSetting, SETTING_IDS, type SettingValue, type SettingValues } from '../layers/settings';
import type { HazardEvent, HazardLayer } from '../layers/types';
import { filterByValue } from '../layers/valueFilter';
import { INITIAL_VIEW, type GlobeView } from '../map/globe';
import { DEFAULT_SPEED, type PlaybackSpeed } from '../playback/speed';
import type { TimeRange } from '../time/timeRange';
import type { ViewMode } from './viewMode';

export interface HoveredEvent {
  kind: 'event';
  layer: HazardLayer;
  event: HazardEvent;
  x: number;
  y: number;
  radius: number;
}

export interface HoveredCell {
  kind: 'cell';
  cell: DensityCell;
  x: number;
  y: number;
}

export type Hovered = HoveredEvent | HoveredCell;

export interface AppState {
  mode: ViewMode;
  view: GlobeView;
  visibleLayerIds: ReadonlySet<string>;
  /** The values of each hazard's settings, by layer id and then setting id. */
  layerSettings: ReadonlyMap<string, SettingValues>;
  densityCellKm: number;
  playhead: number;
  playing: boolean;
  speed: PlaybackSpeed;
  selection: TimeRange;
  hovered: Hovered | null;
}

export function initialState(range: TimeRange, layers: readonly HazardLayer[]): AppState {
  return {
    mode: 'animated',
    view: INITIAL_VIEW,
    visibleLayerIds: new Set(layers.map((layer) => layer.definition.id)),
    layerSettings: new Map(layers.map((layer) => [layer.definition.id, defaultValues(layer)])),
    densityCellKm: DEFAULT_CELL_KM,
    playhead: range[0],
    playing: false,
    speed: DEFAULT_SPEED,
    selection: range,
    hovered: null,
  };
}

export function settingsOf(state: AppState, layer: HazardLayer): SettingValues | undefined {
  return state.layerSettings.get(layer.definition.id);
}

export function withSetting(state: AppState, layer: HazardLayer, id: string, value: SettingValue): Pick<AppState, 'layerSettings'> {
  const values = new Map(settingsOf(state, layer));
  values.set(id, value);
  return withValues(state, layer, values);
}

export function withDefaultSettings(state: AppState, layer: HazardLayer): Pick<AppState, 'layerSettings'> {
  return withValues(state, layer, defaultValues(layer));
}

/** The layers that are switched on, holding only the events that pass their value filter. */
export function visibleLayers(state: AppState, layers: readonly HazardLayer[]): HazardLayer[] {
  return layers
    .filter((layer) => state.visibleLayerIds.has(layer.definition.id))
    .map((layer) => {
      const range = rangeSetting(settingsOf(state, layer), SETTING_IDS.valueRange);
      return range ? filterByValue(layer, range) : layer;
    });
}

function withValues(state: AppState, layer: HazardLayer, values: SettingValues): Pick<AppState, 'layerSettings'> {
  const layerSettings = new Map(state.layerSettings);
  layerSettings.set(layer.definition.id, values);
  return { layerSettings };
}

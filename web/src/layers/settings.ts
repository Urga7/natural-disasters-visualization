import { ALL_VIEWS, type ViewMode } from '../state/viewMode';
import { GLYPH_NAMES, scaleGlyphs, type AnimationConfig, type Glyph } from './animation';
import type { HazardLayer } from './types';
import { valueExtent, type ValueRange } from './valueFilter';

export type SettingValue = number | ValueRange;
export type SettingValues = ReadonlyMap<string, SettingValue>;

/** What the settings panel needs to show a control; it knows nothing about where the value is stored. */
interface SettingControlBase {
  id: string;
  label: string;
  /** The views in which the setting changes anything; the panel hides it in the others. */
  views: readonly ViewMode[];
}

export interface NumberControl extends SettingControlBase {
  kind: 'number';
  unit: string;
  min: number;
  max: number;
}

export interface RangeControl extends SettingControlBase {
  kind: 'range';
}

export type SettingControl = NumberControl | RangeControl;

/** A setting of one hazard: a control plus the default, which may depend on the hazard's data. */
export type LayerSetting =
  | (NumberControl & { defaultValue(layer: HazardLayer): number })
  | (RangeControl & { defaultValue(layer: HazardLayer): ValueRange });

/** Ids of the settings the map itself understands; a hazard's own settings use any other id. */
export const SETTING_IDS = {
  valueRange: 'valueRange',
  glyphScale: 'glyphScale',
  visibleSeconds: 'visibleSeconds',
} as const;

export function valueFilter(valueLabel: string): LayerSetting {
  return { kind: 'range', id: SETTING_IDS.valueRange, label: valueLabel, views: ALL_VIEWS, defaultValue: valueExtent };
}

export function glyphScale(glyph: Glyph): LayerSetting {
  return {
    kind: 'number',
    id: SETTING_IDS.glyphScale,
    label: `${GLYPH_NAMES[glyph]} size`,
    unit: '×',
    min: 0.05,
    max: 20,
    views: ['animated', 'interactive'],
    defaultValue: () => 1,
  };
}

export function visibleDuration(glyph: Glyph): LayerSetting {
  return {
    kind: 'number',
    id: SETTING_IDS.visibleSeconds,
    label: `${GLYPH_NAMES[glyph]} stays`,
    unit: 's, then fades',
    min: 0,
    max: 120,
    views: ['animated'],
    defaultValue: (layer) => layer.definition.animation.visibleSeconds,
  };
}

/** The settings every point hazard shares. A hazard can list its own settings after these. */
export function pointLayerSettings(valueLabel: string, glyph: Glyph): LayerSetting[] {
  return [valueFilter(valueLabel), glyphScale(glyph), visibleDuration(glyph)];
}

export function defaultValues(layer: HazardLayer): SettingValues {
  return new Map(layer.definition.settings.map((setting) => [setting.id, setting.defaultValue(layer)]));
}

export function numberSetting(values: SettingValues | undefined, id: string, fallback: number): number {
  const value = values?.get(id);
  return typeof value === 'number' ? value : fallback;
}

export function rangeSetting(values: SettingValues | undefined, id: string): ValueRange | null {
  const value = values?.get(id);
  return typeof value === 'object' ? value : null;
}

/** The hazard's animation with the user's glyph size and duration applied. */
export function configuredAnimation(layer: HazardLayer, values: SettingValues | undefined): AnimationConfig {
  const { animation } = layer.definition;
  return {
    ...scaleGlyphs(animation, numberSetting(values, SETTING_IDS.glyphScale, 1)),
    visibleSeconds: numberSetting(values, SETTING_IDS.visibleSeconds, animation.visibleSeconds),
  };
}

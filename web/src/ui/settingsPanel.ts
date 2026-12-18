import { DEFAULT_CELL_KM } from '../density/densityGrid';
import type { NumberControl, RangeControl, SettingControl, SettingValue } from '../layers/settings';
import type { HazardLayer } from '../layers/types';
import type { ValueRange } from '../layers/valueFilter';
import { settingsOf, withDefaultSettings, withSetting, type AppState } from '../state/appState';
import type { Store } from '../state/store';
import { bindNumberField } from './numberField';

/** A control together with where its value lives in the state. */
export interface BoundControl {
  control: SettingControl;
  read(state: AppState): SettingValue;
  write(value: SettingValue): void;
}

export interface SettingsGroup {
  title: string;
  color?: string;
  controls: readonly BoundControl[];
  /** Whether the group applies at all, e.g. only while its hazard is switched on. */
  isActive(state: AppState): boolean;
  reset(): void;
}

/** The parts of the state the panel shows; it redraws only when one of them changes. */
const WATCHED: readonly (keyof AppState)[] = ['mode', 'visibleLayerIds', 'layerSettings', 'densityCellKm'];

type Render = (state: AppState) => boolean;

export function layerSettingsGroup(store: Store<AppState>, layer: HazardLayer): SettingsGroup {
  const { id, label, color, settings } = layer.definition;
  return {
    title: label,
    color,
    controls: settings.map((setting) => ({
      control: setting,
      read: (state) => settingsOf(state, layer)?.get(setting.id) ?? setting.defaultValue(layer),
      write: (value) => store.update({ ...withSetting(store.current, layer, setting.id, value), hovered: null }),
    })),
    isActive: (state) => state.visibleLayerIds.has(id),
    reset: () => store.update({ ...withDefaultSettings(store.current, layer), hovered: null }),
  };
}

const CELL_SIZE: NumberControl = {
  kind: 'number',
  id: 'densityCellKm',
  label: 'Cell size',
  unit: 'km',
  min: 100,
  max: 2000,
  views: ['density'],
};

export function densitySettingsGroup(store: Store<AppState>): SettingsGroup {
  return {
    title: 'Density map',
    controls: [{
      control: CELL_SIZE,
      read: (state) => state.densityCellKm,
      write: (value) => {
        if (typeof value === 'number') store.update({ densityCellKm: value, hovered: null });
      },
    }],
    isActive: (state) => state.mode === 'density',
    reset: () => store.update({ densityCellKm: DEFAULT_CELL_KM, hovered: null }),
  };
}

/** A collapsible panel over the map with a collapsible group of settings per hazard or view. */
export function mountSettingsPanel(container: HTMLElement, store: Store<AppState>, groups: readonly SettingsGroup[]): void {
  const panel = document.createElement('details');
  panel.className = 'settings-panel';
  panel.open = true;
  panel.innerHTML = '<summary>Settings</summary>';
  container.append(panel);
  const renders = groups.map((group) => mountGroup(panel, group));

  const render = (state: AppState) => {
    const shown = renders.map((renderGroup) => renderGroup(state));
    panel.hidden = !shown.includes(true);
  };
  store.subscribe((state, previous) => {
    if (WATCHED.some((key) => state[key] !== previous[key])) render(state);
  });
  render(store.current);
}

function mountGroup(panel: HTMLElement, group: SettingsGroup): Render {
  const element = document.createElement('details');
  element.className = 'settings-group';
  element.open = true;
  if (group.color) element.style.setProperty('--group-color', group.color);
  const summary = document.createElement('summary');
  summary.textContent = group.title;
  element.append(summary);
  panel.append(element);

  const renders = group.controls.map((bound) => mountControl(element, bound));
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'reset-settings';
  reset.textContent = 'Reset to defaults';
  reset.addEventListener('click', group.reset);
  element.append(reset);

  return (state) => {
    const anyShown = renders.map((renderControl) => renderControl(state)).includes(true);
    element.hidden = !group.isActive(state) || !anyShown;
    return !element.hidden;
  };
}

function mountControl(parent: HTMLElement, bound: BoundControl): Render {
  const row = document.createElement('div');
  row.className = 'setting';
  parent.append(row);
  const show = bound.control.kind === 'number'
    ? mountNumber(row, bound.control, bound)
    : mountRange(row, bound.control, bound);

  return (state) => {
    row.hidden = !bound.control.views.includes(state.mode);
    if (!row.hidden) show(bound.read(state));
    return !row.hidden;
  };
}

function mountNumber(row: HTMLElement, control: NumberControl, bound: BoundControl): (value: SettingValue) => void {
  row.innerHTML = `
    <label class="setting-label" for="setting-${control.id}-${uniqueSuffix()}">${control.label}</label>
    <input type="text" inputmode="decimal" size="4">
    <span class="setting-unit">${control.unit}</span>`;
  const input = row.querySelector('input')!;
  input.id = row.querySelector('label')!.htmlFor;
  const field = bindNumberField(input, {
    accepts: (value) => value >= control.min && value <= control.max,
    onChange: (value) => bound.write(value),
  });
  return (value) => {
    if (typeof value === 'number') field.show(value);
  };
}

function mountRange(row: HTMLElement, control: RangeControl, bound: BoundControl): (value: SettingValue) => void {
  const name = control.label.toLowerCase();
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', control.label);
  row.innerHTML = `
    <span class="setting-label">${control.label}</span>
    <input type="text" inputmode="decimal" size="4" aria-label="Lowest ${name} shown">
    <span class="setting-unit">to</span>
    <input type="text" inputmode="decimal" size="4" aria-label="Highest ${name} shown">`;
  const [minInput, maxInput] = row.querySelectorAll('input');
  let current: ValueRange = [0, 0];
  const minField = bindNumberField(minInput, {
    accepts: (min) => min <= current[1],
    onChange: (min) => bound.write([min, current[1]]),
  });
  const maxField = bindNumberField(maxInput, {
    accepts: (max) => max >= current[0],
    onChange: (max) => bound.write([current[0], max]),
  });
  return (value) => {
    if (typeof value !== 'object') return;
    current = value;
    minField.show(value[0]);
    maxField.show(value[1]);
  };
}

let nextSuffix = 0;
function uniqueSuffix(): number {
  return nextSuffix++;
}

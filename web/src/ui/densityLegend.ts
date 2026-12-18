import { densityModel } from '../density/densityModel';
import type { HazardLayer } from '../layers/types';
import { visibleLayers, type AppState } from '../state/appState';
import type { Store } from '../state/store';
import { formatCount, formatMonth } from './format';

const GRADIENT_STOPS = 12;
const WATCHED: readonly (keyof AppState)[] = ['mode', 'selection', 'densityCellKm', 'layerSettings', 'visibleLayerIds'];
/** Ticks closer than this share of the bar to the end label are dropped so labels don't collide. */
const MIN_TICK_GAP = 0.14;

export function mountDensityLegend(container: HTMLElement, store: Store<AppState>, layers: readonly HazardLayer[]): void {
  const legend = document.createElement('div');
  legend.className = 'density-legend';
  legend.innerHTML = `
    <div class="density-legend-title"></div>
    <div class="density-legend-period"></div>
    <div class="density-legend-bar"></div>
    <div class="density-legend-ticks"></div>`;
  container.append(legend);
  const find = (selector: string) => legend.querySelector<HTMLElement>(selector)!;

  const render = (state: AppState) => {
    legend.hidden = state.mode !== 'density';
    if (legend.hidden) return;
    const shown = visibleLayers(state, layers);
    const model = densityModel(shown, state.selection, state.densityCellKm);
    const km = formatCount(state.densityCellKm);
    const [start, end] = state.selection;
    const what = shown.map((layer) => layer.definition.label).join(' and ') || 'Events';

    find('.density-legend-title').textContent = `${what} per ${km} × ${km} km cell`;
    find('.density-legend-period').textContent = model.cells.size
      ? `${formatMonth(new Date(start))} – ${formatMonth(new Date(end - 1))}, log scale`
      : 'No events in the selected period';
    const ramp = model.color.interpolator();
    const gradient = Array.from({ length: GRADIENT_STOPS }, (_, i) => ramp(i / (GRADIENT_STOPS - 1)));
    find('.density-legend-bar').style.background = `linear-gradient(to right, ${gradient.join(', ')})`;
    find('.density-legend-bar').hidden = model.cells.size === 0;
    find('.density-legend-ticks').replaceChildren(...ticks(model.color.domain() as [number, number]));
  };

  store.subscribe((state, previous) => {
    if (WATCHED.some((key) => state[key] !== previous[key])) render(state);
  });
  render(store.current);
}

/** Powers of ten across the range, plus the highest density so the reader sees the top of the scale. */
function ticks([low, high]: [number, number]): HTMLElement[] {
  const position = (value: number) => Math.log(value / low) / Math.log(high / low);
  const values: number[] = [];
  for (let power = 10 ** Math.ceil(Math.log10(low)); power < high; power *= 10) {
    if (1 - position(power) >= MIN_TICK_GAP) values.push(power);
  }
  values.push(high);
  return values.map((value) => {
    const tick = document.createElement('span');
    tick.textContent = formatCount(Math.round(value));
    tick.style.left = `${position(value) * 100}%`;
    return tick;
  });
}

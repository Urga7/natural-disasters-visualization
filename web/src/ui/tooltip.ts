import type { HazardLayer } from '../layers/types';
import type { AppState, HoveredCell, HoveredEvent } from '../state/appState';
import type { Store } from '../state/store';
import { formatCount, formatDate, formatMonth } from './format';

const OFFSET = 14;

export function mountTooltip(container: HTMLElement, store: Store<AppState>, layers: readonly HazardLayer[]): void {
  const tooltip = document.createElement('div');
  tooltip.className = 'tooltip';
  tooltip.hidden = true;
  container.append(tooltip);

  store.subscribe((state, previous) => {
    if (state.hovered === previous.hovered) return;
    const hovered = state.hovered;
    tooltip.hidden = hovered === null;
    if (!hovered) return;

    tooltip.replaceChildren(...(hovered.kind === 'event' ? eventLines(hovered) : cellLines(hovered, state, layers)));
    const { x, y } = hovered;
    const flip = x > container.clientWidth / 2;
    tooltip.style.left = flip ? '' : `${x + OFFSET}px`;
    tooltip.style.right = flip ? `${container.clientWidth - x + OFFSET}px` : '';
    tooltip.style.top = `${y + OFFSET}px`;
  });
}

function eventLines({ layer, event }: HoveredEvent): HTMLElement[] {
  if (event.track) {
    const { points } = event.track;
    const [first, last] = [points[0], points[points.length - 1]].map((point) => formatDate(new Date(point.time)));
    return [
      line('tooltip-title', layer.definition.label, layer.definition.color),
      line('tooltip-value', `Peak ${layer.definition.formatValue(event)} · ${formatDate(new Date(event.time))}`),
      line('tooltip-description', event.description),
      line('tooltip-description', `${first} – ${last}`),
    ];
  }
  return [
    line('tooltip-title', layer.definition.label, layer.definition.color),
    line('tooltip-value', `${layer.definition.formatValue(event)} · ${formatDate(new Date(event.time))}`),
    line('tooltip-description', event.description),
  ];
}

function cellLines({ cell }: HoveredCell, state: AppState, layers: readonly HazardLayer[]): HTMLElement[] {
  const counts = layers
    .filter(({ definition }) => cell.counts.has(definition.id))
    .map(({ definition }) => line('tooltip-title', `${definition.label}: ${formatCount(cell.counts.get(definition.id)!)}`, definition.color));
  const { layer, event } = cell.strongest;
  const [start, end] = state.selection;
  return [
    ...counts,
    line('tooltip-value', `Strongest ${layer.definition.formatValue(event)} · ${formatDate(new Date(event.time))}`),
    line('tooltip-description', event.description),
    line('tooltip-description', `Cell of about ${formatCount(state.densityCellKm)} × ${formatCount(state.densityCellKm)} km, ${formatMonth(new Date(start))} – ${formatMonth(new Date(end - 1))}`),
  ];
}

function line(className: string, text: string, color?: string): HTMLElement {
  const element = document.createElement('div');
  element.className = className;
  element.textContent = text;
  if (color) element.style.setProperty('--layer-color', color);
  return element;
}

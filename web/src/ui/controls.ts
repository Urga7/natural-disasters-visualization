import { countInRange } from '../layers/indexRange';
import { countedTimes } from '../layers/tracks';
import type { HazardLayer } from '../layers/types';
import { isSpeedUnit, SPEED_UNITS, unitLabel } from '../playback/speed';
import { visibleLayers, type AppState } from '../state/appState';
import { isViewMode, VIEW_MODES } from '../state/viewMode';
import type { Store } from '../state/store';
import type { TimeRange } from '../time/timeRange';
import { formatCount, formatDate, formatMonth } from './format';
import { bindNumberField } from './numberField';

export function mountControls(
  container: HTMLElement,
  store: Store<AppState>,
  layers: readonly HazardLayer[],
  range: TimeRange,
): void {
  container.innerHTML = `
    <h1>Natural disasters <span>${new Date(range[0]).getUTCFullYear()}–${new Date(range[1] - 1).getUTCFullYear()}</span></h1>
    <div class="mode-switch" role="group" aria-label="View">
      ${Object.entries(VIEW_MODES).map(([mode, label]) => `<button type="button" data-mode="${mode}">${label}</button>`).join('')}
    </div>
    <div class="mode-controls" data-for="animated">
      <button type="button" class="play"></button>
      <div class="speed" role="group" aria-label="Playback speed">
        <input class="speed-amount" type="text" inputmode="decimal" size="4" aria-label="Amount of data per second">
        <select class="speed-unit" aria-label="Unit">
          ${Object.keys(SPEED_UNITS).map((unit) => `<option value="${unit}"></option>`).join('')}
        </select>
        <span class="speed-suffix">per second</span>
      </div>
      <output class="playhead-date"></output>
    </div>
    <div class="mode-controls" data-for="interactive density">
      <output class="selection-summary"></output>
      <button type="button" class="reset-selection">Show all years</button>
    </div>
    <div class="layer-toggles" role="group" aria-label="Hazards">
      ${layers.map(({ definition }) => `
        <button type="button" class="layer-toggle" data-layer="${definition.id}" style="--layer-color: ${definition.color}">
          ${definition.label}
        </button>`).join('')}
    </div>`;

  const find = <T extends Element>(selector: string) => container.querySelector<T>(selector)!;
  const playButton = find<HTMLButtonElement>('.play');
  const speedAmount = find<HTMLInputElement>('.speed-amount');
  const speedUnit = find<HTMLSelectElement>('.speed-unit');
  const playheadDate = find<HTMLOutputElement>('.playhead-date');
  const selectionSummary = find<HTMLOutputElement>('.selection-summary');

  const togglePlay = () => {
    const { playing, playhead } = store.current;
    store.update({ playing: !playing, playhead: !playing && playhead >= range[1] ? range[0] : playhead });
  };

  container.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((button) =>
    button.addEventListener('click', () => {
      const mode = button.dataset.mode;
      if (isViewMode(mode)) store.update({ mode, playing: false, hovered: null });
    }),
  );
  playButton.addEventListener('click', togglePlay);
  const speedAmountField = bindNumberField(speedAmount, {
    accepts: (amount) => amount > 0,
    onChange: (amount) => store.update({ speed: { ...store.current.speed, amount } }),
  });
  speedUnit.addEventListener('change', () => {
    if (isSpeedUnit(speedUnit.value)) store.update({ speed: { ...store.current.speed, unit: speedUnit.value } });
  });
  find('.reset-selection').addEventListener('click', () => store.update({ selection: range, hovered: null }));
  container.querySelectorAll<HTMLButtonElement>('[data-layer]').forEach((button) =>
    button.addEventListener('click', () => {
      const ids = new Set(store.current.visibleLayerIds);
      const id = button.dataset.layer!;
      if (!ids.delete(id)) ids.add(id);
      store.update({ visibleLayerIds: ids, hovered: null });
    }),
  );
  document.addEventListener('keydown', (event) => {
    if (event.code !== 'Space' || store.current.mode !== 'animated') return;
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLButtonElement) return;
    event.preventDefault();
    togglePlay();
  });

  const renderSpeed = ({ speed }: AppState) => {
    speedAmountField.show(speed.amount);
    speedUnit.value = speed.unit;
    for (const option of speedUnit.options) {
      if (isSpeedUnit(option.value)) option.textContent = unitLabel(option.value, speed.amount);
    }
  };

  const render = (state: AppState) => {
    container.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((button) =>
      button.setAttribute('aria-pressed', String(button.dataset.mode === state.mode)));
    container.querySelectorAll<HTMLElement>('[data-for]').forEach((group) => {
      group.hidden = !group.dataset.for?.split(' ').includes(state.mode);
    });
    container.querySelectorAll<HTMLButtonElement>('[data-layer]').forEach((button) =>
      button.setAttribute('aria-pressed', String(state.visibleLayerIds.has(button.dataset.layer!))));

    playButton.textContent = state.playing ? 'Pause' : 'Play';
    renderSpeed(state);
    playheadDate.textContent = formatDate(new Date(state.playhead));

    const [start, end] = state.selection;
    const count = visibleLayers(state, layers).reduce((sum, layer) => sum + countInRange(countedTimes(layer), state.selection), 0);
    selectionSummary.textContent = `${formatMonth(new Date(start))} – ${formatMonth(new Date(end - 1))} · ${formatCount(count)} events`;
  };

  store.subscribe(render);
  render(store.current);
}

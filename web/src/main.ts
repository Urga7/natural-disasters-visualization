import './styles.css';
import { loadLayer } from './data/loadLayer';
import { loadManifest } from './data/manifest';
import { loadTemperature } from './data/temperature';
import { layerDefinitions } from './layers/registry';
import { MapView } from './map/mapView';
import { runPlayback } from './playback/playback';
import { initialState } from './state/appState';
import { Store } from './state/store';
import { yearsToRange } from './time/timeRange';
import { Timeline } from './timeline/timeline';
import { mountControls } from './ui/controls';
import { mountDensityLegend } from './ui/densityLegend';
import { densitySettingsGroup, layerSettingsGroup, mountSettingsPanel } from './ui/settingsPanel';
import { mountTooltip } from './ui/tooltip';

async function start(): Promise<void> {
  const status = document.querySelector<HTMLElement>('#status')!;
  try {
    const manifest = await loadManifest();
    const range = yearsToRange(manifest.window.start, manifest.window.end);
    status.textContent = `Loading ${layerDefinitions.map((layer) => layer.label.toLowerCase()).join(', ')}…`;
    const [layers, temperature] = await Promise.all([
      Promise.all(layerDefinitions.map((definition) => loadLayer(definition, manifest))),
      loadTemperature(),
    ]);

    const store = new Store(initialState(range, layers));
    const map = document.querySelector<HTMLElement>('#map')!;
    mountControls(document.querySelector<HTMLElement>('#controls')!, store, layers, range);
    new MapView(map, store, layers, range);
    mountTooltip(map, store, layers);
    mountSettingsPanel(map, store, [...layers.map((layer) => layerSettingsGroup(store, layer)), densitySettingsGroup(store)]);
    mountDensityLegend(map, store, layers);
    new Timeline(document.querySelector<HTMLElement>('#timeline')!, store, layers, temperature, range);
    runPlayback(store, range);
    status.remove();
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : String(error);
    status.classList.add('error');
  }
}

void start();

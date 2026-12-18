import { densityModel, type DensityModel } from '../density/densityModel';
import { cellKeyAt } from '../density/densityGrid';
import { animationTiming } from '../layers/animation';
import { indexRange } from '../layers/indexRange';
import { configuredAnimation, numberSetting, SETTING_IDS } from '../layers/settings';
import type { HazardLayer } from '../layers/types';
import { dataMsPerSecond } from '../playback/speed';
import { settingsOf, visibleLayers, type AppState } from '../state/appState';
import type { Store } from '../state/store';
import { theme } from '../theme';
import { DAY_MS, type TimeRange } from '../time/timeRange';
import { basemapDetail, drawBasemap, isDetailLoaded, loadFineLand, type BasemapDetail } from './basemap';
import { drawDensity, outlineCell } from './densityLayer';
import { cumulativeGlyphArea, interactiveOpacity } from './encoding';
import { EventRenderer, packEvents, type EventBuffer } from './eventRenderer';
import { globeFrame, type GlobeFrame, type GlobeView } from './globe';
import { attachGlobeControls } from './globeControls';
import { pickEvent, type PickTarget } from './picking';

/** How long the globe must stay still before the detailed coastline is drawn. */
const SETTLE_DELAY_MS = 150;

interface PackedLayer {
  layer: HazardLayer;
  data: Float32Array;
  buffer: EventBuffer;
  /** Running total of glyph areas at the layer's base size. */
  glyphArea: Float64Array;
}

interface DrawTarget extends PickTarget {
  buffer: EventBuffer;
  glyphArea: Float64Array;
  glyphScale: number;
}

/**
 * The globe, drawn as stacked canvases: basemap (2D), density cells (2D), events (WebGL) and an overlay (2D) that takes
 * the pointer and draws the hover highlight.
 */
export class MapView {
  private readonly basemap = createLayerCanvas();
  private readonly density = createLayerCanvas();
  private readonly events = createLayerCanvas();
  private readonly overlay = createLayerCanvas();
  private readonly renderer: EventRenderer;
  /** By layer id; repacked whenever the value filter hands over a different set of events. */
  private readonly packed = new Map<string, PackedLayer>();
  private width = 0;
  private height = 0;
  private pixelRatio = 1;
  private frameRequested = false;
  private paintedView: GlobeView | null = null;
  private settleTimer: number | undefined;

  constructor(
    private readonly container: HTMLElement,
    private readonly store: Store<AppState>,
    private readonly layers: readonly HazardLayer[],
    private readonly range: TimeRange,
  ) {
    this.overlay.classList.add('globe-controls');
    container.append(this.basemap, this.density, this.events, this.overlay);
    this.renderer = new EventRenderer(this.events);

    attachGlobeControls(this.overlay, store, {
      frame: () => this.frame(store.current.view),
      onHover: (x, y) => this.hover(x, y),
      onLeave: () => store.update({ hovered: null }),
    });
    new ResizeObserver(() => this.resize()).observe(container);
    store.subscribe(() => this.requestFrame());
  }

  private resize(): void {
    const { width, height } = this.container.getBoundingClientRect();
    if (width === 0 || height === 0) return;
    this.width = width;
    this.height = height;
    this.pixelRatio = window.devicePixelRatio || 1;
    for (const canvas of [this.basemap, this.density, this.overlay]) {
      canvas.width = Math.round(width * this.pixelRatio);
      canvas.height = Math.round(height * this.pixelRatio);
    }
    this.renderer.resize(width, height, this.pixelRatio);
    this.paintedView = null;
    this.requestFrame();
  }

  private requestFrame(): void {
    if (this.frameRequested || this.width === 0) return;
    this.frameRequested = true;
    requestAnimationFrame(() => {
      this.frameRequested = false;
      const state = this.store.current;
      const frame = this.frame(state.view);
      this.renderBasemap(state.view, frame);
      this.renderDensity(state, frame);
      this.renderEvents(state, frame);
      this.renderOverlay(state, frame);
    });
  }

  private renderBasemap(view: GlobeView, frame: GlobeFrame): void {
    if (view === this.paintedView) return;
    const isFirstPaint = this.paintedView === null;
    this.paintedView = view;
    window.clearTimeout(this.settleTimer);

    if (isFirstPaint) {
      this.paintSettledBasemap(view, frame);
    } else {
      this.paintBasemap(frame, basemapDetail(view.zoom, true));
      this.settleTimer = window.setTimeout(() => this.paintSettledBasemap(view, frame), SETTLE_DELAY_MS);
    }
  }

  private paintSettledBasemap(view: GlobeView, frame: GlobeFrame): void {
    if (this.paintedView !== view) return;
    const detail = basemapDetail(view.zoom, false);
    this.paintBasemap(frame, detail);
    if (!isDetailLoaded(detail)) void loadFineLand().then(() => this.paintSettledBasemap(view, frame));
  }

  private paintBasemap(frame: GlobeFrame, detail: BasemapDetail): void {
    const context = this.scaledContext(this.basemap);
    context.clearRect(0, 0, this.width, this.height);
    drawBasemap(context, frame, detail);
  }

  private renderDensity(state: AppState, frame: GlobeFrame): void {
    const context = this.scaledContext(this.density);
    context.clearRect(0, 0, this.width, this.height);
    if (state.mode === 'density') drawDensity(context, frame, this.densityModel(state));
  }

  private renderEvents(state: AppState, frame: GlobeFrame): void {
    this.renderer.beginFrame(frame);
    if (state.mode === 'density') return;
    const animated = state.mode === 'animated';
    const targets = this.targets(state);
    const glyphArea = targets.reduce(
      (sum, { glyphArea: totals, glyphScale, range: [from, to] }) => sum + (totals[to] - totals[from]) * glyphScale ** 2,
      0,
    );
    const staticOpacity = interactiveOpacity(glyphArea / (Math.PI * frame.scale ** 2));

    for (const strongPass of [false, true]) {
      for (const { layer, animation, buffer, range } of targets) {
        this.renderer.draw(buffer, range, {
          color: layer.definition.color,
          animation,
          animated,
          nowDays: (state.playhead - this.range[0]) / DAY_MS,
          ...animationTiming(animation, dataMsPerSecond(state.speed)),
          staticOpacity,
          strongPass,
        });
      }
    }
  }

  private renderOverlay(state: AppState, frame: GlobeFrame): void {
    const context = this.scaledContext(this.overlay);
    context.clearRect(0, 0, this.width, this.height);
    const { hovered } = state;
    if (hovered?.kind === 'cell') outlineCell(context, frame, hovered.cell);
    if (hovered?.kind !== 'event') return;
    context.beginPath();
    context.arc(hovered.x, hovered.y, hovered.radius + 3, 0, 2 * Math.PI);
    context.strokeStyle = theme.highlight;
    context.lineWidth = 2;
    context.stroke();
  }

  private hover(x: number, y: number): void {
    const state = this.store.current;
    const frame = this.frame(state.view);
    if (state.mode === 'interactive') {
      const hit = pickEvent(this.targets(state), frame, x, y);
      const current = state.hovered?.kind === 'event' ? state.hovered.event : null;
      if (hit?.event !== current) this.store.update({ hovered: hit && { kind: 'event', ...hit } });
    } else if (state.mode === 'density') {
      const model = this.densityModel(state);
      const onGlobe = Math.hypot(x - frame.center[0], y - frame.center[1]) < frame.scale;
      const place = onGlobe ? frame.projection.invert?.([x, y]) : null;
      const cell = place ? model.cells.get(cellKeyAt(model.grid, place[0], place[1])) : undefined;
      const current = state.hovered?.kind === 'cell' ? state.hovered.cell : undefined;
      if (cell !== current) this.store.update({ hovered: cell ? { kind: 'cell', cell, x, y } : null });
    }
  }

  private densityModel(state: AppState): DensityModel {
    return densityModel(visibleLayers(state, this.layers), state.selection, state.densityCellKm);
  }

  /** Animated: everything up to the playhead (older events are the traces). Interactive: the brushed range. */
  private targets(state: AppState): DrawTarget[] {
    const timeWindow: TimeRange = state.mode === 'animated' ? [Number.NEGATIVE_INFINITY, state.playhead] : state.selection;
    return visibleLayers(state, this.layers).map((layer) => {
      const { data, buffer, glyphArea } = this.pack(layer);
      const values = settingsOf(state, layer);
      const animation = configuredAnimation(layer, values);
      const glyphScale = numberSetting(values, SETTING_IDS.glyphScale, 1);
      return { layer, animation, packed: data, buffer, glyphArea, glyphScale, range: indexRange(layer.times, timeWindow) };
    });
  }

  private pack(layer: HazardLayer): PackedLayer {
    const { id } = layer.definition;
    const existing = this.packed.get(id);
    if (existing?.layer === layer) return existing;
    if (existing) this.renderer.deleteBuffer(existing.buffer);
    const data = packEvents(layer, this.range[0]);
    const packed = {
      layer,
      data,
      buffer: this.renderer.createBuffer(data),
      glyphArea: cumulativeGlyphArea(data, layer.definition.animation),
    };
    this.packed.set(id, packed);
    return packed;
  }

  private frame(view: GlobeView): GlobeFrame {
    return globeFrame(view, this.width, this.height);
  }

  private scaledContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
    const context = canvas.getContext('2d')!;
    context.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    return context;
  }
}

function createLayerCanvas(): HTMLCanvasElement {
  return document.createElement('canvas');
}

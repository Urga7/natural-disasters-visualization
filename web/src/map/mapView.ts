import { densityModel, type DensityModel } from '../density/densityModel';
import { cellKeyAt } from '../density/densityGrid';
import type { HazardLayer } from '../layers/types';
import { visibleLayers, type AppState, type Hovered } from '../state/appState';
import type { Store } from '../state/store';
import { theme } from '../theme';
import type { TimeRange } from '../time/timeRange';
import { basemapDetail, drawBasemap, isDetailLoaded, loadFineLand, type BasemapDetail } from './basemap';
import { drawDensity, outlineCell } from './densityLayer';
import { outlineTrack } from './trackOutline';
import { globeFrame, type GlobeFrame, type GlobeView } from './globe';
import { attachGlobeControls } from './globeControls';
import { HazardPainter } from './hazardPainter';

/** How long the globe must stay still before the detailed coastline is drawn. */
const SETTLE_DELAY_MS = 150;

/**
 * The globe, drawn as stacked canvases: basemap (2D), density cells (2D), events (WebGL) and an overlay (2D) that takes
 * the pointer and draws the hover highlight.
 */
export class MapView {
  private readonly basemap = createLayerCanvas();
  private readonly density = createLayerCanvas();
  private readonly events = createLayerCanvas();
  private readonly overlay = createLayerCanvas();
  private readonly hazards: HazardPainter;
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
    range: TimeRange,
  ) {
    this.overlay.classList.add('globe-controls');
    container.append(this.basemap, this.density, this.events, this.overlay);
    this.hazards = new HazardPainter(this.events, layers, range[0]);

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
    this.hazards.resize(width, height, this.pixelRatio);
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
      this.hazards.draw(state, frame);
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

  private renderOverlay(state: AppState, frame: GlobeFrame): void {
    const context = this.scaledContext(this.overlay);
    context.clearRect(0, 0, this.width, this.height);
    const { hovered } = state;
    if (hovered?.kind === 'cell') outlineCell(context, frame, hovered.cell);
    if (hovered?.kind !== 'event') return;
    if (hovered.event.track) {
      outlineTrack(context, frame, hovered.event.track);
      return;
    }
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
      const hit = this.hazards.pick(state, frame, x, y);
      if (!sameTarget(hit, state.hovered)) this.store.update({ hovered: hit });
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

  private frame(view: GlobeView): GlobeFrame {
    return globeFrame(view, this.width, this.height);
  }

  private scaledContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
    const context = canvas.getContext('2d')!;
    context.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    return context;
  }
}

/** Moving along the same track keeps the tooltip where it is instead of chasing the pointer. */
function sameTarget(hit: Hovered | null, current: Hovered | null): boolean {
  if (hit?.kind !== 'event' || current?.kind !== 'event') return hit === current;
  return hit.event === current.event;
}

function createLayerCanvas(): HTMLCanvasElement {
  return document.createElement('canvas');
}

import {
  axisBottom,
  brushX,
  interpolateRdBu,
  max,
  pointer,
  scaleDiverging,
  scaleLinear,
  scaleUtc,
  select,
  type BrushBehavior,
  type D3BrushEvent,
  type Selection,
  utcMonth,
} from 'd3';
import type { AnnualAnomaly } from '../data/temperature';
import { countedTimes } from '../layers/tracks';
import type { HazardLayer } from '../layers/types';
import { visibleLayers, type AppState } from '../state/appState';
import type { Store } from '../state/store';
import { clampToRange, type TimeRange } from '../time/timeRange';
import { monthlyCounts, type MonthBin } from './monthlyCounts';

const MARGIN = { left: 150, right: 24 };
const HISTOGRAM = { top: 10, height: 64 };
const STRIPES = { top: 80, height: 16 };
const AXIS_TOP = 100;
const HEIGHT = 124;

interface StackedBar {
  layer: HazardLayer;
  bin: MonthBin;
  base: number;
}

export class Timeline {
  private readonly svg: Selection<SVGSVGElement, unknown, null, undefined>;
  private readonly x = scaleUtc();
  /** By layer id; recounted whenever the value filter hands over a different set of events. */
  private readonly countsByLayer = new Map<string, { layer: HazardLayer; bins: MonthBin[] }>();
  private readonly brush: BrushBehavior<unknown>;
  private width = 0;
  private brushing = false;

  constructor(
    private readonly container: HTMLElement,
    private readonly store: Store<AppState>,
    private readonly layers: readonly HazardLayer[],
    private readonly temperature: readonly AnnualAnomaly[],
    private readonly range: TimeRange,
  ) {
    this.svg = select(container).append('svg').attr('class', 'timeline').attr('height', HEIGHT);
    this.x.domain(range);

    this.svg.append('text').attr('class', 'row-label').attr('x', 0).attr('y', HISTOGRAM.top + HISTOGRAM.height / 2).text('Events per month');
    this.svg.append('text').attr('class', 'row-label').attr('x', 0).attr('y', STRIPES.top + STRIPES.height / 2).text('Temperature anomaly');
    this.svg.append('g').attr('class', 'bars');
    this.svg.append('g').attr('class', 'stripes');
    this.svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${AXIS_TOP})`);
    this.svg.append('rect').attr('class', 'seek-area');
    this.svg.append('g').attr('class', 'playhead').call((g) => {
      g.append('line').attr('y1', HISTOGRAM.top - 4).attr('y2', STRIPES.top + STRIPES.height + 4);
      g.append('path').attr('d', 'M-6,0 L6,0 L0,8 Z').attr('transform', `translate(0,${HISTOGRAM.top - 8})`);
    });

    this.brush = brushX().on('brush end', (event: D3BrushEvent<unknown>) => this.brushed(event));
    this.svg.append('g').attr('class', 'brush');
    this.listenForSeeking();

    new ResizeObserver(() => this.resize()).observe(container);
    store.subscribe((state, previous) => this.update(state, previous));
  }

  private resize(): void {
    this.width = this.container.getBoundingClientRect().width;
    if (this.width === 0) return;
    this.svg.attr('width', this.width);
    this.x.range([MARGIN.left, this.width - MARGIN.right]);

    this.svg.select<SVGGElement>('.axis').call(axisBottom(this.x).ticks(this.width / 90).tickSizeOuter(0));
    this.svg.select('.seek-area')
      .attr('x', MARGIN.left)
      .attr('y', HISTOGRAM.top)
      .attr('width', this.width - MARGIN.left - MARGIN.right)
      .attr('height', STRIPES.top + STRIPES.height - HISTOGRAM.top);
    this.brush.extent([[MARGIN.left, HISTOGRAM.top], [this.width - MARGIN.right, STRIPES.top + STRIPES.height]]);
    this.svg.select<SVGGElement>('.brush').call(this.brush);

    this.drawStripes();
    this.drawBars(this.store.current);
    this.update(this.store.current, null);
  }

  private update(state: AppState, previous: AppState | null): void {
    if (this.width === 0) return;
    const animated = state.mode === 'animated';
    this.svg.select('.playhead').attr('display', animated ? null : 'none').attr('transform', `translate(${this.x(state.playhead)},0)`);
    this.svg.select('.seek-area').attr('display', animated ? null : 'none');
    this.svg.select('.brush').attr('display', animated ? 'none' : null);

    if (previous?.visibleLayerIds !== state.visibleLayerIds || previous?.layerSettings !== state.layerSettings) this.drawBars(state);
    const selectionChanged = previous?.selection !== state.selection || previous?.mode !== state.mode;
    if (selectionChanged && !this.brushing) this.moveBrush(state.selection);
  }

  private drawBars(state: AppState): void {
    const bars = this.stackedBars(visibleLayers(state, this.layers));
    const top = max(bars, (bar) => bar.base + bar.bin.count) ?? 0;
    const y = scaleLinear().domain([0, top || 1]).range([HISTOGRAM.top + HISTOGRAM.height, HISTOGRAM.top]);

    this.svg.select('.bars')
      .selectAll('rect')
      .data(bars)
      .join('rect')
      .attr('x', (bar) => this.x(bar.bin.start))
      .attr('width', (bar) => Math.max(this.x(bar.bin.end) - this.x(bar.bin.start) - 0.5, 0.5))
      .attr('y', (bar) => y(bar.base + bar.bin.count))
      .attr('height', (bar) => y(bar.base) - y(bar.base + bar.bin.count))
      .attr('fill', (bar) => bar.layer.definition.color);
  }

  private stackedBars(layers: readonly HazardLayer[]): StackedBar[] {
    const bars: StackedBar[] = [];
    const totals = new Map<number, number>();
    for (const layer of layers) {
      for (const bin of this.monthlyCounts(layer)) {
        const base = totals.get(bin.start) ?? 0;
        bars.push({ layer, bin, base });
        totals.set(bin.start, base + bin.count);
      }
    }
    return bars;
  }

  private monthlyCounts(layer: HazardLayer): MonthBin[] {
    const { id } = layer.definition;
    const cached = this.countsByLayer.get(id);
    if (cached?.layer === layer) return cached.bins;
    const bins = monthlyCounts(countedTimes(layer), this.range);
    this.countsByLayer.set(id, { layer, bins });
    return bins;
  }

  private drawStripes(): void {
    const extreme = max(this.temperature, (year) => Math.abs(year.anomaly)) ?? 1;
    const color = scaleDiverging(interpolateRdBu).domain([extreme, 0, -extreme]);
    this.svg.select('.stripes')
      .selectAll('rect')
      .data(this.temperature)
      .join('rect')
      .attr('x', (year) => this.x(Date.UTC(year.year, 0, 1)))
      .attr('width', (year) => this.x(Date.UTC(year.year + 1, 0, 1)) - this.x(Date.UTC(year.year, 0, 1)))
      .attr('y', STRIPES.top)
      .attr('height', STRIPES.height)
      .attr('fill', (year) => color(year.anomaly))
      .selectAll('title')
      .data((year) => [year])
      .join('title')
      .text((year) => `${year.year}: ${year.anomaly >= 0 ? '+' : ''}${year.anomaly.toFixed(2)} °C vs. 1951–1980`);
  }

  private listenForSeeking(): void {
    const seek = (event: PointerEvent) => {
      const [px] = pointer(event, this.svg.node());
      this.store.update({ playhead: clampToRange(this.x.invert(px).getTime(), this.range) });
    };
    this.svg.select<SVGRectElement>('.seek-area')
      .on('pointerdown', (event: PointerEvent) => {
        (event.target as Element).setPointerCapture(event.pointerId);
        seek(event);
      })
      .on('pointermove', (event: PointerEvent) => {
        if (event.buttons === 1) seek(event);
      });
  }

  private brushed(event: D3BrushEvent<unknown>): void {
    if (!event.sourceEvent) return;
    const pixels = event.selection as [number, number] | null;
    const selection = pixels ? this.wholeMonths(pixels) : this.range;
    this.brushing = event.type !== 'end';
    if (selection[0] !== this.store.current.selection[0] || selection[1] !== this.store.current.selection[1]) {
      this.store.update({ selection, hovered: null });
    }
    if (event.type === 'end') this.moveBrush(selection);
  }

  private wholeMonths([left, right]: [number, number]): TimeRange {
    const start = utcMonth.round(this.x.invert(left));
    const end = utcMonth.round(this.x.invert(right));
    const atLeastOneMonth = end > start ? end : utcMonth.offset(start, 1);
    return [clampToRange(start.getTime(), this.range), clampToRange(atLeastOneMonth.getTime(), this.range)];
  }

  private moveBrush([start, end]: TimeRange): void {
    const isFullRange = start === this.range[0] && end === this.range[1];
    this.svg.select<SVGGElement>('.brush').call(this.brush.move, isFullRange ? null : [this.x(start), this.x(end)]);
  }
}

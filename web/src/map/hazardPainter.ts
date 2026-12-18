import { animationTiming, type AnimationConfig } from '../layers/animation';
import { indexRange } from '../layers/indexRange';
import { configuredAnimation, numberSetting, SETTING_IDS } from '../layers/settings';
import { tracksOf } from '../layers/tracks';
import type { HazardLayer } from '../layers/types';
import { dataMsPerSecond } from '../playback/speed';
import { settingsOf, visibleLayers, type AppState, type HoveredEvent } from '../state/appState';
import { DAY_MS, type TimeRange } from '../time/timeRange';
import { cumulativeGlyphArea, interactiveOpacity, trackOpacity } from './encoding';
import { EventRenderer, packEvents, type DrawSettings, type EventBuffer } from './eventRenderer';
import type { GlobeFrame } from './globe';
import { pickEvent, pickTrack, type PickTarget, type TrackPickTarget } from './picking';
import { positionsAt } from './storms';
import { packSegments, TRACK_WIDTH, TrackRenderer, type Segments } from './trackRenderer';
import { clear, createContext } from './webgl';

/** Storm glyphs turn this many radians per second on screen. */
const SPIN_RATE = 1.2;

interface PackedPoints {
  layer: HazardLayer;
  data: Float32Array;
  buffer: EventBuffer;
  /** Running total of glyph areas at the layer's base size. */
  glyphArea: Float64Array;
}

interface PackedTracks {
  layer: HazardLayer;
  segments: Segments;
  buffer: WebGLBuffer;
  /** Where the moving hazards are right now, rewritten every frame. */
  positions: EventBuffer;
}

interface PointTarget extends PickTarget {
  buffer: EventBuffer;
  glyphArea: number;
}

interface TrackTarget extends TrackPickTarget {
  packed: PackedTracks;
  animation: AnimationConfig;
}

/**
 * Draws every switched-on hazard on the WebGL canvas. Point hazards are glyphs; moving hazards are tracks with a glyph
 * where each one is now. Data is packed once per layer and filter result, so only uniforms change between frames.
 */
export class HazardPainter {
  private readonly gl: WebGL2RenderingContext;
  private readonly glyphs: EventRenderer;
  private readonly lines: TrackRenderer;
  private readonly points = new Map<string, PackedPoints>();
  private readonly tracks = new Map<string, PackedTracks>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly layers: readonly HazardLayer[],
    /** Days on the GPU are counted from here. */
    private readonly epoch: number,
  ) {
    this.gl = createContext(canvas);
    this.glyphs = new EventRenderer(this.gl);
    this.lines = new TrackRenderer(this.gl);
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.canvas.width = Math.round(width * pixelRatio);
    this.canvas.height = Math.round(height * pixelRatio);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  draw(state: AppState, frame: GlobeFrame): void {
    clear(this.gl);
    if (state.mode === 'density') return;
    const animated = state.mode === 'animated';
    const nowDays = (state.playhead - this.epoch) / DAY_MS;
    const { pointTargets, trackTargets } = this.targets(state);
    const msPerSecond = dataMsPerSecond(state.speed);

    const staticTrackOpacity = animated ? 1 : trackOpacity(countTracks(trackTargets));
    for (const { layer, packed, range, animation, width } of trackTargets) {
      this.lines.draw(packed.buffer, range, frame, {
        color: layer.definition.color,
        animated,
        nowDays,
        ...animationTiming(animation, msPerSecond),
        traceOpacity: animation.traceOpacity,
        staticOpacity: staticTrackOpacity,
        width,
      });
    }

    const glyphArea = pointTargets.reduce((sum, target) => sum + target.glyphArea, 0);
    const shared = { animated, nowDays, staticOpacity: interactiveOpacity(glyphArea / (Math.PI * frame.scale ** 2)) };
    for (const strongPass of [false, true]) {
      for (const { layer, animation, buffer, range } of pointTargets) {
        this.glyphs.draw(buffer, range, frame, this.glyphSettings(layer, animation, msPerSecond, { ...shared, strongPass }));
      }
      if (!animated) continue;
      for (const { layer, packed, animation } of trackTargets) {
        this.glyphs.updateBuffer(packed.positions, positionsAt(layer, animation, state.playhead, this.epoch));
        this.glyphs.draw(packed.positions, [0, packed.positions.count], frame, this.glyphSettings(layer, animation, msPerSecond, {
          animated: false,
          nowDays,
          staticOpacity: 1,
          strongPass,
        }));
      }
    }
  }

  /** In the interactive view: the glyph or track under the pointer. Glyphs win, since they are the smaller target. */
  pick(state: AppState, frame: GlobeFrame, x: number, y: number): HoveredEvent | null {
    const { pointTargets, trackTargets } = this.targets(state);
    const hit = pickEvent(pointTargets, frame, x, y);
    if (hit) return { kind: 'event', ...hit };
    const trackHit = pickTrack(trackTargets, frame, x, y);
    return trackHit && { kind: 'event', layer: trackHit.layer, event: trackHit.track.peak, x, y, radius: 0 };
  }

  private glyphSettings(
    layer: HazardLayer,
    animation: AnimationConfig,
    msPerSecond: number,
    settings: Pick<DrawSettings, 'animated' | 'nowDays' | 'staticOpacity' | 'strongPass'>,
  ): DrawSettings {
    return {
      ...settings,
      color: layer.definition.color,
      animation,
      ...animationTiming(animation, msPerSecond),
      spinPhase: (performance.now() / 1000) * SPIN_RATE,
    };
  }

  /** Animated: everything up to the playhead (older events are the traces). Interactive: the brushed range. */
  private targets(state: AppState): { pointTargets: PointTarget[]; trackTargets: TrackTarget[] } {
    const timeWindow: TimeRange = state.mode === 'animated' ? [Number.NEGATIVE_INFINITY, state.playhead] : state.selection;
    const pointTargets: PointTarget[] = [];
    const trackTargets: TrackTarget[] = [];
    for (const layer of visibleLayers(state, this.layers)) {
      const values = settingsOf(state, layer);
      const animation = configuredAnimation(layer, values);
      if (tracksOf(layer).length > 0) {
        const packed = this.packTracks(layer);
        const widthScale = numberSetting(values, SETTING_IDS.trackWidth, 1);
        trackTargets.push({
          layer,
          packed,
          animation,
          segments: packed.segments,
          range: indexRange(packed.segments.startTimes, timeWindow),
          width: { min: TRACK_WIDTH.min * widthScale, max: TRACK_WIDTH.max * widthScale },
        });
      } else {
        const packed = this.packPoints(layer);
        const range = indexRange(layer.times, timeWindow);
        const glyphScale = numberSetting(values, SETTING_IDS.glyphScale, 1);
        const glyphArea = (packed.glyphArea[range[1]] - packed.glyphArea[range[0]]) * glyphScale ** 2;
        pointTargets.push({ layer, animation, packed: packed.data, buffer: packed.buffer, glyphArea, range });
      }
    }
    return { pointTargets, trackTargets };
  }

  private packPoints(layer: HazardLayer): PackedPoints {
    const { id } = layer.definition;
    const existing = this.points.get(id);
    if (existing?.layer === layer) return existing;
    if (existing) this.glyphs.deleteBuffer(existing.buffer);
    const data = packEvents(layer, this.epoch);
    const packed = {
      layer,
      data,
      buffer: this.glyphs.createBuffer(data),
      glyphArea: cumulativeGlyphArea(data, layer.definition.animation),
    };
    this.points.set(id, packed);
    return packed;
  }

  private packTracks(layer: HazardLayer): PackedTracks {
    const { id } = layer.definition;
    const existing = this.tracks.get(id);
    if (existing?.layer === layer) return existing;
    if (existing) this.lines.deleteBuffer(existing.buffer);
    const segments = packSegments(layer, layer.definition.animation, this.epoch);
    const packed = {
      layer,
      segments,
      buffer: this.lines.createBuffer(segments),
      positions: existing?.positions ?? this.glyphs.createBuffer(new Float32Array(0), this.gl.DYNAMIC_DRAW),
    };
    this.tracks.set(id, packed);
    return packed;
  }
}

function countTracks(targets: readonly TrackTarget[]): number {
  return targets.reduce((sum, { segments, range: [from, to] }) => sum + new Set(segments.tracks.slice(from, to)).size, 0);
}

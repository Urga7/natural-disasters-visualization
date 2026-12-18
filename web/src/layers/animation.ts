import { DAY_MS } from '../time/timeRange';
import type { HazardEvent } from './types';

export type Glyph = 'circle' | 'crack';

export const GLYPH_NAMES: Record<Glyph, string> = { circle: 'Marker', crack: 'Crack' };

/** Maps an event to 0–1. Intensity drives the glyph's size, how branched a crack is, and how bright it flashes. */
export type IntensityScale = (event: HazardEvent) => number;

export const byPercentile: IntensityScale = (event) => event.pct;

export function byValue(weakest: number, strongest: number): IntensityScale {
  return (event) => clampUnit((event.value - weakest) / (strongest - weakest));
}

export interface AnimationConfig {
  glyph: Glyph;
  intensity: IntensityScale;
  /** Glyph diameter in pixels at intensity 0 and 1. */
  size: { min: number; max: number; exponent: number };
  /**
   * Durations are in seconds on screen, so an animation looks the same at every playback speed. A glyph grows for
   * appearSeconds, stays at full strength until visibleSeconds after it appeared, then fades to its trace.
   */
  appearSeconds: number;
  visibleSeconds: number;
  fadeSeconds: number;
  traceOpacity: number;
}

export const CIRCLE_ANIMATION: AnimationConfig = {
  glyph: 'circle',
  intensity: byPercentile,
  size: { min: 2, max: 18, exponent: 4 },
  appearSeconds: 0.3,
  visibleSeconds: 0.6,
  fadeSeconds: 1,
  traceOpacity: 0.06,
};

export interface AnimationTiming {
  appearDays: number;
  visibleDays: number;
  fadeDays: number;
}

export function animationTiming(config: AnimationConfig, dataMsPerSecond: number): AnimationTiming {
  const daysPerSecond = dataMsPerSecond / DAY_MS;
  return {
    appearDays: config.appearSeconds * daysPerSecond,
    visibleDays: config.visibleSeconds * daysPerSecond,
    fadeDays: config.fadeSeconds * daysPerSecond,
  };
}

export function scaleGlyphs(config: AnimationConfig, scale: number): AnimationConfig {
  return { ...config, size: { ...config.size, min: config.size.min * scale, max: config.size.max * scale } };
}

export function glyphSize({ size }: AnimationConfig, intensity: number): number {
  return size.min + (size.max - size.min) * clampUnit(intensity) ** size.exponent;
}

function clampUnit(value: number): number {
  return Math.min(Math.max(value, 0), 1);
}

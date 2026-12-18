import { glyphSize, type AnimationConfig } from '../layers/animation';
import { FLOATS_PER_EVENT } from './eventRenderer';

/** Calibrated on the full earthquake catalogue at the earlier glyph sizes, which read well at this opacity. */
const REFERENCE = { opacity: 0.1, coverage: 75 };
const OPACITY_RANGE = { min: 0.03, max: 0.9 };

/**
 * Coverage is the glyphs' total area as a multiple of the globe's disc. More coverage means more overlap, so opacity
 * drops to keep dense areas readable, whether the glyphs are many, large, or both.
 */
export function interactiveOpacity(coverage: number): number {
  const scaled = REFERENCE.opacity * Math.sqrt(REFERENCE.coverage / Math.max(coverage, Number.EPSILON));
  return Math.min(OPACITY_RANGE.max, Math.max(OPACITY_RANGE.min, scaled));
}

/** Running total of glyph areas, so the area of any time range of events is one subtraction. */
export function cumulativeGlyphArea(packed: Float32Array, animation: AnimationConfig): Float64Array {
  const count = packed.length / FLOATS_PER_EVENT;
  const totals = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) {
    totals[i + 1] = totals[i] + glyphSize(animation, packed[i * FLOATS_PER_EVENT + 4]) ** 2;
  }
  return totals;
}

/** Calibrated so one season of storms (about 100 tracks) reads clearly and all 26 years (about 2,700) still separate. */
const TRACK_REFERENCE = { opacity: 0.6, count: 100 };
const TRACK_OPACITY_RANGE = { min: 0.08, max: 0.9 };

export function trackOpacity(trackCount: number): number {
  const scaled = TRACK_REFERENCE.opacity * Math.sqrt(TRACK_REFERENCE.count / Math.max(trackCount, 1));
  return Math.min(TRACK_OPACITY_RANGE.max, Math.max(TRACK_OPACITY_RANGE.min, scaled));
}

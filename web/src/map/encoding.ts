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

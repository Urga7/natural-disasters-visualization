import { describe, expect, it } from 'vitest';
import { CIRCLE_ANIMATION } from '../layers/animation';
import { cumulativeGlyphArea, interactiveOpacity, trackOpacity } from './encoding';
import { FLOATS_PER_EVENT } from './eventRenderer';

describe('interactiveOpacity', () => {
  it('lowers opacity as the glyphs cover more of the globe, within bounds', () => {
    expect(interactiveOpacity(75)).toBeCloseTo(0.1);
    expect(interactiveOpacity(10)).toBeGreaterThan(interactiveOpacity(500));
    expect(interactiveOpacity(0)).toBe(0.9);
    expect(interactiveOpacity(1e9)).toBe(0.03);
  });
});

describe('cumulativeGlyphArea', () => {
  it('adds up the squared glyph size of each event', () => {
    const animation = { ...CIRCLE_ANIMATION, size: { min: 2, max: 10, exponent: 1 } };
    const packed = new Float32Array(3 * FLOATS_PER_EVENT);
    [0, 1, 0.5].forEach((intensity, i) => { packed[i * FLOATS_PER_EVENT + 4] = intensity; });
    expect(Array.from(cumulativeGlyphArea(packed, animation))).toEqual([0, 4, 104, 140]);
  });
});

describe('trackOpacity', () => {
  it('fades tracks as more of them are shown, within bounds', () => {
    expect(trackOpacity(100)).toBeCloseTo(0.6);
    expect(trackOpacity(2700)).toBeLessThan(trackOpacity(300));
    expect(trackOpacity(1)).toBe(0.9);
    expect(trackOpacity(1e7)).toBe(0.08);
  });
});

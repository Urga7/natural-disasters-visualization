import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../time/timeRange';
import { animationTiming, byValue, CIRCLE_ANIMATION, glyphSize, scaleGlyphs } from './animation';
import type { HazardEvent } from './types';

const eventWithValue = (value: number): HazardEvent => ({ time: 0, lat: 0, lon: 0, value, pct: 0.5, description: '' });

describe('animationTiming', () => {
  it('converts seconds on screen into days of data at the playback speed', () => {
    const config = { ...CIRCLE_ANIMATION, appearSeconds: 0.5, visibleSeconds: 1, fadeSeconds: 2 };
    expect(animationTiming(config, 30 * DAY_MS)).toEqual({ appearDays: 15, visibleDays: 30, fadeDays: 60 });
  });
});

describe('glyphSize', () => {
  const config = { ...CIRCLE_ANIMATION, size: { min: 4, max: 40, exponent: 2 } };

  it('spans the configured range', () => {
    expect(glyphSize(config, 0)).toBe(4);
    expect(glyphSize(config, 1)).toBe(40);
    expect(glyphSize(config, 0.5)).toBe(13);
  });

  it('clamps intensities outside 0-1', () => {
    expect(glyphSize(config, -1)).toBe(4);
    expect(glyphSize(config, 2)).toBe(40);
  });
});

describe('byValue', () => {
  const magnitude = byValue(4.5, 9);

  it('scales the value linearly between the weakest and strongest event', () => {
    expect(magnitude(eventWithValue(4.5))).toBe(0);
    expect(magnitude(eventWithValue(6.75))).toBe(0.5);
    expect(magnitude(eventWithValue(9))).toBe(1);
  });

  it('clamps values outside the range', () => {
    expect(magnitude(eventWithValue(3))).toBe(0);
    expect(magnitude(eventWithValue(9.5))).toBe(1);
  });
});

describe('scaleGlyphs', () => {
  it('scales every glyph by the same factor', () => {
    const config = { ...CIRCLE_ANIMATION, size: { min: 4, max: 40, exponent: 2 } };
    const doubled = scaleGlyphs(config, 2);
    for (const intensity of [0, 0.3, 1]) expect(glyphSize(doubled, intensity)).toBeCloseTo(2 * glyphSize(config, intensity));
  });
});

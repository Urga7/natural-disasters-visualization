import { describe, expect, it } from 'vitest';
import type { HazardEvent, HazardLayer } from './types';
import { CIRCLE_ANIMATION } from './animation';
import { filterByValue, valueExtent } from './valueFilter';

const event = (time: number, value: number): HazardEvent => ({ time, lat: 0, lon: 0, value, pct: 0, description: '' });

function layerOf(values: number[]): HazardLayer {
  const events = values.map((value, i) => event(i * 1000, value));
  return {
    definition: {
      id: 'test',
      label: 'Test',
      color: '#fff',
      file: 'test.csv',
      animation: CIRCLE_ANIMATION,
      settings: [],
      parseRow: () => null,
      formatValue: () => '',
    },
    events,
    times: Float64Array.from(events, (item) => item.time),
    coverage: [0, values.length * 1000],
    source: '',
  };
}

describe('filterByValue', () => {
  const layer = layerOf([4.5, 6.1, 5.0, 7.3, 4.8]);

  it('keeps events inside the range, inclusive, in time order', () => {
    const result = filterByValue(layer, [5, 7.3]);
    expect(result.events.map((item) => item.value)).toEqual([6.1, 5.0, 7.3]);
    expect(Array.from(result.times)).toEqual([1000, 2000, 3000]);
  });

  it('returns the same object for the same range', () => {
    expect(filterByValue(layer, [6, 9])).toBe(filterByValue(layer, [6, 9]));
  });

  it('returns the original layer when the range keeps every event', () => {
    expect(filterByValue(layer, valueExtent(layer))).toBe(layer);
  });
});

describe('valueExtent', () => {
  it('spans the smallest and largest value', () => {
    expect(valueExtent(layerOf([5, 9.1, 4.5]))).toEqual([4.5, 9.1]);
  });
});

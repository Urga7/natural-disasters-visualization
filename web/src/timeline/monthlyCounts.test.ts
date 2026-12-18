import { describe, expect, it } from 'vitest';
import { yearsToRange } from '../time/timeRange';
import { monthlyCounts } from './monthlyCounts';

describe('monthlyCounts', () => {
  const range = yearsToRange(2000, 2001);

  it('creates one bin per month of the range', () => {
    const bins = monthlyCounts([], range);
    expect(bins).toHaveLength(24);
    expect(bins[0].start).toBe(Date.UTC(2000, 0, 1));
    expect(bins[23].end).toBe(Date.UTC(2002, 0, 1));
  });

  it('counts each time into its month and ignores times outside the range', () => {
    const times = [
      Date.UTC(2000, 0, 31, 23, 59),
      Date.UTC(2000, 1, 1),
      Date.UTC(2001, 11, 31),
      Date.UTC(1999, 11, 31),
      Date.UTC(2002, 0, 1),
    ];
    const counts = monthlyCounts(times, range).map((bin) => bin.count);
    expect(counts[0]).toBe(1);
    expect(counts[1]).toBe(1);
    expect(counts[23]).toBe(1);
    expect(counts.reduce((a, b) => a + b)).toBe(3);
  });
});
